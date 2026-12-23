"""W4 submission API: submit / query / duplicate / retry / hard-reject / access."""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.core.security import create_access_token
from app.models import Submission, SubmissionStatus, Task, TaskStatus, UserRole
from app.utils.geo import haversine_m

SUBMISSIONS = "/api/v1/submissions"
TASKS = "/api/v1/tasks"
BASE_LAT = 37.8087
BASE_LNG = -122.4330


def _offset_lng(lat: float, lng: float, target_m: float) -> float:
    import math

    metres_per_degree = 111_320 * math.cos(math.radians(lat))
    lo, hi = 0.0, target_m / metres_per_degree * 2 + 1.0
    for _ in range(90):
        mid = (lo + hi) / 2
        if haversine_m(lat, lng, lat, lng + mid) < target_m:
            lo = mid
        else:
            hi = mid
    return lng + (lo + hi) / 2


def _open_task(client, db_session, owner) -> int:
    response = client.post(
        TASKS,
        json={
            "title": "Sunset kayak at Marina Green",
            "description": "Paddle 30 min at sunset and snap the skyline.",
            "location": {"lat": BASE_LAT, "lng": BASE_LNG},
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
            "exif_gps_lat": BASE_LAT, "exif_gps_lng": BASE_LNG,
        },
    )
    payload.update(overrides)
    # Phase 1: proof requires this user's participation (ignored on replay).
    client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )
    return client.post(
        SUBMISSIONS,
        json=payload,
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )


def test_upload_url_returns_mock_presigned_url(client, make_user):
    user = make_user("upload@example.com")
    response = client.post(
        f"{SUBMISSIONS}/upload-url",
        json={
            "task_id": 9001,
            "content_type": "image/jpeg",
            "sha256": "a" * 64,
            "size_bytes": 238812,
        },
        headers={**user["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["method"] == "PUT"
    assert data["object_key"].startswith("sub/9001/")
    assert data["expires_in"] == 900


def test_submit_creates_verification_and_auto_approves(client, db_session, make_user):
    owner = make_user("submit-owner@example.com")
    task_id = _open_task(client, db_session, owner)
    response = _submit(client, owner["headers"], task_id)
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    assert data["attempt"] == 1
    assert data["total_score"] == 0
    assert data["decision"] == "auto_approve"
    assert data["status"] == "approved"

    submission = db_session.get(Submission, data["submission_id"])
    assert submission.status == SubmissionStatus.approved
    assert submission.server_received_at is not None
    assert submission.device_signals["platform"] == "web"

    detail = client.get(f"{SUBMISSIONS}/{data['submission_id']}", headers=owner["headers"])
    assert detail.status_code == 200
    result = detail.json()["data"]["verification"]
    assert result["total_score"] == 0
    assert result["scores"] == {"L1": 0, "L2": 0, "L3": 0, "L4": 0, "L5": 0, "L6": 0, "L7": 0}


def test_text_under_10_chars_hard_reject_40002(client, db_session, make_user):
    owner = make_user("short-text@example.com")
    task_id = _open_task(client, db_session, owner)
    response = _submit(client, owner["headers"], task_id, text_content="too short")
    assert response.status_code == 422
    assert response.json()["code"] == 40002
    assert db_session.query(Submission).count() == 0


def test_duplicate_submit_returns_40004(client, db_session, make_user):
    owner = make_user("dupe@example.com")
    task_id = _open_task(client, db_session, owner)
    first = _submit(client, owner["headers"], task_id)
    assert first.status_code == 201
    second = _submit(client, owner["headers"], task_id, object_key="sub/other.jpg")
    assert second.status_code == 409
    assert second.json()["code"] == 40004
    assert db_session.query(Submission).count() == 1


def test_gps_over_500m_is_scored_not_hard_rejected(client, db_session, make_user):
    """Orchestrator ruling: 40003 stays reserved; GPS mismatch only adds risk."""
    owner = make_user("far-gps@example.com")
    task_id = _open_task(client, db_session, owner)
    far_lng = _offset_lng(BASE_LAT, BASE_LNG, 501)
    response = _submit(
        client, owner["headers"], task_id,
        gps={"lat": BASE_LAT, "lng": far_lng},
        device_signals={
            "platform": "web", "accuracy": 12, "https": True,
            "exif_gps_lat": BASE_LAT, "exif_gps_lng": far_lng,
        },
    )
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    assert data["decision"] == "auto_approve"  # 20 points only, no rejection
    assert data["total_score"] == 20
    submission = db_session.get(Submission, data["submission_id"])
    assert submission.status == SubmissionStatus.approved


def test_horizontal_escalation_returns_40001(client, db_session, make_user):
    owner = make_user("owner-esc@example.com")
    outsider = make_user("outsider-esc@example.com")
    task_id = _open_task(client, db_session, owner)
    data = _submit(client, owner["headers"], task_id).json()["data"]

    response = client.get(f"{SUBMISSIONS}/{data['submission_id']}", headers=outsider["headers"])
    assert response.status_code == 404
    assert response.json()["code"] == 40001


def test_reviewer_can_read_any_submission(client, db_session, make_user):
    owner = make_user("owner-read@example.com")
    reviewer = make_user("rev-read@example.com")
    reviewer["user"].role = UserRole.reviewer
    db_session.commit()
    reviewer["headers"] = {"Authorization": f"Bearer {create_access_token(reviewer['user'])}"}

    task_id = _open_task(client, db_session, owner)
    data = _submit(client, owner["headers"], task_id).json()["data"]
    response = client.get(f"{SUBMISSIONS}/{data['submission_id']}", headers=reviewer["headers"])
    assert response.status_code == 200
    assert response.json()["data"]["submission_id"] == data["submission_id"]


def test_retry_after_manual_reject_uses_second_attempt(client, db_session, make_user):
    owner = make_user("retry@example.com")
    task_id = _open_task(client, db_session, owner)
    data = _submit(client, owner["headers"], task_id).json()["data"]
    submission = db_session.get(Submission, data["submission_id"])
    submission.status = SubmissionStatus.resubmit_allowed  # stand-in for manual reject
    db_session.commit()

    response = client.post(
        f"{SUBMISSIONS}/{data['submission_id']}/retry",
        headers={**owner["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 200, response.text
    assert response.json()["data"]["attempt"] == 2
    assert response.json()["data"]["status"] == "approved"

    again = client.post(
        f"{SUBMISSIONS}/{data['submission_id']}/retry",
        headers={**owner["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert again.status_code == 409
    assert again.json()["code"] == 40004


def test_submit_missing_task_returns_30001(client, make_user):
    owner = make_user("no-task@example.com")
    response = _submit(client, owner["headers"], 999999)
    assert response.status_code == 404
    assert response.json()["code"] == 30001


def test_retry_requires_auth(client, db_session, make_user):
    owner = make_user("retry-auth@example.com")
    task_id = _open_task(client, db_session, owner)
    data = _submit(client, owner["headers"], task_id).json()["data"]
    response = client.post(
        f"{SUBMISSIONS}/{data['submission_id']}/retry",
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 401
    assert response.json()["code"] == 20001
