"""W5 F-12 admin: RBAC, CRUD, audit trail and export jobs."""

from datetime import datetime, timedelta, timezone

from app.core.security import create_access_token
from app.models import UserRole

ADMIN = "/api/v1/admin"


def _admin(db_session, make_user, email: str = "w5-admin@example.com") -> dict:
    ctx = make_user(email)
    ctx["user"].role = UserRole.admin
    db_session.commit()
    ctx["headers"] = {"Authorization": f"Bearer {create_access_token(ctx['user'])}"}
    return ctx


def _create_task(client, owner, new_key) -> int:
    response = client.post(
        "/api/v1/tasks",
        json={
            "title": "Admin managed task",
            "description": "A task whose lifecycle is managed from the console.",
            "location": {"lat": 37.8087, "lng": -122.4330},
            "location_name": "Marina Green, SF",
            "reward_points": 90,
            "deadline_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
        headers={**owner["headers"], "Idempotency-Key": new_key()},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def test_plain_user_cannot_use_admin_endpoints(
    client, db_session, make_user, new_key
):
    plain = make_user("admin-denied@example.com")
    listings = client.get(f"{ADMIN}/tasks", headers=plain["headers"])
    assert listings.status_code == 403
    assert listings.json()["code"] == 20002

    mutation = client.patch(
        f"{ADMIN}/users/{plain['id']}",
        json={"status": "suspended"},
        headers={**plain["headers"], "Idempotency-Key": new_key()},
    )
    assert mutation.status_code == 403
    assert mutation.json()["code"] == 20002


def test_admin_task_list_and_patch_writes_audit(
    client, db_session, make_user, new_key
):
    admin = _admin(db_session, make_user, "admin-tasks@example.com")
    owner = make_user("admin-task-owner@example.com")
    task_id = _create_task(client, owner, new_key)

    listed = client.get(f"{ADMIN}/tasks?status=pending_review", headers=admin["headers"])
    assert listed.status_code == 200
    assert task_id in [row["id"] for row in listed.json()["data"]["items"]]

    patched = client.patch(
        f"{ADMIN}/tasks/{task_id}",
        json={"status": "open", "featured": True},
        headers={**admin["headers"], "Idempotency-Key": new_key()},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["data"]["status"] == "open"
    assert patched.json()["data"]["featured"] is True

    logs = client.get(
        f"{ADMIN}/audit-logs?action=task.update", headers=admin["headers"]
    ).json()["data"]
    assert logs["pageMeta"]["total"] >= 1
    log = logs["items"][0]
    assert log["before_state"]["status"] == "pending_review"
    assert log["after_state"]["featured"] is True
    assert log["actor_id"] == admin["id"]


def test_admin_user_list_patch_and_audit_filter(
    client, db_session, make_user, new_key
):
    admin = _admin(db_session, make_user, "admin-users@example.com")
    target = make_user("admin-target@example.com")

    listed = client.get(f"{ADMIN}/users", headers=admin["headers"])
    assert listed.status_code == 200
    assert target["id"] in [row["id"] for row in listed.json()["data"]["items"]]

    patched = client.patch(
        f"{ADMIN}/users/{target['id']}",
        json={"status": "suspended", "role": "reviewer"},
        headers={**admin["headers"], "Idempotency-Key": new_key()},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["data"]["status"] == "suspended"
    assert patched.json()["data"]["role"] == "reviewer"

    logs = client.get(
        f"{ADMIN}/audit-logs?action=user.update&actor_id={admin['id']}",
        headers=admin["headers"],
    ).json()["data"]
    assert logs["pageMeta"]["total"] == 1
    assert logs["items"][0]["before_state"]["role"] == "user"
    assert logs["items"][0]["after_state"]["status"] == "suspended"


def test_admin_ledger_adjust_posts_entry_and_audit(
    client, db_session, make_user, new_key
):
    admin = _admin(db_session, make_user, "admin-adjust@example.com")
    target = make_user("adjust-target@example.com")

    adjusted = client.post(
        f"{ADMIN}/ledger/adjust",
        json={
            "user_id": target["id"], "amount": 150, "reason": "goodwill adjustment"
        },
        headers={**admin["headers"], "Idempotency-Key": new_key()},
    )
    assert adjusted.status_code == 201, adjusted.text
    assert adjusted.json()["data"]["ledger_entry_id"] is not None

    balance = client.get("/api/v1/ledger/balance", headers=target["headers"]).json()["data"]
    assert balance["available_points"] == 150
    assert client.get("/api/v1/ledger/reconcile", headers=admin["headers"]).json()["data"][
        "difference"
    ] == 0

    logs = client.get(
        f"{ADMIN}/audit-logs?action=ledger.adjust", headers=admin["headers"]
    ).json()["data"]
    assert logs["pageMeta"]["total"] == 1
    assert logs["items"][0]["after_state"]["amount"] == 150


def test_admin_reward_configuration_updates_catalog(
    client, db_session, make_user, new_key
):
    admin = _admin(db_session, make_user, "admin-rewards@example.com")
    configured = client.post(
        f"{ADMIN}/blindbox/rewards",
        json={
            "reward_code": "sticker_pack_sf", "name": "SF sticker pack",
            "rarity": "common", "probability": 0.65, "cost_points": 500,
        },
        headers={**admin["headers"], "Idempotency-Key": new_key()},
    )
    assert configured.status_code == 201, configured.text

    catalog = client.get("/api/v1/blindbox/catalog").json()["data"]
    assert any(
        item["reward_code"] == "sticker_pack_sf" and item["cost_points"] == 500
        for item in catalog["items"]
    )
    logs = client.get(
        f"{ADMIN}/audit-logs?action=blindbox.reward.update", headers=admin["headers"]
    ).json()["data"]
    assert logs["pageMeta"]["total"] == 1
    assert logs["items"][0]["before_state"]["cost_points"] == 100


def test_admin_export_job_lifecycle(client, db_session, make_user, new_key):
    admin = _admin(db_session, make_user, "admin-export@example.com")
    started = client.post(
        f"{ADMIN}/exports",
        json={"resource": "ledger", "filters": {}},
        headers={**admin["headers"], "Idempotency-Key": new_key()},
    )
    assert started.status_code == 202, started.text
    job = started.json()["data"]
    assert job["job_id"].startswith("exp_")
    assert job["status"] == "ready"

    polled = client.get(f"{ADMIN}/exports/{job['job_id']}", headers=admin["headers"])
    assert polled.status_code == 200
    assert polled.json()["data"]["download_url"] == job["download_url"]

    downloaded = client.get(job["download_url"], headers=admin["headers"])
    assert downloaded.status_code == 200
    assert "entry_type" in downloaded.text
