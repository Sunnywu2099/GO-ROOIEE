"""Routes: /api/v1/admin/notifications* (W6 §3)."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ApiError, ok
from app.db import get_db
from app.models.notification import NotificationChannel
from app.models.user import User
from app.modules.admin.router import require_admin
from app.modules.notification import service
from app.schemas.notification import NotificationDispatchRequest

router = APIRouter(tags=["notifications"])


@router.get("/admin/notifications")
def admin_notifications(
    page: Pagination = Depends(pagination),
    status: str | None = Query(None),
    channel: str | None = Query(None),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_notifications(db, page, status=status, channel=channel)
    return ok(
        {
            "items": [service.to_item(row) for row in rows],
            "pageMeta": service.page_meta(page, total),
        }
    )


@router.post("/admin/notifications/dispatch")
def admin_dispatch_notification(
    payload: NotificationDispatchRequest,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if payload.channel not in {item.value for item in NotificationChannel}:
        raise ApiError(70003, 400, "unsupported notification channel")
    row = service.enqueue_notification(
        db, payload.channel, payload.template, payload.recipient, payload.payload
    )
    return ok(service.to_item(row), "enqueued")
