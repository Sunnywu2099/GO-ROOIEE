"""W4 anti-fraud: L1-L7 unit boundaries (TC-ANTI-001~021) + queue API.

Pure-function tests construct snapshots with SimpleNamespace — no DB, no I/O.
The helpers solve the haversine inverse by bisection so 499/500/501m and
1000/1001km/h hit the exact frozen thresholds.
"""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.models import Submission, SubmissionStatus, Task, TaskStatus, UserRole
from app.modules.verification.scoring import score_submission
from app.utils.geo import haversine_m
from app.utils.phash import to_hex
from tests.conftest import admin_headers

BASE_LAT = 37.8087
BASE_LNG = -122.4330
T0 = datetime(2027, 1, 16, 0, 0, 0, tzinfo=timezone.utc)
SUBMISSIONS = "/api/v1/submissions"
VERIFICATIONS = "/api/v1/verifications"


# --------------------------------------------------------------------------
# snapshot factories
# --------------------------------------------------------------------------
def offset_lng_for_distance(lat: float, lng: float, target_m: float) -> float:
    """Solve longitude offset so haversine_m(...) == target_m (<= 1e-9 m)."""
    import math

    metres_per_degree = 111_320 * math.cos(math.radians(lat))
    lo, hi = 0.0, target_m / metres_per_degree * 2 + 1.0  # 1 degree is NOT enough for 1000km
    for _ in range(90):
        mid = (lo + hi) / 2
        if haversine_m(lat, lng, lat, lng + mid) < target_m:
            lo = mid
        else:
            hi = mid
    return lng + (lo + hi) / 2


def make_task(**overrides) -> SimpleNamespace:
    data = dict(id=9001, lat=BASE_LAT, lng=BASE_LNG, deadline_at=T0 + timedelta(days=1))
    data.update(overrides)
    return SimpleNamespace(**data)


def make_user(**overrides) -> SimpleNamespace:
    data = dict(id=101, registration_country="US")
    data.update(overrides)
    return SimpleNamespace(**data)


def make_sub(**overrides) -> SimpleNamespace:
    data = dict(
        id=7001,
        task_id=9001,
        user_id=101,
        attempt=1,
        gps_lat=BASE_LAT,
        gps_lng=BASE_LNG,
        gps_accuracy=12.0,
        exif_gps_lat=BASE_LAT,  # clean EXIF by default
        exif_gps_lng=BASE_LNG,
        exif_captured_at=T0 + timedelta(minutes=2),
        phash=None,
        client_submitted_at=T0 + timedelta(minutes=5),
        server_received_at=T0 + timedelta(minutes=5),
        task_accepted_at=T0,
        submit_ip="8.8.8.8",  # skeleton country_from_ip returns None -> no L4
        device_signals={"platform": "web", "accuracy": 12.0, "https": True},
    )
    data.update(overrides)
    return SimpleNamespace(**data)


def make_prev(**overrides) -> SimpleNamespace:
    data = dict(
        id=7000,
        user_id=101,
        gps_lat=BASE_LAT,
        gps_lng=BASE_LNG,
        client_submitted_at=T0 - timedelta(minutes=30),
        server_received_at=T0 - timedelta(minutes=30),
        phash=None,
    )
    data.update(overrides)
    return SimpleNamespace(**data)


def speed_pair(speed_kmh: float, dt_seconds: float = 3600.0):
    """Two snapshots whose server-time displacement gives an exact speed."""
    distance_m = speed_kmh * dt_seconds / 3.6
    prev = make_prev(
        id=7000,
        client_submitted_at=T0,
        server_received_at=T0,
    )
    current = make_sub(
        id=7001,
        gps_lng=offset_lng_for_distance(BASE_LAT, BASE_LNG, distance_m),
        exif_gps_lat=BASE_LAT,
        exif_gps_lng=BASE_LNG,
        phash=None,
        client_submitted_at=T0 + timedelta(seconds=dt_seconds),
        server_received_at=T0 + timedelta(seconds=dt_seconds),
    )
    # Keep EXIF aligned with the submitted point so L3 stays at zero.
    current.exif_gps_lng = current.gps_lng
    return prev, current


# --------------------------------------------------------------------------
# L1 — mock GPS (A-6)
# --------------------------------------------------------------------------
def test_l1_android_mock_provider_scores_25():
    sub = make_sub(device_signals={"platform": "android", "is_from_mock_provider": True})
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l1_mock_gps == 25
    assert v.flags["l1_mock_signal"] is True
    assert v.flags["l1_signal_details"]["is_from_mock_provider"] is True


def test_l1_android_known_mock_package_scores_25():
    sub = make_sub(device_signals={"platform": "android", "mock_app_packages": ["com.fake.gps"]})
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l1_mock_gps == 25
    assert "com.fake.gps" in v.flags["l1_signal_details"]["mock_app_packages"]


@pytest.mark.parametrize(
    "signals",
    [
        {"platform": "web", "accuracy": 5000, "https": True},
        {"platform": "web", "accuracy": 12, "https": False},
    ],
    ids=["accuracy_gt_100m", "non_https"],
)
def test_l1_web_bad_signals_scores_25(signals):
    v = score_submission(make_sub(device_signals=signals), make_task(), make_user(), [])
    assert v.score_l1_mock_gps == 25


def test_l1_ios_degrades_and_still_runs_l2_l7():
    far_lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    sub = make_sub(
        gps_lng=far_lng,
        exif_gps_lng=far_lng,
        device_signals={"platform": "ios", "mock_signal_available": False},
    )
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l1_mock_gps == 0
    assert v.flags["l1_degraded_reason"] == "ios_no_mock_signal"
    assert v.flags["l2_l7_executed"] is True
    assert v.score_l2_distance == 20  # L2-L7 executed despite L1 degradation


def test_l1_clean_web_submission_scores_zero():
    v = score_submission(make_sub(), make_task(), make_user(), [])
    assert v.score_l1_mock_gps == 0
    assert v.total_score == 0
    assert v.decision.value == "auto_approve"


# --------------------------------------------------------------------------
# L2 — distance threshold 500m
# --------------------------------------------------------------------------
@pytest.mark.parametrize(
    "distance_m,expected",
    [(499, 0), (500, 0), (501, 20)],
    ids=["499m", "500m_exact", "501m"],
)
def test_l2_distance_boundary(distance_m, expected):
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, distance_m)
    sub = make_sub(gps_lng=lng, exif_gps_lng=lng)
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l2_distance == expected
    assert v.flags["l2_distance_m"] == pytest.approx(float(distance_m), abs=0.1)


def test_l2_gps_over_500m_is_risk_scored_not_hard_rejected():
    """Orchestrator ruling: GPS mismatch never hard-rejects (40003 reserved)."""
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    sub = make_sub(gps_lng=lng, exif_gps_lng=lng)
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l2_distance == 20
    # 20 points is below 30: it stays auto_approve, i.e. no hard rejection.
    assert v.decision.value == "auto_approve"


# --------------------------------------------------------------------------
# L3 — EXIF 200m + old photo
# --------------------------------------------------------------------------
@pytest.mark.parametrize(
    "distance_m,expected",
    [(199, 0), (200, 0), (201, 20)],
    ids=["199m", "200m_exact", "201m"],
)
def test_l3_exif_distance_boundary(distance_m, expected):
    exif_lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, distance_m)
    v = score_submission(make_sub(exif_gps_lng=exif_lng), make_task(), make_user(), [])
    assert v.score_l3_exif == expected


def test_l3_missing_exif_scores_20_and_flags_reason():
    v = score_submission(
        make_sub(exif_gps_lat=None, exif_gps_lng=None), make_task(), make_user(), []
    )
    assert v.score_l3_exif == 20
    assert v.flags["l3_exif_missing"] is True


def test_l3_old_photo_scores_20_and_records_reason():
    sub = make_sub(exif_captured_at=T0 - timedelta(days=1), task_accepted_at=T0)
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l3_exif == 20
    assert v.flags["l3_old_photo"] is True
    assert v.flags["l3_old_photo_reason"] == "exif_captured_at_before_task_accepted_at"


# --------------------------------------------------------------------------
# L4 — IP country (A-1)
# --------------------------------------------------------------------------
def test_l4_cross_country_scores_10():
    signals = {"platform": "web", "accuracy": 12, "https": True, "submit_country": "JP"}
    v = score_submission(make_sub(device_signals=signals), make_task(), make_user(), [])
    assert v.score_l4_ip_country == 10
    assert v.flags["l4_country_mismatch"] is True


@pytest.mark.parametrize("injected", ["US", "us"], ids=["same_country", "vpn_same_country_case"])
def test_l4_same_country_never_scores(injected):
    signals = {"platform": "web", "accuracy": 12, "https": True, "submit_country": injected}
    v = score_submission(make_sub(device_signals=signals), make_task(), make_user(), [])
    assert v.score_l4_ip_country == 0
    assert "l4_country_mismatch" not in v.flags


# --------------------------------------------------------------------------
# L5 — time window
# --------------------------------------------------------------------------
def test_l5_submit_before_accept_scores_15():
    sub = make_sub(client_submitted_at=T0 - timedelta(seconds=1), task_accepted_at=T0)
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.score_l5_time_window == 15
    assert "submitted_before_task_accepted" in v.flags["l5_reasons"]


def test_l5_submit_after_deadline_scores_15():
    task = make_task(deadline_at=T0 + timedelta(minutes=1))
    v = score_submission(make_sub(), task, make_user(), [])
    assert v.score_l5_time_window == 15
    assert "submitted_after_deadline" in v.flags["l5_reasons"]


@pytest.mark.parametrize(
    "gap_seconds,expected",
    [(4.9, 15), (5.0, 0)],
    ids=["4_9s_short", "5s_exact_ok"],
)
def test_l5_submit_interval_boundary(gap_seconds, expected):
    prev = make_prev(client_submitted_at=T0)
    sub = make_sub(client_submitted_at=T0 + timedelta(seconds=gap_seconds))
    v = score_submission(sub, make_task(), make_user(), [prev])
    assert v.score_l5_time_window == expected
    assert v.flags["l5_submit_gap_seconds"] == pytest.approx(gap_seconds, abs=0.1)


def test_l5_clean_window_scores_zero():
    v = score_submission(make_sub(), make_task(), make_user(), [])
    assert v.score_l5_time_window == 0
    assert v.flags["l5_reasons"] == []


# --------------------------------------------------------------------------
# L6 — speed (A-2)
# --------------------------------------------------------------------------
@pytest.mark.parametrize(
    "speed_kmh,expected",
    [(1000.0, 0), (1001.0, 10)],
    ids=["1000kmh_exact", "1001kmh"],
)
def test_l6_speed_boundary(speed_kmh, expected):
    prev, current = speed_pair(speed_kmh)
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.score_l6_speed == expected
    assert v.flags["l6_speed_kmh"] == pytest.approx(speed_kmh, abs=0.1)


def test_l6_client_clock_skew_within_5min_is_tolerated():
    prev, current = speed_pair(500.0)
    current.client_submitted_at = current.server_received_at + timedelta(minutes=5)
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.flags["l6_client_clock_skew_seconds"] == pytest.approx(300.0, abs=0.1)
    assert "l6_clock_skew_exceeds_tolerance" not in v.flags
    assert v.score_l6_speed == 0  # server-time basis, no false positive


def test_l6_server_time_basis_detects_speed_despite_client_skew():
    prev, current = speed_pair(1001.0)
    current.client_submitted_at = current.server_received_at - timedelta(minutes=4)
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.score_l6_speed == 10  # still caught from server_received_at delta


def test_l6_other_user_submissions_do_not_count():
    prev, current = speed_pair(1001.0)
    prev.user_id = 999
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.score_l6_speed == 0


# --------------------------------------------------------------------------
# L7 — pHash (A-3)
# --------------------------------------------------------------------------
def test_l7_hamming_8_forces_manual_not_reject():
    prev = make_prev(phash=to_hex(0))
    current = make_sub(phash=to_hex(0b11111111))  # exactly 8 of 64 bits differ
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.flags["phash_min_hamming"] == 8
    assert v.flags["phash_near_duplicate"] is True
    assert v.score_l7_phash == 1
    assert v.decision.value == "manual"
    assert v.total_score == 0  # L7 is independent of the 100 points


def test_l7_hamming_9_is_not_duplicate():
    prev = make_prev(phash=to_hex(0))
    current = make_sub(phash=to_hex(0b111111111))  # 9 bits
    v = score_submission(current, make_task(), make_user(), [prev])
    assert v.flags["phash_min_hamming"] == 9
    assert v.flags["phash_near_duplicate"] is False
    assert v.score_l7_phash == 0
    assert v.decision.value == "auto_approve"


def test_l7_hit_overrides_high_risk_score_to_manual():
    signals = {"platform": "android", "is_from_mock_provider": True,
               "https": True, "accuracy": 12, "submit_country": "JP"}
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    sub = make_sub(
        gps_lng=lng,
        exif_gps_lat=None,
        exif_gps_lng=None,
        device_signals=signals,
        phash=to_hex(0b11111111),
    )
    v = score_submission(sub, make_task(), make_user(), [make_prev(phash=to_hex(0))])
    assert v.total_score == 25 + 20 + 20 + 10  # 75, would be reject
    assert v.decision.value == "manual"  # A-3 forces human review


# --------------------------------------------------------------------------
# Banding A-4: <30 / 30-70 / >70
# --------------------------------------------------------------------------
def test_band_25_auto_approve():
    signals = {"platform": "android", "is_from_mock_provider": True}
    v = score_submission(make_sub(device_signals=signals), make_task(), make_user(), [])
    assert v.total_score == 25
    assert v.decision.value == "auto_approve"


def test_band_30_manual():
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    signals = {"platform": "web", "accuracy": 12, "https": True, "submit_country": "JP"}
    v = score_submission(
        make_sub(gps_lng=lng, exif_gps_lng=lng, device_signals=signals),
        make_task(), make_user(), [],
    )
    assert v.total_score == 30
    assert v.decision.value == "manual"


def test_band_70_manual():
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    signals = {"platform": "android", "is_from_mock_provider": True,
               "https": True, "accuracy": 12, "submit_country": "JP"}
    sub = make_sub(
        gps_lng=lng,
        exif_gps_lng=lng,
        device_signals=signals,
        client_submitted_at=T0 - timedelta(seconds=1),
        task_accepted_at=T0,
    )
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.total_score == 25 + 20 + 10 + 15  # 70
    assert v.decision.value == "manual"


def test_band_71_reject():
    """Weights are multiples of 5, so 75 is the first achievable >70 score."""
    lng = offset_lng_for_distance(BASE_LAT, BASE_LNG, 501)
    signals = {"platform": "android", "is_from_mock_provider": True,
               "https": True, "accuracy": 12, "submit_country": "JP"}
    sub = make_sub(
        gps_lng=lng,
        exif_gps_lat=None,
        exif_gps_lng=None,
        device_signals=signals,
    )
    v = score_submission(sub, make_task(), make_user(), [])
    assert v.total_score == 75
    assert v.decision.value == "reject"


# --------------------------------------------------------------------------
# API: manual queue, optimistic claim, review, access control
# --------------------------------------------------------------------------
def _create_open_task(client, db_session, owner, *, lat=BASE_LAT, lng=BASE_LNG):
    response = client.post(
        "/api/v1/tasks",
        json={
            "title": "Sunset field check",
            "description": "Walk the pier and snap the skyline at sunset.",
            "location": {"lat": lat, "lng": lng},
            "location_name": "Marina Green, SF",
            "reward_points": 120,
            "deadline_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
        headers={**owner["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 201, response.text
    task_id = response.json()["data"]["id"]
    task = db_session.get(Task, task_id)
    task.status = TaskStatus.open
    task.published_at = datetime.now(timezone.utc)
    db_session.commit()
    return task_id


def _submit(client, headers, task_id, **overrides):
    payload = dict(
        task_id=task_id,
        object_key=f"sub/{task_id}/1.jpg",
        gps={"lat": BASE_LAT, "lng": BASE_LNG},
        gps_accuracy_m=12,
        text_content="A wonderful sunset walk with friends",
        client_submitted_at=(datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(),
        device_signals={
            "platform": "web", "accuracy": 12, "https": True,
            # EXIF skeleton returns no facts; inject a matching EXIF point so
            # L3 stays clean unless a test explicitly overrides it.
            "exif_gps_lat": BASE_LAT, "exif_gps_lng": BASE_LNG,
        },
    )
    phash = overrides.pop("phash", None)
    payload.update(overrides)
    if phash:
        payload["device_signals"] = {**payload["device_signals"], "phash": phash}
    # Phase 1: proof requires this user's participation (ignored on replay).
    client.post(
        f"/api/v1/tasks/{task_id}/accept",
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )
    return client.post(
        SUBMISSIONS,
        json=payload,
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )


def _manual_submission(client, db_session, make_user, *, phash=None):
    owner = make_user("owner-anti@example.com")
    owner["user"].registration_country = "US"  # L4: submit from JP -> +10
    db_session.commit()
    task_id = _create_open_task(client, db_session, owner)
    # No EXIF facts: L3=20 (skeleton parser) + L4=10 (JP vs US) = 30 -> manual.
    signals = {"platform": "web", "accuracy": 12, "https": True, "submit_country": "JP"}
    response = _submit(
        client, owner["headers"], task_id,
        device_signals=signals,
        **({"phash": phash} if phash else {}),
    )
    assert response.status_code == 201, response.text
    return response.json()["data"], owner


def test_api_manual_goes_to_under_review_and_queue(client, db_session, make_user):
    data, _ = _manual_submission(client, db_session, make_user)
    assert data["decision"] == "manual"
    assert data["total_score"] == 30  # L3 missing EXIF (20) + L4 cross-country (10)
    assert data["status"] == "under_review"  # R2: 01 §3.1 canonical
    sub = db_session.get(Submission, data["submission_id"])
    assert sub.status == SubmissionStatus.under_review

    reviewer = make_user("reviewer-anti@example.com")
    reviewer["user"].role = UserRole.reviewer
    db_session.commit()
    from app.core.security import create_access_token
    reviewer["headers"] = {"Authorization": f"Bearer {create_access_token(reviewer['user'])}"}

    queue = client.get(f"{VERIFICATIONS}/queue", headers=reviewer["headers"])
    assert queue.status_code == 200
    items = queue.json()["data"]["items"]
    assert any(i["submission_id"] == data["submission_id"] for i in items)
    assert all(i["sla_due_at"] for i in items)


def test_api_queue_forbidden_for_plain_user(client, db_session, make_user):
    user = make_user("plain@example.com")
    response = client.get(f"{VERIFICATIONS}/queue", headers=user["headers"])
    assert response.status_code == 403
    assert response.json()["code"] == 20002


def test_api_claim_conflict_and_review_approve(client, db_session, make_user):
    data, _ = _manual_submission(client, db_session, make_user)
    reviewer = make_user("rev-approve@example.com")
    second = make_user("rev-second@example.com")
    for account in (reviewer, second):
        account["user"].role = UserRole.reviewer
        db_session.commit()
    from app.core.security import create_access_token
    for account in (reviewer, second):
        account["headers"] = {"Authorization": f"Bearer {create_access_token(account['user'])}"}

    first = client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/claim",
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert first.status_code == 200
    conflict = client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/claim",
        headers={**second["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == 50003

    reviewed = client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/review",
        json={"decision": "approve", "reason": "site verified"},
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert reviewed.status_code == 200, reviewed.text
    assert reviewed.json()["data"]["status"] == "approved"

    result = client.get(
        f"{VERIFICATIONS}/{data['submission_id']}", headers=reviewer["headers"]
    )
    assert result.json()["data"]["review_decision"] == "approve"


def test_api_manual_reject_allows_exactly_one_retry(client, db_session, make_user):
    data, _ = _manual_submission(client, db_session, make_user)
    reviewer = make_user("rev-reject@example.com")
    reviewer["user"].role = UserRole.reviewer
    db_session.commit()
    from app.core.security import create_access_token
    reviewer["headers"] = {"Authorization": f"Bearer {create_access_token(reviewer['user'])}"}

    client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/claim",
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    rejected = client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/review",
        json={"decision": "reject", "reason": "photo does not match the site"},
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert rejected.json()["data"]["status"] == "resubmit_allowed"
    assert rejected.json()["data"]["resubmit_available"] is True

    retried = client.post(
        f"{SUBMISSIONS}/{data['submission_id']}/retry",
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert retried.status_code == 200, retried.text
    assert retried.json()["data"]["attempt"] == 2

    second = client.post(
        f"{SUBMISSIONS}/{data['submission_id']}/retry",
        headers={**reviewer["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert second.status_code == 409
    assert second.json()["code"] == 40004


def test_api_phash_hit_forces_manual(client, db_session, make_user):
    owner = make_user("phash-owner@example.com")
    first_task = _create_open_task(client, db_session, owner)
    # Fixed, >5s apart timestamps keep L5 at zero so pHash is the only signal.
    base_at = datetime.now(timezone.utc) + timedelta(minutes=1)
    first = _submit(
        client, owner["headers"], first_task,
        phash=to_hex(0), object_key="sub/first.jpg",
        client_submitted_at=base_at.isoformat(),
    )
    assert first.status_code == 201

    second_task = _create_open_task(client, db_session, owner)
    second = _submit(
        client, owner["headers"], second_task,
        phash=to_hex(0b11111111), object_key="sub/second.jpg",
        client_submitted_at=(base_at + timedelta(minutes=10)).isoformat(),
    )
    assert second.status_code == 201, second.text
    data = second.json()["data"]
    assert data["decision"] == "manual"
    assert data["total_score"] == 0

    detail = client.get(f"{SUBMISSIONS}/{data['submission_id']}", headers=owner["headers"])
    flags = detail.json()["data"]["verification"]["flags"]
    assert flags["phash_near_duplicate"] is True
    assert flags["phash_min_hamming"] == 8


# --------------------------------------------------------------------------
# phash.py pure-stdlib implementation (no Pillow in the venv)
# --------------------------------------------------------------------------
def test_phash_pure_python_is_stable_64bit():
    from app.utils.phash import dhash_from_pixels, hamming_distance, phash_from_pixels, to_hex

    pixels = [y * 16 + x for y in range(16) for x in range(16)]  # 16x16 gradient
    first = phash_from_pixels(pixels, 16, 16)
    again = phash_from_pixels(list(pixels), 16, 16)
    assert 0 <= first < (1 << 64)
    assert first == again
    assert len(to_hex(first)) == 16
    assert hamming_distance(to_hex(first), to_hex(again)) == 0

    dhash = dhash_from_pixels(pixels, 16, 16)
    assert 0 <= dhash < (1 << 64)


def test_dhash_inverted_image_flips_all_bits():
    from app.utils.phash import dhash_from_pixels, hamming_distance

    pixels = [y * 16 + x for y in range(16) for x in range(16)]
    inverted = [255 - value for value in pixels]
    original_hash = dhash_from_pixels(pixels, 16, 16)
    inverted_hash = dhash_from_pixels(inverted, 16, 16)
    assert hamming_distance(original_hash, inverted_hash) == 64
