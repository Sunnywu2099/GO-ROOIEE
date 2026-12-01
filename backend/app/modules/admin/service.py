"""F-12 admin operations — every mutation writes an append-only audit row."""

from __future__ import annotations

import csv
import io
import uuid
from math import ceil
from typing import Any

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError, current_request_id
from app.models.audit import AuditLog
from app.models.ledger import LedgerEntry, LedgerEntryType
from app.models.task import Task, TaskStatus
from app.models.user import User, UserRole, UserStatus
from app.models.verification import Verification
from app.modules.blindbox.service import seed_rewards, upsert_reward
from app.modules.ledger.service import post_entry

# V1.0 export jobs live in process memory; production swaps this for S3/Redis
# plus a background worker while keeping the same 202 + job_id interface.
_JOBS: dict[str, dict[str, Any]] = {}


def _utcnow():
    from datetime import datetime, timezone

    return datetime.now(timezone.utc)


def task_state(task: Task) -> dict[str, Any]:
    return {
        "id": task.id,
        "title": task.title,
        "status": task.status.value,
        "featured": task.featured,
        "reward_points": task.reward_points,
        "creator_id": task.creator_id,
    }


def user_state(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "status": user.status.value,
        "role": user.role.value,
        "available_points": user.available_points,
        "frozen_points": user.frozen_points,
    }


def write_audit(
    db: Session,
    actor: User,
    action: str,
    resource_type: str,
    resource_id: str | None,
    before: dict | None,
    after: dict | None,
    request: Request | None = None,
) -> AuditLog:
    """Append-only audit row; the caller owns the commit."""
    log = AuditLog(
        actor_id=actor.id,
        actor_type="admin",
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        ip=request.client.host if request is not None and request.client else None,
        user_agent=request.headers.get("user-agent") if request is not None else None,
        before_state=before,
        after_state=after,
        request_id=current_request_id(),
        created_at=_utcnow(),
    )
    db.add(log)
    return log


def list_tasks(
    db: Session, page: Pagination, status: str | None = None
) -> tuple[list[Task], int]:
    stmt = select(Task)
    if status:
        stmt = stmt.where(Task.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(stmt.order_by(Task.id.desc()).limit(page.pageSize).offset(page.offset))
    )
    return rows, total


def patch_task(
    db: Session, task_id: int, payload: dict, actor: User, request: Request
) -> dict:
    task = db.get(Task, task_id)
    if task is None:
        raise ApiError(30001, 404, "task not found")
    before = task_state(task)
    if payload.get("status") is not None:
        task.status = TaskStatus(payload["status"])
    if payload.get("featured") is not None:
        task.featured = payload["featured"]
    task.version += 1
    db.flush()
    after = task_state(task)
    write_audit(db, actor, "task.update", "task", task_id, before, after, request)
    db.commit()
    return after


def list_users(
    db: Session, page: Pagination, status: str | None = None
) -> tuple[list[User], int]:
    stmt = select(User)
    if status:
        stmt = stmt.where(User.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(stmt.order_by(User.id.desc()).limit(page.pageSize).offset(page.offset))
    )
    return rows, total


def patch_user(
    db: Session, user_id: int, payload: dict, actor: User, request: Request
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise ApiError(10001, 404, "user not found")
    before = user_state(user)
    if payload.get("status") is not None:
        user.status = UserStatus(payload["status"])
    if payload.get("role") is not None:
        user.role = UserRole(payload["role"])
    user.version += 1
    db.flush()
    after = user_state(user)
    write_audit(db, actor, "user.update", "user", user_id, before, after, request)
    db.commit()
    return after


def adjust_ledger(
    db: Session,
    target_user_id: int,
    amount: int,
    reason: str,
    idem_key: str,
    actor: User,
    request: Request,
) -> dict:
    """人工调整积分：admin_adjust 流水 + 审计，同一事务。"""
    user = db.get(User, target_user_id)
    if user is None:
        raise ApiError(10001, 404, "user not found")
    before = {"available_points": user.available_points, "total_points": user.total_points}
    # One adjustment per request key, but repeated adjustments to the same user
    # stay distinct (uq_ledger_ref needs a per-request reference_id).
    try:
        reference_id = uuid.UUID(idem_key).int % (10**18)
    except (ValueError, AttributeError):
        reference_id = uuid.uuid4().int % (10**18)
    entry = post_entry(
        db,
        user_id=target_user_id,
        entry_type=LedgerEntryType.admin_adjust.value,
        amount=amount,
        reference_type="admin",
        reference_id=reference_id,
        idempotency_key=f"admin-adjust-{idem_key}",
        memo=reason,
        commit=False,
    )
    after = {
        "amount": amount,
        "available_points": user.available_points,
        "total_points": user.total_points,
        "ledger_entry_id": entry.id,
    }
    write_audit(
        db, actor, "ledger.adjust", "user", target_user_id, before, after, request
    )
    db.commit()
    return {"user_id": target_user_id, "amount": amount, "ledger_entry_id": entry.id, **after}


def configure_reward(db: Session, payload: dict, actor: User, request: Request) -> dict:
    seed_rewards(db)  # make the default pool auditable before the first edit
    reward, before, after = upsert_reward(db, payload)
    write_audit(
        db, actor, "blindbox.reward.update", "blindbox_reward", reward.reward_code,
        before, after, request,
    )
    db.commit()
    return after


def _export_rows(db: Session, resource: str) -> tuple[list[str], list[list[Any]]]:
    if resource == "tasks":
        rows = db.scalars(select(Task).order_by(Task.id)).all()
        return (
            ["id", "title", "status", "reward_points", "creator_id"],
            [[r.id, r.title, r.status.value, r.reward_points, r.creator_id] for r in rows],
        )
    if resource == "users":
        rows = db.scalars(select(User).order_by(User.id)).all()
        return (
            ["id", "email", "status", "role", "available_points"],
            [[r.id, r.email, r.status.value, r.role.value, r.available_points] for r in rows],
        )
    if resource == "ledger":
        rows = db.scalars(select(LedgerEntry).order_by(LedgerEntry.id)).all()
        return (
            ["id", "user_id", "entry_type", "amount", "balance_after", "reference"],
            [
                [r.id, r.user_id, r.entry_type.value, r.amount, r.balance_after,
                 f"{r.reference_type}:{r.reference_id}"]
                for r in rows
            ],
        )
    rows = db.scalars(select(Verification).order_by(Verification.id)).all()
    return (
        ["id", "submission_id", "total_score", "decision", "review_decision"],
        [
            [r.id, r.submission_id, r.total_score, r.decision.value,
             r.review_decision.value if r.review_decision else None]
            for r in rows
        ],
    )


def create_export(
    db: Session, resource: str, filters: dict, actor: User, request: Request
) -> dict:
    """Synchronous V1.0 simplification behind the async 202/job_id contract."""
    header, rows = _export_rows(db, resource)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(header)
    writer.writerows(rows)
    job_id = f"exp_{uuid.uuid4().hex[:12]}"
    job: dict[str, Any] = {
        "job_id": job_id,
        "status": "ready",
        "resource": resource,
        "filters": filters,
        "download_url": f"/api/v1/admin/exports/{job_id}/download",
        "created_at": _utcnow(),
        "content": buffer.getvalue(),
    }
    _JOBS[job_id] = job
    write_audit(db, actor, "export.create", "export", job_id, None,
                {"resource": resource, "status": "ready"}, request)
    db.commit()
    return public_job(job)


def public_job(job: dict) -> dict:
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "resource": job["resource"],
        "download_url": job["download_url"],
        "created_at": job["created_at"],
    }


def get_export(job_id: str) -> dict:
    job = _JOBS.get(job_id)
    if job is None:
        raise ApiError(10001, 404, "export job not found")
    return public_job(job)


def export_content(job_id: str) -> str:
    job = _JOBS.get(job_id)
    if job is None:
        raise ApiError(10001, 404, "export job not found")
    return job["content"]


def list_audit_logs(
    db: Session,
    page: Pagination,
    *,
    action: str | None = None,
    actor_id: int | None = None,
    date_from=None,
    date_to=None,
) -> tuple[list[AuditLog], int]:
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if actor_id is not None:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    if date_from is not None:
        stmt = stmt.where(AuditLog.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(AuditLog.created_at <= date_to)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(stmt.order_by(AuditLog.id.desc()).limit(page.pageSize).offset(page.offset))
    )
    return rows, total


def audit_page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }


def audit_state(log: AuditLog) -> dict:
    return {
        "id": log.id,
        "actor_id": log.actor_id,
        "actor_type": log.actor_type,
        "action": log.action,
        "resource_type": log.resource_type,
        "resource_id": log.resource_id,
        "before_state": log.before_state,
        "after_state": log.after_state,
        "request_id": log.request_id,
        "created_at": log.created_at,
    }
