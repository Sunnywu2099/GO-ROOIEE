"""W5 F-07 ledger: append-only, idempotency, reconciliation, M2 closure."""

from datetime import datetime, timedelta, timezone

import pytest

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.core.security import create_access_token
from app.models import LedgerEntry, Task, TaskStatus, UserRole
from app.modules.ledger import service as ledger

BASE_LAT, BASE_LNG = 37.8087, -122.4330
LEDGER = "/api/v1/ledger"


def _funded(db_session, make_user, email: str, points: int = 1000) -> dict:
    ctx = make_user(email)
    ctx["user"].available_points = points
    ctx["user"].total_points = points
    db_session.commit()
    return ctx


def _internal_headers(db_session, make_user, email: str) -> dict:
    ctx = make_user(email)
    ctx["user"].role = UserRole.admin
    db_session.commit()
    return {"Authorization": f"Bearer {create_access_token(ctx['user'])}"}


# --------------------------------------------------------------------------
# service: double-spend guards
# --------------------------------------------------------------------------
def test_post_entry_same_idempotency_key_records_once(db_session, make_user):
    ctx = _funded(db_session, make_user, "ledger-idem@example.com", 0)
    first = ledger.post_entry(
        db_session, ctx["id"], "earn_task", 100, "submission", 1, "idem-key-A"
    )
    replay = ledger.post_entry(
        db_session, ctx["id"], "earn_task", 999, "submission", 2, "idem-key-A"
    )
    assert replay.id == first.id
    rows = db_session.query(LedgerEntry).filter_by(user_id=ctx["id"]).all()
    assert len(rows) == 1
    assert ledger.get_balance(db_session, ctx["id"])["available_points"] == 100


def test_business_reference_unique_prevents_double_award(db_session, make_user):
    ctx = _funded(db_session, make_user, "ledger-ref@example.com", 0)
    ledger.post_entry(
        db_session, ctx["id"], "earn_task", 120, "submission", 77, "key-ref-1"
    )
    replay = ledger.post_entry(
        db_session, ctx["id"], "earn_task", 120, "submission", 77, "key-ref-2"
    )
    assert replay.amount == 120
    assert db_session.query(LedgerEntry).filter_by(user_id=ctx["id"]).count() == 1
    assert ledger.get_balance(db_session, ctx["id"])["available_points"] == 120


def test_repeated_submission_reward_is_paid_once(db_session, make_user):
    """Concurrent-style duplicate calls with distinct keys still pay once."""
    ctx = _funded(db_session, make_user, "ledger-double@example.com", 0)
    for key in ("award-key-1", "award-key-2", "award-key-3"):
        ledger.post_entry(
            db_session, ctx["id"], "earn_task", 200, "submission", 900, key
        )
    entries = db_session.query(LedgerEntry).filter_by(user_id=ctx["id"]).all()
    assert len(entries) == 1
    assert ledger.get_balance(db_session, ctx["id"])["total_points"] == 200


def test_reconcile_difference_is_zero_after_mixed_entries(db_session, make_user):
    ctx = _funded(db_session, make_user, "ledger-recon@example.com", 0)
    ledger.post_entry(db_session, ctx["id"], "earn_task", 500, "submission", 10, "rec-1")
    ledger.post_entry(db_session, ctx["id"], "spend_blindbox", -100, "blindbox", 11, "rec-2")
    ledger.post_entry(db_session, ctx["id"], "freeze", -50, "admin", 12, "rec-3")
    result = ledger.reconcile(db_session)
    assert result["difference"] == 0
    assert result["available_ledger_sum"] == 350
    assert result["ledger_sum"] == 400
    balance = ledger.get_balance(db_session, ctx["id"])
    assert balance == {"available_points": 350, "frozen_points": 50, "total_points": 400}


def test_reverse_creates_negative_entry_without_mutating_original(db_session, make_user):
    ctx = _funded(db_session, make_user, "ledger-reverse@example.com", 0)
    original = ledger.post_entry(
        db_session, ctx["id"], "earn_task", 200, "submission", 33, "rev-original"
    )
    version_before, created_before = original.version, original.created_at

    reversal = ledger.reverse(db_session, original.id, "admin_correction")
    assert reversal.amount == -200
    assert reversal.entry_type.value == "reverse"
    assert ledger.get_balance(db_session, ctx["id"])["available_points"] == 0

    db_session.refresh(original)
    assert original.version == version_before  # append-only: no UPDATE
    assert original.created_at == created_before
    assert original.amount == 200

    rows, _, reversed_ids = ledger.list_entries(
        db_session, ctx["id"], Pagination(page=1, pageSize=20)
    )
    assert len(rows) == 2
    assert original.id in reversed_ids
    original_item = next(item for item in rows if item.id == original.id)
    assert ledger.to_item(original_item, reversed_ids)["status"] == "reversed"
    assert ledger.reconcile(db_session)["difference"] == 0

    # reversing twice is idempotent
    assert ledger.reverse(db_session, original.id, "admin_correction").id == reversal.id


def test_insufficient_points_raises_60001(db_session, make_user):
    ctx = _funded(db_session, make_user, "ledger-poor@example.com", 0)
    with pytest.raises(ApiError) as exc:
        ledger.post_entry(
            db_session, ctx["id"], "spend_blindbox", -100, "blindbox", 55, "poor-key"
        )
    assert exc.value.code == 60001
    assert ledger.get_balance(db_session, ctx["id"])["available_points"] == 0


# --------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------
def test_ledger_api_balance_entries_and_reconcile(client, db_session, make_user, new_key):
    ctx = _funded(db_session, make_user, "ledger-api@example.com", 0)
    internal = _internal_headers(db_session, make_user, "ledger-api-admin@example.com")
    posted = client.post(
        f"{LEDGER}/entries",
        json={
            "user_id": ctx["id"],
            "entry_type": "admin_adjust",
            "amount": 570,
            "reference_type": "admin",
            "reference_id": 777,
            "memo": "top up",
        },
        headers={**internal, "Idempotency-Key": new_key()},
    )
    assert posted.status_code == 201, posted.text

    balance = client.get(f"{LEDGER}/balance", headers=ctx["headers"])
    assert balance.json()["data"]["available_points"] == 570

    entries = client.get(f"{LEDGER}/entries", headers=ctx["headers"])
    assert entries.json()["data"]["items"][0]["reference"] == "admin:777"

    reconcile = client.get(f"{LEDGER}/reconcile", headers=ctx["headers"])
    assert reconcile.json()["data"]["difference"] == 0


def test_ledger_reverse_api(client, db_session, make_user, new_key):
    ctx = _funded(db_session, make_user, "ledger-rev-api@example.com", 100)
    internal = _internal_headers(db_session, make_user, "ledger-rev-admin@example.com")
    posted = client.post(
        f"{LEDGER}/entries",
        json={
            "user_id": ctx["id"],
            "entry_type": "earn_task",
            "amount": 40,
            "reference_type": "submission",
            "reference_id": 88,
        },
        headers={**internal, "Idempotency-Key": new_key()},
    )
    entry_id = posted.json()["data"]["id"]
    reversed_resp = client.post(
        f"{LEDGER}/{entry_id}/reverse",
        json={"reason": "admin_correction"},
        headers={**internal, "Idempotency-Key": new_key()},
    )
    assert reversed_resp.status_code == 201, reversed_resp.text
    assert client.get(f"{LEDGER}/balance", headers=ctx["headers"]).json()["data"][
        "available_points"
    ] == 100


def test_plain_user_cannot_post_internal_entry(client, db_session, make_user, new_key):
    ctx = _funded(db_session, make_user, "ledger-forbidden@example.com", 0)
    forbidden = client.post(
        f"{LEDGER}/entries",
        json={
            "user_id": ctx["id"], "entry_type": "earn_task", "amount": 9999,
            "reference_type": "admin", "reference_id": 9999,
        },
        headers={**ctx["headers"], "Idempotency-Key": new_key()},
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["code"] == 20002


# --------------------------------------------------------------------------
# M2 closure: submit -> review approve -> award -> open -> reconcile
# --------------------------------------------------------------------------
def test_m2_closure_award_then_spend_reconciles(client, db_session, make_user, new_key):
    owner = make_user("closure-owner@example.com")
    owner["user"].registration_country = "US"
    db_session.commit()

    task_resp = client.post(
        "/api/v1/tasks",
        json={
            "title": "Sunset field check",
            "description": "Walk the pier and snap the skyline at sunset.",
            "location": {"lat": BASE_LAT, "lng": BASE_LNG},
            "location_name": "Marina Green, SF",
            "reward_points": 120,
            "deadline_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
        headers={**owner["headers"], "Idempotency-Key": new_key()},
    )
    assert task_resp.status_code == 201, task_resp.text
    task_id = task_resp.json()["data"]["id"]
    task = db_session.get(Task, task_id)
    task.status = TaskStatus.open
    task.published_at = datetime.now(timezone.utc)
    db_session.commit()

    # Phase 1: accept the experience before handing in proof.
    client.post(
        f"/api/v1/tasks/{task_id}/accept",
        headers={**owner["headers"], "Idempotency-Key": new_key()},
    )
    submitted = client.post(
        "/api/v1/submissions",
        json={
            "task_id": task_id,
            "object_key": "sub/closure/1.jpg",
            "gps": {"lat": BASE_LAT, "lng": BASE_LNG},
            "gps_accuracy_m": 12,
            "text_content": "A wonderful sunset walk with friends",
            "client_submitted_at": (datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(),
            # No EXIF (+20) and JP vs US registration (+10) => manual review.
            "device_signals": {
                "platform": "web", "accuracy": 12, "https": True,
                "submit_country": "JP",
            },
        },
        headers={**owner["headers"], "Idempotency-Key": new_key()},
    )
    assert submitted.status_code == 201, submitted.text
    data = submitted.json()["data"]
    assert data["decision"] == "manual"
    submission_id = data["submission_id"]

    reviewer = make_user("closure-reviewer@example.com")
    reviewer["user"].role = UserRole.reviewer
    db_session.commit()
    reviewer["headers"] = {
        "Authorization": f"Bearer {create_access_token(reviewer['user'])}"
    }
    claimed = client.post(
        f"/api/v1/verifications/{submission_id}/claim",
        headers={**reviewer["headers"], "Idempotency-Key": new_key()},
    )
    assert claimed.status_code == 200, claimed.text

    approved = client.post(
        f"/api/v1/verifications/{submission_id}/review",
        json={"decision": "approve", "reason": "site verified"},
        headers={**reviewer["headers"], "Idempotency-Key": new_key()},
    )
    assert approved.status_code == 200, approved.text

    balance = client.get(f"{LEDGER}/balance", headers=owner["headers"]).json()["data"]
    assert balance["available_points"] == 120

    # A second approval (different endpoint/key) must not pay twice.
    replay = client.post(
        f"/api/v1/verifications/{submission_id}/approve",
        headers={**reviewer["headers"], "Idempotency-Key": new_key()},
    )
    assert replay.status_code == 200
    assert client.get(f"{LEDGER}/balance", headers=owner["headers"]).json()["data"][
        "available_points"
    ] == 120

    opened = client.post(
        "/api/v1/blindbox/open",
        json={"tier": "standard"},
        headers={**owner["headers"], "Idempotency-Key": new_key()},
    )
    assert opened.status_code == 200, opened.text
    assert opened.json()["data"]["cost_points"] == 100
    assert client.get(f"{LEDGER}/balance", headers=owner["headers"]).json()["data"][
        "available_points"
    ] == 20

    reconcile = client.get(f"{LEDGER}/reconcile", headers=owner["headers"]).json()["data"]
    assert reconcile["difference"] == 0

    entries = client.get(f"{LEDGER}/entries", headers=owner["headers"]).json()["data"]["items"]
    assert {item["entry_type"] for item in entries} >= {"earn_task", "spend_blindbox"}
