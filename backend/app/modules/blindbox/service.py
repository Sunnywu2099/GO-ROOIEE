"""Virtual blindbox: freeze -> draw -> debit -> order in one transaction."""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone
from math import ceil

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.models.blindbox import (
    BlindboxOrder,
    BlindboxOrderStatus,
    BlindboxRarity,
    BlindboxReward,
)
from app.models.ledger import LedgerEntryType
from app.models.user import User
from app.modules.ledger.service import post_entry

MONTHLY_LIMIT = 2
TIER_MULTIPLIER = {"standard": 1.0, "premium": 2.5}

# V1.0 default pool (probabilities sum to 1.0); admin may override in the DB.
DEFAULT_REWARDS: tuple[dict, ...] = (
    {"reward_code": "sticker_pack_sf", "name": "SF sticker pack", "rarity": "common", "probability": 0.65, "cost_points": 100},
    {"reward_code": "tote_bag_sf", "name": "SF tote bag", "rarity": "rare", "probability": 0.25, "cost_points": 100},
    {"reward_code": "sunset_print", "name": "Sunset print", "rarity": "epic", "probability": 0.08, "cost_points": 100},
    {"reward_code": "secret_pin", "name": "Secret pin", "rarity": "legendary", "probability": 0.02, "cost_points": 100},
)


def _month_bounds() -> tuple[datetime, datetime]:
    """Naive UTC month window — SQLite DATETIME stores no timezone suffix."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    end = (start + timedelta(days=32)).replace(day=1)
    return start, end


def seed_rewards(db: Session) -> list[BlindboxReward]:
    """Lazy seed so a fresh DB has a documented pool before admin edits it."""
    rows = list(db.scalars(select(BlindboxReward).order_by(BlindboxReward.id)))
    if not rows:
        for item in DEFAULT_REWARDS:
            db.add(
                BlindboxReward(
                    reward_code=item["reward_code"],
                    name=item["name"],
                    rarity=BlindboxRarity(item["rarity"]),
                    probability=item["probability"],
                    cost_points=item["cost_points"],
                    cost_points_premium=round(item["cost_points"] * TIER_MULTIPLIER["premium"]),
                    active=True,
                )
            )
        db.commit()
        rows = list(db.scalars(select(BlindboxReward).order_by(BlindboxReward.id)))
    return rows


def list_rewards(db: Session) -> list[BlindboxReward]:
    rows = seed_rewards(db)
    return [row for row in rows if row.active]


def catalog(db: Session) -> dict:
    rewards = list_rewards(db)
    costs = sorted({row.cost_points for row in rewards})
    base = costs[0] if costs else 100
    return {
        "items": [
            {
                "reward_code": row.reward_code,
                "name": row.name,
                "rarity": row.rarity.value,
                "probability": row.probability,
                "cost_points": row.cost_points,
            }
            for row in rewards
        ],
        "costs": {
            "standard": base,
            "premium": round(base * TIER_MULTIPLIER["premium"]),
        },
    }


def monthly_opened(db: Session, user_id: int) -> int:
    start, end = _month_bounds()
    return int(
        db.scalar(
            select(func.count())
            .select_from(BlindboxOrder)
            .where(
                BlindboxOrder.user_id == user_id,
                BlindboxOrder.deleted_at.is_(None),
                BlindboxOrder.created_at >= start,
                BlindboxOrder.created_at < end,
            )
        )
        or 0
    )


def progress(db: Session, user: User) -> dict:
    rewards = list_rewards(db)
    costs = sorted({row.cost_points for row in rewards})
    available = user.available_points
    next_tier = next((cost for cost in costs if cost > available), costs[-1] if costs else 100)
    percent = 0.0 if next_tier <= 0 else min(100.0, round(available / next_tier * 100, 2))
    return {
        "available_points": available,
        "next_tier_points": next_tier,
        "progress_percent": percent,
        "monthly_opened": monthly_opened(db, user.id),
    }


def draw(rewards: list[BlindboxReward], rng=None) -> BlindboxReward:
    """Weighted pick; an injected rng makes tests deterministic."""
    roll = (rng or random.random)()
    cumulative = 0.0
    for reward in rewards:
        cumulative += reward.probability
        if roll < cumulative:
            return reward
    return rewards[-1]


def to_order_dict(order: BlindboxOrder) -> dict:
    return {
        "order_id": order.id,
        "tier": order.tier,
        "reward_code": order.reward_code,
        "rarity": order.rarity.value,
        "cost_points": order.cost_points,
        "ledger_entry_id": order.ledger_entry_id,
    }


def open_box(
    db: Session,
    user: User,
    tier: str,
    idempotency_key: str,
    *,
    rng=None,
) -> dict:
    """先冻结(乐观锁预留) → 按概率抽奖 → 扣积分 → 生成订单，单事务完成。"""
    if tier not in TIER_MULTIPLIER:
        raise ApiError(10001, 400, "invalid blindbox tier")

    existing = db.scalar(
        select(BlindboxOrder).where(BlindboxOrder.idempotency_key == idempotency_key)
    )
    if existing is not None:
        return to_order_dict(existing)  # idempotent replay, no second spend

    if monthly_opened(db, user.id) >= MONTHLY_LIMIT:
        raise ApiError(60002, 422, f"monthly blindbox limit reached ({MONTHLY_LIMIT})")

    reward = draw(list_rewards(db), rng)
    cost = round(reward.cost_points * TIER_MULTIPLIER[tier])
    order = BlindboxOrder(
        user_id=user.id,
        tier=tier,
        reward_code=reward.reward_code,
        rarity=reward.rarity,
        cost_points=cost,
        status=BlindboxOrderStatus.fulfilled_virtual,
        idempotency_key=idempotency_key,
    )
    db.add(order)
    db.flush()  # allocate order_id for the ledger reference

    try:
        entry = post_entry(
            db,
            user_id=user.id,
            entry_type=LedgerEntryType.spend_blindbox.value,
            amount=-cost,
            reference_type="blindbox",
            reference_id=order.id,
            idempotency_key=f"blindbox-{idempotency_key}",
            memo=f"virtual box #{order.id} ({tier})",
            commit=False,
        )
        order.ledger_entry_id = entry.id
        db.commit()
    except Exception:
        db.rollback()
        raise
    return to_order_dict(order)


def list_orders(
    db: Session, user_id: int, page: Pagination
) -> tuple[list[BlindboxOrder], int]:
    stmt = select(BlindboxOrder).where(
        BlindboxOrder.user_id == user_id, BlindboxOrder.deleted_at.is_(None)
    )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(BlindboxOrder.id.desc()).limit(page.pageSize).offset(page.offset)
        )
    )
    return rows, total


def order_page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }


def upsert_reward(db: Session, payload: dict) -> tuple[BlindboxReward, dict | None, dict]:
    """Admin pool editor. Returns (row, before_state, after_state) for audit."""
    reward = db.scalar(
        select(BlindboxReward).where(BlindboxReward.reward_code == payload["reward_code"])
    )
    before = to_reward_dict(reward) if reward is not None else None
    if reward is None:
        reward = BlindboxReward(
            reward_code=payload["reward_code"],
            name=payload["name"],
            rarity=BlindboxRarity(payload["rarity"]),
            probability=payload["probability"],
            cost_points=payload["cost_points"],
            cost_points_premium=round(payload["cost_points"] * TIER_MULTIPLIER["premium"]),
            active=True,
        )
        db.add(reward)
    else:
        reward.name = payload["name"]
        reward.rarity = BlindboxRarity(payload["rarity"])
        reward.probability = payload["probability"]
        reward.cost_points = payload["cost_points"]
        reward.cost_points_premium = round(payload["cost_points"] * TIER_MULTIPLIER["premium"])
        reward.version += 1
    db.commit()
    return reward, before, to_reward_dict(reward)


def to_reward_dict(reward: BlindboxReward) -> dict:
    return {
        "reward_code": reward.reward_code,
        "name": reward.name,
        "rarity": reward.rarity.value,
        "probability": reward.probability,
        "cost_points": reward.cost_points,
    }
