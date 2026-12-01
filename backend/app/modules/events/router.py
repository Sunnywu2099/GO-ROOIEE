"""Routes: /api/v1/events (public) and /api/v1/admin/events/summary."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.errors import ok
from app.db import get_db
from app.models.user import User
from app.modules.admin.router import require_admin
from app.modules.events import service
from app.schemas.events import EventReportRequest

router = APIRouter(tags=["events"])


@router.post("/events", status_code=status.HTTP_202_ACCEPTED)
def report_event(
    payload: EventReportRequest,
    db: Session = Depends(get_db),
) -> dict:
    service.report_event(db, payload)
    return ok(None, "accepted")


@router.get("/admin/events/summary")
def admin_events_summary(
    event_name: str | None = Query(None),
    date_from: datetime | None = Query(None, alias="from"),
    date_to: datetime | None = Query(None, alias="to"),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(
        service.summary(
            db,
            event_name=event_name,
            date_from=date_from,
            date_to=date_to,
        )
    )
