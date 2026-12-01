"""W5 blindbox: disclosed odds, monthly cap, debit + idempotent opening."""

import pytest

from app.models import LedgerEntry
from app.modules.blindbox import service as blindbox
from app.modules.ledger import service as ledger

BLINDBOX = "/api/v1/blindbox"


def _funded(db_session, make_user, email: str, points: int = 1000) -> dict:
    ctx = make_user(email)
    ctx["user"].available_points = points
    ctx["user"].total_points = points
    db_session.commit()
    return ctx


def test_catalog_is_public_and_discloses_probabilities(client, db_session):
    response = client.get(f"{BLINDBOX}/catalog")
    assert response.status_code == 200
    items = response.json()["data"]["items"]
    assert {item["rarity"] for item in items} == {"common", "rare", "epic", "legendary"}
    assert sum(item["probability"] for item in items) == pytest.approx(1.0)
    assert response.json()["data"]["costs"]["standard"] == 100
    assert response.json()["data"]["costs"]["premium"] == 250


def test_open_box_debits_exact_points_and_creates_order(
    client, db_session, make_user, new_key
):
    ctx = _funded(db_session, make_user, "box-open@example.com", 1000)
    response = client.post(
        f"{BLINDBOX}/open",
        json={"tier": "standard"},
        headers={**ctx["headers"], "Idempotency-Key": new_key()},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["cost_points"] == 100
    assert data["ledger_entry_id"] is not None

    balance = client.get(f"{BLINDBOX}/progress", headers=ctx["headers"]).json()["data"]
    assert balance["available_points"] == 900
    orders = client.get(f"{BLINDBOX}/orders", headers=ctx["headers"]).json()["data"]
    assert orders["pageMeta"]["total"] == 1
    assert orders["items"][0]["ledger_entry_id"] == data["ledger_entry_id"]


def test_monthly_limit_rejects_third_open_with_60002(
    client, db_session, make_user, new_key
):
    ctx = _funded(db_session, make_user, "box-limit@example.com", 1000)
    for index in range(2):
        response = client.post(
            f"{BLINDBOX}/open",
            json={"tier": "standard"},
            headers={**ctx["headers"], "Idempotency-Key": new_key()},
        )
        assert response.status_code == 200, response.text
    third = client.post(
        f"{BLINDBOX}/open",
        json={"tier": "standard"},
        headers={**ctx["headers"], "Idempotency-Key": new_key()},
    )
    assert third.status_code == 422
    assert third.json()["code"] == 60002
    assert client.get(f"{BLINDBOX}/progress", headers=ctx["headers"]).json()["data"][
        "monthly_opened"
    ] == 2


def test_insufficient_points_rejected_with_60001(client, db_session, make_user, new_key):
    ctx = _funded(db_session, make_user, "box-poor@example.com", 0)
    response = client.post(
        f"{BLINDBOX}/open",
        json={"tier": "standard"},
        headers={**ctx["headers"], "Idempotency-Key": new_key()},
    )
    assert response.status_code == 422
    assert response.json()["code"] == 60001
    assert client.get(f"{BLINDBOX}/orders", headers=ctx["headers"]).json()["data"][
        "pageMeta"
    ]["total"] == 0


def test_progress_percent_and_next_tier(client, db_session, make_user):
    ctx = _funded(db_session, make_user, "box-progress@example.com", 250)
    blindbox.upsert_reward(
        db_session,
        {
            "reward_code": "sticker_pack_sf", "name": "SF sticker pack",
            "rarity": "common", "probability": 0.65, "cost_points": 500,
        },
    )
    data = client.get(f"{BLINDBOX}/progress", headers=ctx["headers"]).json()["data"]
    assert data["available_points"] == 250
    assert data["next_tier_points"] == 500
    assert data["progress_percent"] == 50.0
    assert data["monthly_opened"] == 0


def test_same_key_opens_once(client, db_session, make_user, new_key):
    ctx = _funded(db_session, make_user, "box-idem@example.com", 1000)
    key = new_key()
    first = client.post(
        f"{BLINDBOX}/open",
        json={"tier": "standard"},
        headers={**ctx["headers"], "Idempotency-Key": key},
    )
    replay = client.post(
        f"{BLINDBOX}/open",
        json={"tier": "standard"},
        headers={**ctx["headers"], "Idempotency-Key": key},
    )
    assert first.status_code == 200
    assert replay.status_code == 200
    assert replay.json()["data"]["order_id"] == first.json()["data"]["order_id"]
    assert client.get(f"{BLINDBOX}/orders", headers=ctx["headers"]).json()["data"][
        "pageMeta"
    ]["total"] == 1
    assert client.get(f"{BLINDBOX}/progress", headers=ctx["headers"]).json()["data"][
        "available_points"
    ] == 900


def test_premium_tier_costs_more(db_session, make_user):
    ctx = _funded(db_session, make_user, "box-premium@example.com", 1000)
    result = blindbox.open_box(db_session, ctx["user"], "premium", "premium-key-1")
    assert result["cost_points"] == 250
    assert ledger.get_balance(db_session, ctx["id"])["available_points"] == 750


def test_weighted_draw_is_deterministic_with_injected_rng(db_session):
    rewards = blindbox.list_rewards(db_session)
    assert blindbox.draw(rewards, rng=lambda: 0.0).rarity.value == "common"
    assert blindbox.draw(rewards, rng=lambda: 0.99).rarity.value == "legendary"


def test_reconcile_after_blindbox_spend(db_session, make_user):
    ctx = _funded(db_session, make_user, "box-recon@example.com", 0)
    # Seed the materialized balance through the ledger so the books agree.
    ledger.post_entry(
        db_session, ctx["id"], "earn_task", 1000, "submission", 12345, "box-recon-earn"
    )
    blindbox.open_box(db_session, ctx["user"], "standard", "box-recon-key")
    assert ledger.reconcile(db_session)["difference"] == 0
    assert db_session.query(LedgerEntry).filter_by(user_id=ctx["id"]).count() == 2
