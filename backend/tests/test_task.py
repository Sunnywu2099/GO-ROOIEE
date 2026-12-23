from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app.core.errors import ApiError
from app.models.task import Task, TaskStatus
from app.modules.task import service
from tests.conftest import admin_headers

TASKS = "/api/v1/tasks"


def _future(days: int = 7) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat().replace("+00:00", "Z")


def _task_payload(**overrides) -> dict:
    payload = {
        "title": "Sunset kayak at Marina Green",
        "description": "Paddle 30 min at sunset and snap the skyline.",
        "location": {"lat": 37.8087, "lng": -122.4330},
        "location_name": "Marina Green, SF",
        "reward_points": 120,
        "deadline_at": _future(),
    }
    payload.update(overrides)
    return payload


def _create_task(client, headers: dict, **overrides) -> dict:
    response = client.post(
        TASKS,
        json=_task_payload(**overrides),
        headers={**headers, "Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 201, response.text
    assert response.json()["code"] == 0
    return response.json()["data"]


def _open_task(db_session, task_id: int) -> None:
    """Stand-in for admin review (pending_review -> open) in Sprint1."""
    task = db_session.get(Task, task_id)
    task.status = TaskStatus.open
    task.published_at = datetime.now(timezone.utc)
    db_session.commit()


def test_create_list_detail_and_filters(client, db_session, make_user):
    account = make_user("publisher@example.com")
    created = _create_task(client, account["headers"])
    task_id = created["id"]

    assert created["status"] == "pending_review"
    assert created["location"] == {"lat": 37.8087, "lng": -122.433}
    assert "lat" not in created and "lng" not in created
    assert created["accept_count"] == 0
    assert created["max_acceptants"] == 1

    # Unpublished task is visible to its creator only.
    detail = client.get(f"{TASKS}/{task_id}", headers=account["headers"])
    assert detail.status_code == 200
    assert detail.json()["data"]["remaining_slots"] == 1

    square = client.get(TASKS)
    assert square.status_code == 200
    assert square.json()["data"]["items"] == []

    _open_task(db_session, task_id)

    square = client.get(TASKS)
    page = square.json()["data"]
    assert square.status_code == 200
    assert len(page["items"]) == 1
    assert page["pageMeta"] == {"page": 1, "pageSize": 20, "total": 1, "totalPages": 1}

    assert client.get(f"{TASKS}?min_points=9999").json()["data"]["items"] == []
    assert client.get(f"{TASKS}?max_points=1").json()["data"]["items"] == []
    near = client.get(f"{TASKS}?near=37.8087,-122.4330:5000").json()["data"]
    assert len(near["items"]) == 1
    far = client.get(f"{TASKS}?near=0,0:500").json()["data"]
    assert far["items"] == []

    before = client.get(f"{TASKS}?deadline_before={_future(days=30)}").json()["data"]
    assert len(before["items"]) == 1


def test_two_users_accept_independently_and_duplicate_is_blocked(client, db_session, make_user):
    """Phase 1: accepting writes only task_participations, never tasks."""
    publisher = make_user("owner@example.com")
    user_a = make_user("taker-a@example.com")
    user_b = make_user("taker-b@example.com")
    task_id = _create_task(client, publisher["headers"])["id"]
    _open_task(db_session, task_id)

    first = client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**user_a["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert first.status_code == 201, first.text
    assert first.json()["data"]["status"] == "accepted"
    assert first.json()["data"]["participation"]["status"] == "accepted"

    second = client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**user_b["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert second.status_code == 201, second.text

    duplicate = client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**user_a["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == 30002

    task = db_session.get(Task, task_id)
    assert task.status == TaskStatus.open
    assert task.accept_count == 0
    assert task.version == 1

    state_a = client.get(
        f"{TASKS}/{task_id}/participation", headers=user_a["headers"]
    ).json()["data"]
    state_b = client.get(
        f"{TASKS}/{task_id}/participation", headers=user_b["headers"]
    ).json()["data"]
    assert state_a["participating"] and state_b["participating"]
    assert state_a["participation"]["id"] != state_b["participation"]["id"]


def test_illegal_status_transition(client, make_user):
    account = make_user("illegal@example.com")
    task_id = _create_task(client, account["headers"])["id"]  # pending_review

    response = client.post(
        f"{TASKS}/{task_id}/accept",
        headers={**account["headers"], "Idempotency-Key": str(uuid4())},
    )
    # Phase 1: unpublished public experience -> 30004 (not a global-state 30003).
    assert response.status_code == 422
    assert response.json()["code"] == 30004


def test_concurrent_duplicate_accept_maps_to_30002():
    """Phase 1: the (task_id, user_id) unique constraint is the concurrency guard."""
    from sqlalchemy.exc import IntegrityError

    from app.modules.participation import service as participation_service

    user = MagicMock(id=7, email_verified=True)
    task = Task(
        id=1,
        creator_id=1,
        title="Concurrent task",
        description="An open task two requests race to join.",
        lat=0.0,
        lng=0.0,
        reward_points=10,
        status=TaskStatus.open,
        deadline_at=datetime.now(timezone.utc) + timedelta(days=1),
        accept_count=0,
        max_acceptants=1,
        version=1,
    )
    db = MagicMock()
    db.get.return_value = task
    db.scalar.return_value = None  # no pre-existing participation
    db.commit.side_effect = IntegrityError("INSERT", {}, Exception("uq_task_participations"))

    with pytest.raises(ApiError) as caught:
        participation_service.accept(db, user, 1)
    assert caught.value.code == 30002
    db.rollback.assert_called_once()


def test_unpublished_task_visibility_rules(client, db_session, make_user):
    owner = make_user("visibility@example.com")
    outsider = make_user("outsider@example.com")
    task_id = _create_task(client, owner["headers"])["id"]

    anonymous = client.get(f"{TASKS}/{task_id}")
    assert anonymous.status_code == 404
    assert anonymous.json()["code"] == 30001

    as_outsider = client.get(f"{TASKS}/{task_id}", headers=outsider["headers"])
    assert as_outsider.status_code == 404
    assert as_outsider.json()["code"] == 30001

    as_admin = client.get(
        f"{TASKS}/{task_id}", headers=admin_headers(db_session, outsider["user"])
    )
    assert as_admin.status_code == 200


def test_idempotent_create_replays_first_response(client, db_session, make_user):
    account = make_user("idem@example.com")
    key = str(uuid4())
    headers = {**account["headers"], "Idempotency-Key": key}

    payload = _task_payload()
    first = client.post(TASKS, json=payload, headers=headers)
    second = client.post(TASKS, json=payload, headers=headers)
    assert first.status_code == second.status_code == 201
    assert first.json()["data"]["id"] == second.json()["data"]["id"]
    assert db_session.scalar(select(func.count()).select_from(Task)) == 1

    different_body = client.post(
        TASKS,
        json=_task_payload(title="A completely different title"),
        headers=headers,
    )
    assert different_body.status_code == 409
    assert different_body.json()["code"] == 10003


def test_create_requires_auth_and_future_deadline(client, make_user):
    account = make_user("deadline@example.com")
    anonymous = client.post(
        TASKS, json=_task_payload(), headers={"Idempotency-Key": str(uuid4())}
    )
    assert anonymous.status_code == 401
    assert anonymous.json()["code"] == 20001

    expired = client.post(
        TASKS,
        json=_task_payload(deadline_at=_future(days=-1)),
        headers={**account["headers"], "Idempotency-Key": str(uuid4())},
    )
    assert expired.status_code == 422
    assert expired.json()["code"] == 10001
