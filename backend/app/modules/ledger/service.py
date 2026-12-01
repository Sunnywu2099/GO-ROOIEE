"""Append-only points ledger service — F-07 (01 §2.5).

Triple guard against double spend:
  1. uq_ledger_idem  — one idempotency key, one entry.
  2. uq_ledger_ref   — one (reference_type, reference_id, entry_type), one entry.
  3. version optimistic lock on users when materializing the balance.

Reversals INSERT a negative row; the original row is never UPDATEd/DELETEd.
"""

from __future__ import annotations

from datetime import datetime, timezone
from math import ceil

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.models.ledger import LedgerEntry, LedgerEntryStatus, LedgerEntryType
from app.models.user import User

# freeze moves available -> frozen; unfreeze moves frozen -> available.
# amount is stored negative for freeze / positive for unfreeze, mirroring its
# effect on the available balance.
FROZEN_TYPES = (LedgerEntryType.freeze.value, LedgerEntryType.unfreeze.value)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _by_idempotency(db: Session, key: str) -> LedgerEntry | None:
    return db.scalar(select(LedgerEntry).where(LedgerEntry.idempotency_key == key))


def _by_reference(
    db: Session, reference_type: str, reference_id: int, entry_type: str
) -> LedgerEntry | None:
    return db.scalar(
        select(LedgerEntry).where(
            LedgerEntry.reference_type == reference_type,
            LedgerEntry.reference_id == reference_id,
            LedgerEntry.entry_type == LedgerEntryType(entry_type),
        )
    )


def balance_delta(entry_type: str, amount: int) -> tuple[int, int]:
    """Return (available_delta, frozen_delta) for an entry type and amount."""
    if entry_type == LedgerEntryType.freeze.value:
        size = abs(amount)
        return -size, size
    if entry_type == LedgerEntryType.unfreeze.value:
        size = abs(amount)
        return size, -size
    return amount, 0


def post_entry(
    db: Session,
    user_id: int,
    entry_type: str,
    amount: int,
    reference_type: str,
    reference_id: int,
    idempotency_key: str,
    memo: str | None = None,
    *,
    commit: bool = True,
    balance_delta_override: tuple[int, int] | None = None,
) -> LedgerEntry:
    """Insert one ledger entry and update the user's materialized balance.

    A duplicate key or business reference returns the existing row untouched.
    With ``commit=False`` the caller owns the transaction (used by review() so
    the status change and the reward posting commit atomically).
    """
    kind = LedgerEntryType(entry_type)  # validate the explicit enum

    existing = _by_idempotency(db, idempotency_key)
    if existing is not None:
        return existing
    existing = _by_reference(db, reference_type, reference_id, kind.value)
    if existing is not None:
        return existing

    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise ApiError(20001, 401, "account unavailable")

    if balance_delta_override is not None:
        available_delta, frozen_delta = balance_delta_override
    else:
        available_delta, frozen_delta = balance_delta(kind.value, amount)

    new_available = user.available_points + available_delta
    new_frozen = user.frozen_points + frozen_delta
    if new_available < 0:
        raise ApiError(60001, 422, "insufficient points")
    if new_frozen < 0:
        raise ApiError(60001, 422, "insufficient frozen points")

    result = db.execute(
        update(User)
        .where(User.id == user_id, User.version == user.version)
        .values(
            available_points=new_available,
            frozen_points=new_frozen,
            total_points=new_available + new_frozen,
            version=User.version + 1,
        )
    )
    if result.rowcount != 1:
        raise ApiError(60003, 409, "balance version conflict; retry with a new key")

    entry = LedgerEntry(
        user_id=user_id,
        entry_type=kind,
        amount=amount,
        balance_after=new_available,
        status=LedgerEntryStatus.available,
        reference_type=reference_type,
        reference_id=reference_id,
        idempotency_key=idempotency_key,
        memo=memo,
    )
    db.add(entry)
    try:
        if commit:
            db.commit()
        else:
            # Assign an id and let the DB unique constraints fire early while
            # the caller still owns the outer transaction.
            db.flush()
    except IntegrityError:
        db.rollback()
        existing = _by_idempotency(db, idempotency_key) or _by_reference(
            db, reference_type, reference_id, kind.value
        )
        if existing is not None:
            return existing
        raise ApiError(60003, 409, "duplicate ledger entry")
    return entry


def reversed_entry_ids(db: Session, *, as_of: datetime | None = None) -> set[int]:
    """IDs of original rows that already have a reversal entry (logical mark)."""
    stmt = select(LedgerEntry.reference_id).where(
        LedgerEntry.entry_type == LedgerEntryType.reverse,
        LedgerEntry.reference_type == "ledger",
    )
    if as_of is not None:
        stmt = stmt.where(LedgerEntry.created_at <= as_of)
    return set(db.scalars(stmt))


def reverse(
    db: Session,
    entry_id: int,
    reason: str,
    *,
    commit: bool = True,
) -> LedgerEntry:
    """冲正：INSERT 一条负数流水，原流水保持不可变（逻辑标记 reversed）。"""
    entry = db.get(LedgerEntry, entry_id)
    if entry is None:
        raise ApiError(40001, 404, "ledger entry not found")
    existing = db.scalar(
        select(LedgerEntry).where(
            LedgerEntry.entry_type == LedgerEntryType.reverse,
            LedgerEntry.reference_type == "ledger",
            LedgerEntry.reference_id == entry_id,
        )
    )
    if existing is not None:
        return existing  # idempotent reverse
    if entry.entry_type == LedgerEntryType.reverse:
        raise ApiError(60003, 409, "a reversal cannot itself be reversed")

    available_delta, frozen_delta = balance_delta(entry.entry_type.value, entry.amount)
    return post_entry(
        db,
        user_id=entry.user_id,
        entry_type=LedgerEntryType.reverse.value,
        amount=-entry.amount,
        reference_type="ledger",
        reference_id=entry_id,
        idempotency_key=f"reverse-{entry_id}",
        memo=f"{reason}: reversal of ledger entry #{entry_id}",
        commit=commit,
        balance_delta_override=(-available_delta, -frozen_delta),
    )


def get_balance(db: Session, user_id: int) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise ApiError(20001, 401, "account unavailable")
    return {
        "available_points": user.available_points,
        "frozen_points": user.frozen_points,
        "total_points": user.total_points,
    }


def list_entries(
    db: Session,
    user_id: int,
    page: Pagination,
    *,
    entry_type: str | None = None,
) -> tuple[list[LedgerEntry], int, set[int]]:
    stmt = select(LedgerEntry).where(LedgerEntry.user_id == user_id)
    if entry_type:
        stmt = stmt.where(LedgerEntry.entry_type == LedgerEntryType(entry_type))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(LedgerEntry.id.desc()).limit(page.pageSize).offset(page.offset)
        )
    )
    return rows, total, reversed_entry_ids(db)


def to_item(entry: LedgerEntry, reversed_ids: set[int]) -> dict:
    """Serialize an entry. A reversed original is shown as `reversed` without
    mutating the append-only row."""
    status = (
        LedgerEntryStatus.reversed.value
        if entry.id in reversed_ids
        else entry.status.value
    )
    return {
        "id": entry.id,
        "entry_type": entry.entry_type.value,
        "amount": entry.amount,
        "balance_after": entry.balance_after,
        "status": status,
        "reference": f"{entry.reference_type}:{entry.reference_id}",
        "memo": entry.memo,
        "created_at": entry.created_at,
    }


def page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }


def reconcile(db: Session, *, as_of: datetime | None = None) -> dict:
    """有效流水聚合 vs 物化余额聚合；差异必须为 0（60004 otherwise）。"""
    stmt = select(LedgerEntry)
    if as_of is not None:
        stmt = stmt.where(LedgerEntry.created_at <= as_of)
    entries = list(db.scalars(stmt))
    # A reversal is an extra negative row, so ALL rows together represent the
    # current balance. The logical `reversed` marker is display-only, not a
    # filter on the arithmetic.
    effective = {e.id: e for e in entries}

    available_ledger_sum = sum(e.amount for e in effective.values())

    # freeze/unfreeze (and a reversal of one) do not change the total balance.
    total_ledger_sum = 0
    for entry in effective.values():
        kind = entry.entry_type.value
        if kind in FROZEN_TYPES:
            continue
        if kind == LedgerEntryType.reverse.value:
            original = effective.get(entry.reference_id)
            if original is not None and original.entry_type.value in FROZEN_TYPES:
                continue
        total_ledger_sum += entry.amount

    user_stmt = select(
        func.coalesce(func.sum(User.available_points), 0),
        func.coalesce(func.sum(User.total_points), 0),
    )
    available_balance_sum, total_balance_sum = db.execute(user_stmt).one()

    difference = int(total_ledger_sum) - int(total_balance_sum)
    available_difference = int(available_ledger_sum) - int(available_balance_sum)
    if difference != 0 or available_difference != 0:
        raise ApiError(
            60004,
            422,
            "ledger reconciliation difference is not zero",
            details=[{"total": difference, "available": available_difference}],
        )
    return {
        "ledger_sum": int(total_ledger_sum),
        "materialized_balance_sum": int(total_balance_sum),
        "difference": 0,
        "available_ledger_sum": int(available_ledger_sum),
        "available_balance_sum": int(available_balance_sum),
        "checked_at": _utcnow(),
    }
