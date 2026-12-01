"""Routes: /api/v1/tracking/utm (public) and /api/v1/admin/utm-sessions."""

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ok
from app.db import get_db
from app.models.user import User
from app.modules.admin.router import require_admin
from app.modules.tracking import service
from app.schemas.tracking import UtmReportRequest

router = APIRouter(tags=["tracking"])

COOKIE_NAME = "ql_sid"


@router.post("/tracking/utm", status_code=status.HTTP_202_ACCEPTED)
def report_utm(
    payload: UtmReportRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict:
    """Public consent-gated attribution report; always 202, cookie always set."""
    client_ip = request.client.host if request.client else None
    service.report_utm(
        db,
        payload,
        client_ip=client_ip,
        user_agent=request.headers.get("user-agent"),
    )
    # Local has no HTTPS: Secure is intentionally omitted so the cookie sticks.
    response.set_cookie(
        COOKIE_NAME,
        str(payload.session_id),
        httponly=True,
        samesite="Lax",
        path="/",
    )
    return ok(None, "accepted")


@router.get("/admin/utm-sessions")
def admin_utm_sessions(
    page: Pagination = Depends(pagination),
    utm_campaign: str | None = Query(None),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_sessions(db, page, utm_campaign=utm_campaign)
    return ok(
        {
            "items": [service.to_item(row) for row in rows],
            "pageMeta": service.page_meta(page, total),
        }
    )
