"""Routes: /api/v1/blindbox* (01 §2.6)."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ok
from app.core.security import CurrentUser
from app.db import get_db
from app.modules.blindbox import service
from app.modules.notification import service as notification_service
from app.schemas.blindbox import OpenBoxRequest

router = APIRouter(tags=["blindbox"])


@router.get("/blindbox/catalog")
def blindbox_catalog(db: Session = Depends(get_db)) -> dict:
    """Public: probabilities must be disclosed before spending points."""
    return ok(service.catalog(db))


@router.get("/blindbox/progress")
def blindbox_progress(
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.progress(db, current_user))


@router.post("/blindbox/open")
def blindbox_open(
    payload: OpenBoxRequest,
    request: Request,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    idem = request.headers.get("Idempotency-Key", "")
    data = service.open_box(db, current_user, payload.tier, idem)
    # W6: outbox notification is best-effort and must not block the draw.
    try:
        notification_service.enqueue_notification(
            db,
            channel="push",
            template="blindbox_opened",
            recipient=current_user.email,
            payload=data,
        )
    except Exception:  # noqa: BLE001 - outbox must not break the draw
        db.rollback()
    return ok(data, "opened")


@router.get("/blindbox/orders")
def blindbox_orders(
    current_user: CurrentUser,
    page: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_orders(db, current_user.id, page)
    return ok(
        {
            "items": [service.to_order_dict(row) for row in rows],
            "pageMeta": service.order_page_meta(page, total),
        }
    )
