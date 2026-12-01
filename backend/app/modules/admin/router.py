"""Routes: /api/v1/admin* (01 §2.7). All endpoints require the admin role."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ApiError, ok
from app.core.security import CurrentUser
from app.db import get_db
from app.models.user import User, UserRole
from app.modules.admin import service
from app.schemas.admin import (
    ExportRequest,
    LedgerAdjustRequest,
    TaskPatchRequest,
    UserPatchRequest,
)
from app.schemas.blindbox import RewardConfigRequest

router = APIRouter(tags=["admin"])


def require_admin(user: CurrentUser) -> User:
    """Vertical access control: admin only (01 §5.3)."""
    if user.role != UserRole.admin:
        raise ApiError(20002, 403, "admin role required")
    return user


@router.get("/admin/tasks")
def admin_tasks(
    page: Pagination = Depends(pagination),
    status: str | None = Query(None),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_tasks(db, page, status)
    return ok(
        {
            "items": [service.task_state(row) for row in rows],
            "pageMeta": service.audit_page_meta(page, total),
        }
    )


@router.patch("/admin/tasks/{task_id}")
def admin_patch_task(
    task_id: int,
    payload: TaskPatchRequest,
    request: Request,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.patch_task(db, task_id, payload.model_dump(exclude_none=True), actor, request))


@router.get("/admin/users")
def admin_users(
    page: Pagination = Depends(pagination),
    status: str | None = Query(None),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_users(db, page, status)
    return ok(
        {
            "items": [service.user_state(row) for row in rows],
            "pageMeta": service.audit_page_meta(page, total),
        }
    )


@router.patch("/admin/users/{user_id}")
def admin_patch_user(
    user_id: int,
    payload: UserPatchRequest,
    request: Request,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.patch_user(db, user_id, payload.model_dump(exclude_none=True), actor, request))


@router.post("/admin/ledger/adjust", status_code=201)
def admin_adjust_ledger(
    payload: LedgerAdjustRequest,
    request: Request,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    idem = request.headers.get("Idempotency-Key", "")
    return ok(
        service.adjust_ledger(
            db, payload.user_id, payload.amount, payload.reason, idem, actor, request
        ),
        "adjusted",
    )


@router.post("/admin/blindbox/rewards", status_code=201)
def admin_set_reward(
    payload: RewardConfigRequest,
    request: Request,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.configure_reward(db, payload.model_dump(), actor, request), "configured")


@router.post("/admin/exports", status_code=202)
def admin_create_export(
    payload: ExportRequest,
    request: Request,
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return ok(
        service.create_export(db, payload.resource, payload.filters, actor, request),
        "accepted",
    )


@router.get("/admin/exports/{job_id}/download")
def admin_download_export(
    job_id: str,
    actor: User = Depends(require_admin),
) -> Response:
    content = service.export_content(job_id)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{job_id}.csv"'},
    )


@router.get("/admin/exports/{job_id}")
def admin_get_export(
    job_id: str,
    actor: User = Depends(require_admin),
) -> dict:
    return ok(service.get_export(job_id))


@router.get("/admin/audit-logs")
def admin_audit_logs(
    page: Pagination = Depends(pagination),
    action: str | None = Query(None),
    actor_id: int | None = Query(None),
    date_from: datetime | None = Query(None, alias="from"),
    date_to: datetime | None = Query(None, alias="to"),
    actor: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_audit_logs(
        db, page, action=action, actor_id=actor_id, date_from=date_from, date_to=date_to
    )
    return ok(
        {
            "items": [service.audit_state(row) for row in rows],
            "pageMeta": service.audit_page_meta(page, total),
        }
    )
