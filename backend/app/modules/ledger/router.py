"""Routes: /api/v1/ledger* (01 §2.5)."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ApiError, ok
from app.core.security import CurrentUser
from app.db import get_db
from app.models.user import User, UserRole
from app.modules.ledger import service
from app.schemas.ledger import LedgerPostRequest, ReverseRequest

router = APIRouter(tags=["ledger"])


def require_internal(user: CurrentUser) -> User:
    """Internal accounting is not a C-end capability (01 §2.5)."""
    if user.role not in (UserRole.reviewer, UserRole.admin):
        raise ApiError(20002, 403, "internal accounting role required")
    return user


@router.get("/ledger/balance")
def get_balance(current_user: CurrentUser, db: Session = Depends(get_db)) -> dict:
    return ok(service.get_balance(db, current_user.id))


@router.get("/ledger/entries")
def list_entries(
    current_user: CurrentUser,
    page: Pagination = Depends(pagination),
    entry_type: str | None = Query(None),
    db: Session = Depends(get_db),
) -> dict:
    rows, total, reversed_ids = service.list_entries(
        db, current_user.id, page, entry_type=entry_type
    )
    return ok(
        {
            "items": [service.to_item(row, reversed_ids) for row in rows],
            "pageMeta": service.page_meta(page, total),
        }
    )


@router.post("/ledger/entries", status_code=201)
def post_entry(
    payload: LedgerPostRequest,
    request: Request,
    actor: User = Depends(require_internal),
    db: Session = Depends(get_db),
) -> dict:
    """Internal accounting endpoint; writes are guarded by unique keys."""
    idem = request.headers.get("Idempotency-Key", "")
    entry = service.post_entry(
        db,
        user_id=payload.user_id,
        entry_type=payload.entry_type,
        amount=payload.amount,
        reference_type=payload.reference_type,
        reference_id=payload.reference_id,
        idempotency_key=f"api-{idem}" if idem else f"api-{payload.reference_type}-{payload.reference_id}-{payload.entry_type}",
        memo=payload.memo,
    )
    return ok(service.to_item(entry, set()), "posted")


@router.post("/ledger/{entry_id}/reverse", status_code=201)
def reverse_entry(
    entry_id: int,
    payload: ReverseRequest,
    actor: User = Depends(require_internal),
    db: Session = Depends(get_db),
) -> dict:
    entry = service.reverse(db, entry_id, payload.reason)
    return ok(service.to_item(entry, set()), "reversed")


@router.get("/ledger/reconcile")
def reconcile(
    current_user: CurrentUser,
    as_of: datetime | None = Query(None),
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.reconcile(db, as_of=as_of))
