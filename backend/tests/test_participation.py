"""Phase 1 — Task Participation Refactor acceptance tests.

Covers: independent per-user participation, duplicate / concurrency guards,
unchanged Task global state, submission gating and status consistency,
public-experience edge cases and the historic Submission backfill policy.
"""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.models import (
    ParticipationStatus,
    Submission,
    SubmissionStatus,
    Task,
    TaskParticipation,
    TaskStatus,
)
from app.modules.participation import service as participation_service

TASKS = "/api/v1/tasks"
SUBMISSIONS = "/api/v1/submissions"
BASE_LAT, BASE_LNG = 37.8087, -122.4330


def _future(days: int = 7) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def _create_task(client, headers, **overrides) -> int:
    payload = {
        "title": "Sunset kayak at Marina Green",
        "description": "Paddle 30 min at sunset and snap the skyline.",
        "location": {"lat": BASE_LAT, "lng": BASE_LNG},
        "location_name": "Marina Green, SF",
        "reward_points": 120,
        "deadline_at": _future(),
    }
    payload.update(overrides)
    response = client.post(
        TASKS, json=payload, headers={**headers, "Idempotency-Key": str(uuid4())}
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def _open(db_session, task_id: int) -> None:
    task = db_session.get(Task, task_id)
    task.status = TaskStatus.open
    task.published_at = datetime.now(timezone.utc)
    db_session.commit()


def _accept(client, headers, task_id: int):
    return client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )


def _state(client, headers, task_id: int) -> dict:
    response = client.get(f"{TASKS}/{task_id}/participation", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["data"]


def _submit(client, headers, task_id: int):
    return client.post(
        SUBMISSIONS,
        json={
            "task_id": task_id,
            "object_key": f"sub/{task_id}/1.jpg",
            "gps": {"lat": BASE_LAT, "lng": BASE_LNG},
            "gps_accuracy_m": 12,
            "text_content": "A wonderful sunset walk with friends",
            "client_submitted_at": (datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(),
            "device_signals": {
                "platform": "web", "accuracy": 12, "https": True,
                "exif_gps_lat": BASE_LAT, "exif_gps_lng": BASE_LNG,
            },
        },
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )


def test_a_and_b_participate_independently_without_touching_task(client, db_session, make_user):
    owner = make_user("p1-owner@example.com")
    a = make_user("p1-a@example.com")
    b = make_user("p1-b@example.com")
    task_id = _create_task(client, owner["headers"])
    _open(db_session, task_id)
    before = db_session.get(Task, task_id)

    assert _accept(client, a["headers"], task_id).status_code == 201
    assert _accept(client, b["headers"], task_id).status_code == 201

    task = db_session.get(Task, task_id)
    assert task.status == TaskStatus.open
    assert task.status == before.status
    assert task.accept_count == 0 and task.version == 1

    sa, sb = _state(client, a["headers"], task_id), _state(client, b["headers"], task_id)
    assert sa["participating"] and sb["participating"]
    assert sa["participation"]["status"] == sb["participation"]["status"] == "accepted"
    assert sa["participation"]["id"] != sb["participation"]["id"]

    # A's submission must not change B's state.
    assert _submit(client, a["headers"], task_id).status_code == 201
    assert _state(client, a["headers"], task_id)["participation"]["status"] == "completed"
    assert _state(client, b["headers"], task_id)["participation"]["status"] == "accepted"


def test_duplicate_accept_and_participation_state_endpoint(client, db_session, make_user):
    owner = make_user("p1-dup-owner@example.com")
    a = make_user("p1-dup-a@example.com")
    b = make_user("p1-dup-b@example.com")
    task_id = _create_task(client, owner["headers"])
    _open(db_session, task_id)

    assert _state(client, b["headers"], task_id) == {
        "task_id": task_id, "participating": False, "participation": None
    }
    first = _accept(client, a["headers"], task_id)
    assert first.status_code == 201
    assert first.json()["data"]["status"] == "accepted"
    assert first.json()["data"]["participation"]["accepted_at"] is not None

    duplicate = _accept(client, a["headers"], task_id)
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == 30002

    # Endpoint requires auth and is strictly scoped to the caller.
    assert client.get(f"{TASKS}/{task_id}/participation").status_code == 401
    assert _state(client, b["headers"], task_id)["participating"] is False

    rows = db_session.query(TaskParticipation).filter_by(task_id=task_id).all()
    assert len(rows) == 1


def test_submission_requires_participation_and_reports_30005(client, db_session, make_user):
    owner = make_user("p1-gate-owner@example.com")
    user = make_user("p1-gate-user@example.com")
    task_id = _create_task(client, owner["headers"])
    _open(db_session, task_id)

    response = _submit(client, user["headers"], task_id)
    assert response.status_code == 422
    assert response.json()["code"] == 30005
    assert db_session.query(Submission).count() == 0
    assert _state(client, user["headers"], task_id)["participating"] is False


def test_participation_status_follows_submission_lifecycle(client, db_session, make_user):
    owner = make_user("p1-sync-owner@example.com")
    task_id = _create_task(client, owner["headers"])
    _open(db_session, task_id)
    assert _accept(client, owner["headers"], task_id).status_code == 201

    response = _submit(client, owner["headers"], task_id)
    assert response.status_code == 201, response.text
    # auto_approve -> submission.approved -> participation.completed
    assert response.json()["data"]["status"] == "approved"
    participation = _state(client, owner["headers"], task_id)["participation"]
    assert participation["status"] == "completed"
    assert participation["completed_at"] is not None

    duplicate = _submit(client, owner["headers"], task_id)
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == 40004


def test_accept_edge_cases_not_found_unpublished_archived_expired(client, db_session, make_user):
    owner = make_user("p1-edge@example.com")
    headers = owner["headers"]

    missing = _accept(client, headers, 999999)
    assert missing.status_code == 404 and missing.json()["code"] == 30001

    unpublished = _create_task(client, headers)
    resp = _accept(client, headers, unpublished)
    assert resp.status_code == 422 and resp.json()["code"] == 30004

    archived = _create_task(client, headers)
    _open(db_session, archived)
    task = db_session.get(Task, archived)
    task.status = TaskStatus.cancelled
    db_session.commit()
    resp = _accept(client, headers, archived)
    assert resp.status_code == 422 and resp.json()["code"] == 30003

    expired = _create_task(client, headers)
    # create rejects past deadlines; simulate an opened task that has since expired.
    task = db_session.get(Task, expired)
    task.status = TaskStatus.open
    task.deadline_at = datetime.now(timezone.utc) - timedelta(days=1)
    db_session.commit()
    resp = _accept(client, headers, expired)
    assert resp.status_code == 422 and resp.json()["code"] == 30004


def test_backfill_only_from_real_submissions_and_is_idempotent(client, db_session, make_user):
    owner = make_user("p1-backfill@example.com")
    task_id = _create_task(client, owner["headers"])
    _open(db_session, task_id)

    # No proof => never guess a participation.
    assert participation_service.backfill_from_history(db_session, task_id, owner["id"]) is None

    now = datetime.now(timezone.utc)
    db_session.add(
        Submission(
            task_id=task_id,
            user_id=owner["id"],
            attempt=1,
            object_key=f"sub/{task_id}/legacy.jpg",
            gps_lat=BASE_LAT,
            gps_lng=BASE_LNG,
            text_content="A legacy proof row from before Phase 1",
            client_submitted_at=now,
            server_received_at=now,
            status=SubmissionStatus.approved,
            version=1,
        )
    )
    db_session.commit()

    created = participation_service.backfill_from_history(db_session, task_id, owner["id"])
    assert created is not None
    assert created.status == ParticipationStatus.completed
    # Idempotent: a second call returns the same row, no second insert.
    again = participation_service.backfill_from_history(db_session, task_id, owner["id"])
    assert again is not None and again.id == created.id
    assert db_session.query(TaskParticipation).filter_by(task_id=task_id).count() == 1

    # Old client with a historic submission can still submit via the API path.
    state = _state(client, owner["headers"], task_id)
    assert state["participating"] is True
    assert state["participation"]["status"] == "completed"
