"""W6 backend: utm attribution, events / north star, outbox, flags, auto_approve.

All tests reuse the W3-W5 conftest fixtures (client / db_session / make_user /
new_key / admin_headers) and add no new dependency.
"""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.core.security import create_access_token
from app.models import (
    AnalyticsEvent,
    FeatureFlag,
    LedgerEntry,
    NotificationOutbox,
    Task,
    TaskStatus,
    UserRole,
    UtmSession,
)
from app.modules.events import service as events_service
from app.modules.ledger import service as ledger_service
from app.modules.notification import service as notification_service
from app.modules.verification import service as verification_service
from tests.conftest import admin_headers

TRACKING = "/api/v1/tracking/utm"
EVENTS = "/api/v1/events"
ADMIN_UTM = "/api/v1/admin/utm-sessions"
ADMIN_EVENTS = "/api/v1/admin/events/summary"
ADMIN_NOTIFICATIONS = "/api/v1/admin/notifications"
ADMIN_FLAGS = "/api/v1/admin/feature-flags"
HEALTH_DEPS = "/health/dependencies"
SUBMISSIONS = "/api/v1/submissions"
VERIFICATIONS = "/api/v1/verifications"
BASE_LAT, BASE_LNG = 37.8087, -122.4330


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def _key() -> str:
    return str(uuid4())


def _admin(client, db_session, make_user, email: str) -> dict:
    ctx = make_user(email)
    return admin_headers(db_session, ctx["user"])


def _utm_payload(session_id: str, **overrides) -> dict:
    payload = {
        "session_id": session_id,
        "utm_source": "instagram",
        "utm_medium": "bio_link",
        "utm_campaign": "sf_sunset",
        "landing_path": "/?utm_source=instagram",
        "consent_given": True,
    }
    payload.update(overrides)
    return payload


def _open_task(client, db_session, owner, reward_points: int = 120) -> int:
    response = client.post(
        "/api/v1/tasks",
        json={
            "title": "Sunset field check",
            "description": "Walk the pier and snap the skyline at sunset.",
            "location": {"lat": BASE_LAT, "lng": BASE_LNG},
            "location_name": "Marina Green, SF",
            "reward_points": reward_points,
            "deadline_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
        headers={**owner["headers"], "Idempotency-Key": _key()},
    )
    assert response.status_code == 201, response.text
    task = db_session.get(Task, response.json()["data"]["id"])
    task.status = TaskStatus.open
    task.published_at = datetime.now(timezone.utc)
    db_session.commit()
    return task.id


def _submit(client, headers, task_id, *, manual: bool = False) -> dict:
    signals = {
        "platform": "web",
        "accuracy": 12,
        "https": True,
    }
    if manual:
        # No EXIF (+20) and JP vs US registration (+10) => 30 -> manual.
        signals["submit_country"] = "JP"
    else:
        signals.update({"exif_gps_lat": BASE_LAT, "exif_gps_lng": BASE_LNG})
    # Phase 1: proof requires this user's participation (ignored on replay).
    client.post(f"/api/v1/tasks/{task_id}/accept", headers={**headers, "Idempotency-Key": _key()})
    response = client.post(
        SUBMISSIONS,
        json={
            "task_id": task_id,
            "object_key": f"sub/{task_id}/1.jpg",
            "gps": {"lat": BASE_LAT, "lng": BASE_LNG},
            "gps_accuracy_m": 12,
            "text_content": "A wonderful sunset walk with friends",
            "client_submitted_at": (datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(),
            "device_signals": signals,
        },
        headers={**headers, "Idempotency-Key": _key()},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _manual_submission(client, db_session, make_user):
    owner = make_user("w6-manual-owner@example.com")
    owner["user"].registration_country = "US"
    db_session.commit()
    task_id = _open_task(client, db_session, owner)
    return _submit(client, owner["headers"], task_id, manual=True), owner


def _auto_submission(client, db_session, make_user, reward_points: int = 120):
    owner = make_user("w6-auto-owner@example.com")
    owner["user"].registration_country = "US"
    db_session.commit()
    task_id = _open_task(client, db_session, owner, reward_points)
    return _submit(client, owner["headers"], task_id), owner


def _reviewer(db_session, make_user, email: str) -> dict:
    ctx = make_user(email)
    ctx["user"].role = UserRole.reviewer
    db_session.commit()
    return {"Authorization": f"Bearer {create_access_token(ctx['user'])}"}


def _claim_and_approve(client, reviewer_headers, submission_id):
    claimed = client.post(
        f"{VERIFICATIONS}/{submission_id}/claim",
        headers={**reviewer_headers, "Idempotency-Key": _key()},
    )
    assert claimed.status_code == 200, claimed.text
    approved = client.post(
        f"{VERIFICATIONS}/{submission_id}/review",
        json={"decision": "approve", "reason": "site verified"},
        headers={**reviewer_headers, "Idempotency-Key": _key()},
    )
    return approved


def _approved_event_count(db_session) -> int:
    return (
        db_session.query(AnalyticsEvent)
        .filter(AnalyticsEvent.event_name == "submission_approved")
        .count()
    )


# --------------------------------------------------------------------------
# 1. tracking / utm
# --------------------------------------------------------------------------
def test_utm_consent_false_is_silently_dropped_but_returns_202(client, db_session, new_key):
    sid = str(uuid4())
    response = client.post(
        TRACKING,
        json=_utm_payload(sid, consent_given=False),
        headers={"Idempotency-Key": new_key()},
    )
    assert response.status_code == 202
    assert response.json()["code"] == 0
    assert response.json()["message"] == "accepted"
    cookie = response.headers.get("set-cookie", "")
    assert f"ql_sid={sid}" in cookie
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie
    assert db_session.query(UtmSession).count() == 0


def test_utm_report_is_idempotent_per_session_and_preserves_created_at(client, db_session, new_key):
    sid = str(uuid4())
    first = client.post(
        TRACKING, json=_utm_payload(sid), headers={"Idempotency-Key": new_key()}
    )
    assert first.status_code == 202
    row = db_session.query(UtmSession).one()
    created_at = row.created_at

    second = client.post(
        TRACKING,
        json=_utm_payload(sid, utm_campaign="sf_sunset_v2", landing_path="/v2"),
        headers={"Idempotency-Key": new_key()},
    )
    assert second.status_code == 202
    assert db_session.query(UtmSession).count() == 1
    db_session.refresh(row)
    assert row.session_id == sid
    assert row.utm_campaign == "sf_sunset_v2"
    assert row.landing_path == "/v2"
    assert row.created_at == created_at
    assert row.consent_given is True


def test_utm_invalid_parameters_return_10001(client, new_key):
    response = client.post(
        TRACKING,
        json={"session_id": str(uuid4()), "consent_given": True},
        headers={"Idempotency-Key": new_key()},
    )
    assert response.status_code == 400
    assert response.json()["code"] == 10001


def test_admin_utm_sessions_list_and_campaign_filter(client, db_session, make_user, new_key):
    admin = _admin(client, db_session, make_user, "w6-utm-admin@example.com")
    sid_a, sid_b = str(uuid4()), str(uuid4())
    for sid, campaign in ((sid_a, "sf_sunset"), (sid_b, "ny_launch")):
        posted = client.post(
            TRACKING,
            json=_utm_payload(sid, utm_campaign=campaign),
            headers={"Idempotency-Key": new_key()},
        )
        assert posted.status_code == 202

    listed = client.get(ADMIN_UTM, headers=admin)
    assert listed.status_code == 200
    data = listed.json()["data"]
    assert data["pageMeta"]["total"] == 2
    assert {item["session_id"] for item in data["items"]} == {sid_a, sid_b}
    item = data["items"][0]
    assert set(
        ("id", "session_id", "utm_source", "utm_medium", "utm_campaign",
         "landing_path", "consent_given", "user_id", "created_at")
    ) <= set(item)

    filtered = client.get(f"{ADMIN_UTM}?utm_campaign=sf_sunset", headers=admin)
    assert filtered.json()["data"]["pageMeta"]["total"] == 1
    assert filtered.json()["data"]["items"][0]["session_id"] == sid_a

    plain = make_user("w6-utm-plain@example.com")
    assert client.get(ADMIN_UTM, headers=plain["headers"]).status_code == 403


# --------------------------------------------------------------------------
# 2. registration attribution backfill
# --------------------------------------------------------------------------
def test_register_backfills_utm_session_user_id(client, db_session, new_key):
    sid = str(uuid4())
    posted = client.post(
        TRACKING, json=_utm_payload(sid), headers={"Idempotency-Key": new_key()}
    )
    assert posted.status_code == 202

    email = "w6-utm-register@example.com"
    registered = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "ROOIEE!2027!!",
            "redirect_to": "/tasks/42",
            "utm_session_id": sid,
        },
        headers={"Idempotency-Key": new_key()},
    )
    assert registered.status_code == 201, registered.text
    user_id = registered.json()["data"]["user"]["id"]

    row = db_session.query(UtmSession).filter_by(session_id=sid).one()
    assert row.user_id == user_id
    assert (
        db_session.query(AnalyticsEvent)
        .filter(AnalyticsEvent.event_name == "register_completed")
        .count()
        >= 1
    )


# --------------------------------------------------------------------------
# 3. events + north star
# --------------------------------------------------------------------------
def test_event_report_persists_and_consent_false_does_not(client, db_session, new_key):
    sid = str(uuid4())
    ok_resp = client.post(
        EVENTS,
        json={
            "event_name": "landing_view",
            "session_id": sid,
            "consent_given": True,
            "properties": {"path": "/"},
        },
        headers={"Idempotency-Key": new_key()},
    )
    assert ok_resp.status_code == 202
    assert ok_resp.json()["code"] == 0
    rows = db_session.query(AnalyticsEvent).all()
    assert len(rows) == 1
    assert rows[0].event_name == "landing_view"
    assert rows[0].session_id == sid
    assert rows[0].properties == {"path": "/"}
    assert rows[0].request_id

    dropped = client.post(
        EVENTS,
        json={"event_name": "video_complete", "consent_given": False},
        headers={"Idempotency-Key": new_key()},
    )
    assert dropped.status_code == 202
    assert dropped.json()["code"] == 0
    assert db_session.query(AnalyticsEvent).count() == 1


def test_event_name_not_in_whitelist_returns_70002(client, new_key):
    response = client.post(
        EVENTS,
        json={"event_name": "not_a_real_event", "consent_given": True},
        headers={"Idempotency-Key": new_key()},
    )
    assert response.status_code == 400
    assert response.json()["code"] == 70002
    assert len(events_service.EVENT_WHITELIST) == 10


def test_admin_events_summary_north_star_equals_submission_approved_rows(
    client, db_session, make_user, new_key
):
    admin = _admin(client, db_session, make_user, "w6-events-admin@example.com")
    for name in ("landing_view", "landing_click", "submission_approved", "submission_approved"):
        posted = client.post(
            EVENTS,
            json={
                "event_name": name,
                "consent_given": True,
                "properties": {"submission_id": 999} if name == "submission_approved" else {},
            },
            headers={"Idempotency-Key": new_key()},
        )
        assert posted.status_code == 202

    summary = client.get(ADMIN_EVENTS, headers=admin)
    assert summary.status_code == 200
    data = summary.json()["data"]
    assert data["north_star"] == {"event_name": "submission_approved", "count": 2}
    assert {item["event_name"]: item["count"] for item in data["items"]}["landing_view"] == 1
    assert _approved_event_count(db_session) == 2

    # event_name filter narrows `items` but never the north-star metric.
    filtered = client.get(f"{ADMIN_EVENTS}?event_name=landing_view", headers=admin)
    items = filtered.json()["data"]["items"]
    assert [item["event_name"] for item in items] == ["landing_view"]
    assert filtered.json()["data"]["north_star"]["count"] == 2

    # from/to filters are honoured (wide window keeps everything).
    dated = client.get(
        f"{ADMIN_EVENTS}?from=2000-01-01T00:00:00&to=2100-01-01T00:00:00", headers=admin
    )
    assert dated.status_code == 200
    assert dated.json()["data"]["north_star"]["count"] == 2


def test_manual_approve_emits_exactly_one_north_star_event(client, db_session, make_user):
    data, _ = _manual_submission(client, db_session, make_user)
    assert data["decision"] == "manual"
    reviewer = _reviewer(db_session, make_user, "w6-ns-reviewer@example.com")
    approved = _claim_and_approve(client, reviewer, data["submission_id"])
    assert approved.status_code == 200, approved.text
    assert approved.json()["data"]["status"] == "approved"

    rows = (
        db_session.query(AnalyticsEvent)
        .filter(AnalyticsEvent.event_name == "submission_approved")
        .all()
    )
    assert len(rows) == 1
    assert rows[0].properties["submission_id"] == data["submission_id"]
    assert rows[0].properties["source"] == "server"

    # Idempotent replay through the /approve alias must not emit a second row.
    replay = client.post(
        f"{VERIFICATIONS}/{data['submission_id']}/approve",
        headers={**reviewer, "Idempotency-Key": _key()},
    )
    assert replay.status_code == 200
    assert _approved_event_count(db_session) == 1

    admin = admin_headers(db_session, make_user("w6-ns-admin@example.com")["user"])
    assert client.get(ADMIN_EVENTS, headers=admin).json()["data"]["north_star"]["count"] == 1


def test_auto_approve_emits_exactly_one_north_star_even_on_rescore(client, db_session, make_user):
    from app.models import Submission

    data, _ = _auto_submission(client, db_session, make_user)
    assert data["decision"] == "auto_approve"
    assert _approved_event_count(db_session) == 1

    # A re-score (retry path) must not double-count the north star.
    submission = db_session.get(Submission, data["submission_id"])
    verification_service.run_scoring(db_session, submission)
    assert _approved_event_count(db_session) == 1


# --------------------------------------------------------------------------
# 4. notification outbox + degradation
# --------------------------------------------------------------------------
def test_local_provider_writes_degraded_outbox_and_admin_can_list(client, db_session, make_user):
    admin = _admin(client, db_session, make_user, "w6-outbox-admin@example.com")
    dispatched = client.post(
        f"{ADMIN_NOTIFICATIONS}/dispatch",
        json={
            "channel": "email",
            "template": "welcome",
            "recipient": "guest@rooiee.com",
            "payload": {"user_id": 1},
        },
        headers={**admin, "Idempotency-Key": _key()},
    )
    assert dispatched.status_code == 200, dispatched.text
    row = dispatched.json()["data"]
    assert row["status"] == "degraded"
    assert row["provider"] == "local"
    assert row["channel"] == "email"
    assert row["attempt_count"] == 0

    listed = client.get(f"{ADMIN_NOTIFICATIONS}?status=degraded&channel=email", headers=admin)
    assert listed.status_code == 200
    assert listed.json()["data"]["pageMeta"]["total"] >= 1
    assert any(item["id"] == row["id"] for item in listed.json()["data"]["items"])

    stored = db_session.query(NotificationOutbox).filter_by(id=row["id"]).one()
    assert stored.status.value == "degraded"
    assert stored.provider == "local"


def test_dispatch_unsupported_channel_returns_70003(client, db_session, make_user):
    admin = _admin(client, db_session, make_user, "w6-outbox-bad-admin@example.com")
    response = client.post(
        f"{ADMIN_NOTIFICATIONS}/dispatch",
        json={"channel": "sms", "template": "welcome", "recipient": "x@rooiee.com"},
        headers={**admin, "Idempotency-Key": _key()},
    )
    assert response.status_code == 400
    assert response.json()["code"] == 70003


def test_provider_stub_exception_does_not_block_review(client, db_session, make_user, monkeypatch):
    monkeypatch.setenv("ROOIEE_NOTIFICATION_PROVIDER", "sendgrid")
    monkeypatch.setenv("ROOIEE_SENDGRID_API_KEY", "dummy-not-a-real-key")

    def boom(**kwargs):
        raise RuntimeError("SendGrid is down")

    monkeypatch.setattr(notification_service, "_send_via_sendgrid", boom)

    data, _ = _manual_submission(client, db_session, make_user)
    reviewer = _reviewer(db_session, make_user, "w6-outbox-reviewer@example.com")
    approved = _claim_and_approve(client, reviewer, data["submission_id"])
    assert approved.status_code == 200, approved.text
    assert approved.json()["data"]["status"] == "approved"

    degraded = (
        db_session.query(NotificationOutbox)
        .filter(NotificationOutbox.template == "submission_approved")
        .all()
    )
    assert degraded and all(row.status.value == "degraded" for row in degraded)
    assert any("SendGrid is down" in (row.error or "") for row in degraded)
    assert _approved_event_count(db_session) == 1


def test_enqueue_notification_exception_does_not_block_review(
    client, db_session, make_user, monkeypatch
):
    def boom(*args, **kwargs):
        raise RuntimeError("outbox totally unavailable")

    monkeypatch.setattr(notification_service, "enqueue_notification", boom)

    data, _ = _manual_submission(client, db_session, make_user)
    reviewer = _reviewer(db_session, make_user, "w6-outbox-hard-reviewer@example.com")
    approved = _claim_and_approve(client, reviewer, data["submission_id"])
    assert approved.status_code == 200, approved.text
    assert approved.json()["data"]["status"] == "approved"
    assert _approved_event_count(db_session) == 1
    assert ledger_service.reconcile(db_session)["difference"] == 0


# --------------------------------------------------------------------------
# 5. feature flags + health
# --------------------------------------------------------------------------
def test_admin_feature_flags_list_patch_and_unknown_key_404(client, db_session, make_user):
    admin = _admin(client, db_session, make_user, "w6-flags-admin@example.com")
    listed = client.get(ADMIN_FLAGS, headers=admin)
    assert listed.status_code == 200
    flags = {item["key"]: item for item in listed.json()["data"]["items"]}
    assert len(flags) == 6
    assert flags["posthog_enabled"]["enabled"] is True
    for key in ("vision_enabled", "sendgrid_enabled", "s3_enabled", "maps_enabled", "fcm_enabled"):
        assert flags[key]["enabled"] is False
        assert flags[key]["description"]

    patched = client.patch(
        f"{ADMIN_FLAGS}/vision_enabled",
        json={"enabled": True},
        headers={**admin, "Idempotency-Key": _key()},
    )
    assert patched.status_code == 200
    assert patched.json()["data"] == {
        "key": "vision_enabled",
        "enabled": True,
        "description": flags["vision_enabled"]["description"],
    }
    assert (
        db_session.query(FeatureFlag).filter_by(key="vision_enabled").one().enabled is True
    )

    missing = client.patch(
        f"{ADMIN_FLAGS}/no_such_flag",
        json={"enabled": True},
        headers={**admin, "Idempotency-Key": _key()},
    )
    assert missing.status_code == 404
    assert missing.json()["code"] == 70004

    plain = make_user("w6-flags-plain@example.com")
    assert client.get(ADMIN_FLAGS, headers=plain["headers"]).status_code == 403


def test_health_dependencies_is_public_and_returns_six_items(client, db_session, make_user, monkeypatch):
    for name in (
        "ROOIEE_VISION_API_KEY", "ROOIEE_SENDGRID_API_KEY", "ROOIEE_S3_BUCKET",
        "ROOIEE_GOOGLE_MAPS_API_KEY", "ROOIEE_POSTHOG_API_KEY", "ROOIEE_FCM_SERVER_KEY",
    ):
        monkeypatch.delenv(name, raising=False)

    response = client.get(HEALTH_DEPS)  # no Authorization header: public
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["items"]) == 6
    assert {item["name"] for item in data["items"]} == {
        "vision", "sendgrid", "s3", "maps", "posthog", "fcm"
    }
    for item in data["items"]:
        assert set(("name", "configured", "enabled", "status", "note")) <= set(item)
        assert item["status"] in ("ok", "degraded")
    assert all(item["status"] == "degraded" for item in data["items"])
    assert data["checked_at"]

    # Both path conventions are served.
    assert client.get(f"/api/v1{HEALTH_DEPS}").status_code == 200

    # status = flag enabled AND credential configured.
    monkeypatch.setenv("ROOIEE_SENDGRID_API_KEY", "dummy-key")
    admin = _admin(client, db_session, make_user, "w6-health-admin@example.com")
    toggled = client.patch(
        f"{ADMIN_FLAGS}/sendgrid_enabled",
        json={"enabled": True},
        headers={**admin, "Idempotency-Key": _key()},
    )
    assert toggled.status_code == 200
    after = client.get(HEALTH_DEPS).json()["data"]["items"]
    sendgrid = next(item for item in after if item["name"] == "sendgrid")
    assert sendgrid["configured"] is True
    assert sendgrid["enabled"] is True
    assert sendgrid["status"] == "ok"
    assert all(item["status"] == "degraded" for item in after if item["name"] != "sendgrid")


# --------------------------------------------------------------------------
# 6. auto_approve reward + M2 regression
# --------------------------------------------------------------------------
def test_auto_approve_pays_reward_reconciles_and_never_double_spends(
    client, db_session, make_user
):
    data, owner = _auto_submission(client, db_session, make_user, reward_points=120)
    assert data["decision"] == "auto_approve"
    assert data["status"] == "approved"

    balance = client.get("/api/v1/ledger/balance", headers=owner["headers"]).json()["data"]
    assert balance["available_points"] == 120
    assert balance["total_points"] == 120
    assert ledger_service.reconcile(db_session)["difference"] == 0

    entries = (
        db_session.query(LedgerEntry)
        .filter_by(reference_type="submission", reference_id=data["submission_id"])
        .all()
    )
    assert len(entries) == 1
    assert entries[0].entry_type.value == "earn_task"
    assert entries[0].idempotency_key == f"earn-task-submission-{data['submission_id']}"

    # A later manual review (same idempotency key) must not pay again.
    reviewer = _reviewer(db_session, make_user, "w6-auto-reviewer@example.com")
    approved = _claim_and_approve(client, reviewer, data["submission_id"])
    assert approved.status_code == 200, approved.text
    assert client.get("/api/v1/ledger/balance", headers=owner["headers"]).json()["data"][
        "available_points"
    ] == 120
    assert ledger_service.reconcile(db_session)["difference"] == 0
    assert _approved_event_count(db_session) == 1


def test_m2_manual_review_closure_still_passes(client, db_session, make_user):
    """Regression: W6 side effects must not disturb the W5 M2 closure."""
    data, owner = _manual_submission(client, db_session, make_user)
    assert data["decision"] == "manual"
    reviewer = _reviewer(db_session, make_user, "w6-m2-reviewer@example.com")
    approved = _claim_and_approve(client, reviewer, data["submission_id"])
    assert approved.status_code == 200

    balance = client.get("/api/v1/ledger/balance", headers=owner["headers"]).json()["data"]
    assert balance["available_points"] == 120

    opened = client.post(
        "/api/v1/blindbox/open",
        json={"tier": "standard"},
        headers={**owner["headers"], "Idempotency-Key": _key()},
    )
    assert opened.status_code == 200, opened.text
    assert opened.json()["data"]["cost_points"] == 100
    assert client.get("/api/v1/ledger/balance", headers=owner["headers"]).json()["data"][
        "available_points"
    ] == 20
    assert ledger_service.reconcile(db_session)["difference"] == 0
    assert _approved_event_count(db_session) == 1
    assert db_session.query(NotificationOutbox).count() >= 1
