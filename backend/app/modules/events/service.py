"""analytics events service (W6 §2).

Client ingestion is consent-gated and whitelisted. The north-star metric
`submission_approved` is emitted server-side on approval so the reported count
never depends on the client; emission is idempotent per submission via a
deterministic request_id marker plus a properties.submission_id lookup.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, current_request_id
from app.models.events import AnalyticsEvent
from app.schemas.events import EventReportRequest

EVENT_WHITELIST: frozenset[str] = frozenset(
    {
        "landing_view",
        "landing_click",
        "video_complete",
        "register_completed",
        "task_published",
        "task_viewed",
        "task_accepted",
        "submission_submitted",
        "submission_approved",
        "blindbox_opened",
    }
)

NORTH_STAR_EVENT = "submission_approved"
SERVER_EVENT_PREFIX = "server"


def emit_event(
    db: Session,
    event_name: str,
    *,
    session_id: str | None = None,
    user_id: int | None = None,
    properties: dict[str, Any] | None = None,
    request_id: str | None = None,
    commit: bool = True,
) -> AnalyticsEvent:
    """Insert one append-only event row; 70002 for a non-whitelisted name."""
    if not event_name or event_name not in EVENT_WHITELIST:
        raise ApiError(70002, 400, "invalid event name")
    event = AnalyticsEvent(
        event_name=event_name,
        session_id=session_id,
        user_id=user_id,
        properties=dict(properties or {}),
        request_id=request_id or current_request_id(),
    )
    db.add(event)
    if commit:
        db.commit()
    else:
        db.flush()
    return event


def report_event(db: Session, payload: EventReportRequest) -> AnalyticsEvent | None:
    """Consent-gated client ingestion; None (no row) when consent is absent."""
    if not payload.event_name or payload.event_name not in EVENT_WHITELIST:
        raise ApiError(70002, 400, "invalid event name")
    if not payload.consent_given:
        return None
    return emit_event(
        db,
        payload.event_name,
        session_id=payload.session_id,
        user_id=payload.user_id,
        properties=payload.properties,
    )


def emit_submission_approved(
    db: Session,
    submission_id: int,
    user_id: int,
    *,
    session_id: str | None = None,
) -> AnalyticsEvent | None:
    """Server-side north-star emission, exactly once per submission."""
    marker = f"{SERVER_EVENT_PREFIX}:{NORTH_STAR_EVENT}:{submission_id}"
    rows = list(
        db.scalars(
            select(AnalyticsEvent).where(
                AnalyticsEvent.event_name == NORTH_STAR_EVENT
            )
        )
    )
    for row in rows:
        props = row.properties if isinstance(row.properties, dict) else {}
        if row.request_id == marker or props.get("submission_id") == submission_id:
            return row
    return emit_event(
        db,
        NORTH_STAR_EVENT,
        session_id=session_id,
        user_id=user_id,
        properties={"submission_id": submission_id, "source": "server"},
        request_id=marker,
    )


def emit_register_completed(
    db: Session, user_id: int, session_id: str | None = None
) -> AnalyticsEvent:
    """Server-side attribution closure event on signup."""
    return emit_event(
        db,
        "register_completed",
        session_id=session_id,
        user_id=user_id,
        properties={"user_id": user_id, "source": "server"},
        request_id=f"{SERVER_EVENT_PREFIX}:register_completed:{user_id}",
    )


def _with_dates(stmt, date_from: datetime | None, date_to: datetime | None):
    if date_from is not None:
        stmt = stmt.where(AnalyticsEvent.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(AnalyticsEvent.created_at <= date_to)
    return stmt


def summary(
    db: Session,
    *,
    event_name: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> dict:
    """Grouped counts plus a stable north-star count (from/to only)."""
    grouped = select(
        AnalyticsEvent.event_name, func.count().label("count")
    ).group_by(AnalyticsEvent.event_name)
    grouped = _with_dates(grouped, date_from, date_to)
    if event_name:
        grouped = grouped.where(AnalyticsEvent.event_name == event_name)
    items = [
        {"event_name": name, "count": int(count)}
        for name, count in db.execute(grouped).all()
    ]
    items.sort(key=lambda item: item["event_name"])

    north_stmt = _with_dates(
        select(func.count())
        .select_from(AnalyticsEvent)
        .where(AnalyticsEvent.event_name == NORTH_STAR_EVENT),
        date_from,
        date_to,
    )
    north_count = int(db.scalar(north_stmt) or 0)
    return {
        "items": items,
        "north_star": {"event_name": NORTH_STAR_EVENT, "count": north_count},
    }
