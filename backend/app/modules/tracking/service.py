"""utm attribution service (W6 §1).

Compliance hard precondition: a report with consent_given=false is never
persisted. Repeats on the same session_id are idempotent (one row, created_at
preserved) and may refresh the utm fields.
"""

from __future__ import annotations

from math import ceil
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.models.utm import UtmSession
from app.schemas.tracking import UtmReportRequest

UTM_FIELDS = ("utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content")


def _normalize_session_id(value: str) -> str:
    """Tolerant canonicalization for lookups (never raises)."""
    try:
        return str(UUID(str(value)))
    except (ValueError, AttributeError, TypeError):
        return str(value)


def validate_session_id(session_id: str) -> str:
    """Canonicalize a ql_sid; reject malformed direct service calls."""
    try:
        return str(UUID(str(session_id)))
    except (ValueError, AttributeError, TypeError) as exc:
        raise ApiError(70001, 400, "invalid utm session id") from exc


def report_utm(
    db: Session,
    payload: UtmReportRequest,
    *,
    client_ip: str | None = None,
    user_agent: str | None = None,
) -> UtmSession | None:
    """Persist one consented attribution report; None when consent is absent."""
    if not payload.consent_given:
        return None

    session_id = validate_session_id(str(payload.session_id))
    row = db.scalar(select(UtmSession).where(UtmSession.session_id == session_id))
    if row is None:
        row = UtmSession(session_id=session_id, consent_given=True)
        db.add(row)

    # Only explicitly supplied fields are refreshed; created_at stays intact.
    for field in UTM_FIELDS:
        value = getattr(payload, field)
        if value is not None:
            setattr(row, field, value)
    row.landing_path = payload.landing_path
    row.consent_given = True
    if client_ip is not None:
        row.ip = client_ip
    if user_agent is not None:
        row.user_agent = user_agent
    if payload.user_id is not None:
        row.user_id = payload.user_id
    db.commit()
    return row


def link_session_to_user(
    db: Session, session_id: str | None, user_id: int
) -> UtmSession | None:
    """Backfill utm_sessions.user_id after signup; silent when no row exists."""
    if not session_id:
        return None
    normalized = _normalize_session_id(session_id)
    row = db.scalar(select(UtmSession).where(UtmSession.session_id == normalized))
    if row is None and normalized != session_id:
        row = db.scalar(select(UtmSession).where(UtmSession.session_id == session_id))
    if row is None:
        return None
    row.user_id = user_id
    db.commit()
    return row


def list_sessions(
    db: Session, page: Pagination, *, utm_campaign: str | None = None
) -> tuple[list[UtmSession], int]:
    stmt = select(UtmSession)
    if utm_campaign:
        stmt = stmt.where(UtmSession.utm_campaign == utm_campaign)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(UtmSession.id.desc()).limit(page.pageSize).offset(page.offset)
        )
    )
    return rows, total


def to_item(row: UtmSession) -> dict:
    """Serialize to the frozen admin list shape (W6 §1)."""
    return {
        "id": row.id,
        "session_id": row.session_id,
        "utm_source": row.utm_source,
        "utm_medium": row.utm_medium,
        "utm_campaign": row.utm_campaign,
        "landing_path": row.landing_path,
        "consent_given": row.consent_given,
        "user_id": row.user_id,
        "created_at": row.created_at,
    }


def page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }
