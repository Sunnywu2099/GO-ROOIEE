"""Task business logic: publish, square filters, visibility, accept (01 §2.2/§3.3)."""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.models.task import TASK_TRANSITIONS, Task, TaskStatus
from app.models.user import User, UserRole
from app.modules.participation import service as participation_service
from app.schemas.task import TaskCreate
from app.utils.geo import parse_near, within_distance


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def assert_transition(current: TaskStatus, target: TaskStatus) -> None:
    """Application state-machine guard; DB constraints are the second line."""
    if target not in TASK_TRANSITIONS.get(current, set()):
        raise ApiError(30003, 422, f"illegal transition {current.value} -> {target.value}")


def create_task(db: Session, user: User, payload: TaskCreate) -> Task:
    deadline = _aware(payload.deadline_at)
    if deadline <= datetime.now(timezone.utc):
        raise ApiError(10001, 422, "deadline_at must be in the future")

    task = Task(
        creator_id=user.id,
        title=payload.title,
        description=payload.description,
        location_name=payload.location_name,
        lat=payload.location.lat,
        lng=payload.location.lng,
        reward_points=payload.reward_points,
        status=TaskStatus.pending_review,  # published only after admin review
        deadline_at=deadline,
        max_acceptants=payload.max_acceptants,
        accept_count=0,
        version=1,
    )
    db.add(task)
    db.commit()
    return task


def get_task(db: Session, task_id: int, current_user: User | None) -> Task:
    task = db.get(Task, task_id)
    if task is None or task.deleted_at is not None:
        raise ApiError(30001, 404, "task not found")

    # 01 §5.3: unpublished/draft/rejected tasks are visible to creator + admin only.
    if task.status in {TaskStatus.draft, TaskStatus.pending_review, TaskStatus.rejected}:
        is_admin = current_user is not None and current_user.role == UserRole.admin
        if current_user is None or (current_user.id != task.creator_id and not is_admin):
            raise ApiError(30001, 404, "task not found")
    return task


def list_tasks(
    db: Session,
    page: Pagination,
    *,
    status: TaskStatus | None,
    near: str | None,
    min_points: int | None,
    max_points: int | None,
    deadline_before: datetime | None,
    current_user: User | None,
) -> tuple[list[Task], int]:
    stmt = select(Task).where(Task.deleted_at.is_(None))
    is_admin = current_user is not None and current_user.role == UserRole.admin

    # Public square is forced to status=open (01 §5.3).
    if status is not None:
        if status != TaskStatus.open and not is_admin:
            return [], 0
        stmt = stmt.where(Task.status == status)
    elif not is_admin:
        stmt = stmt.where(Task.status == TaskStatus.open)

    if min_points is not None:
        stmt = stmt.where(Task.reward_points >= min_points)
    if max_points is not None:
        stmt = stmt.where(Task.reward_points <= max_points)
    if deadline_before is not None:
        stmt = stmt.where(Task.deadline_at <= _aware(deadline_before))

    # TODO(production): push radius into PostGIS ST_DWithin + SQL COUNT query;
    # the in-memory haversine pass below is a skeleton-only placeholder.
    rows = list(db.scalars(stmt.order_by(Task.created_at.desc(), Task.id.desc()).limit(1000)))
    if near:
        center = parse_near(near)
        if center is None:
            raise ValueError("invalid near parameter")
        lat, lng, radius_m = center
        rows = [t for t in rows if within_distance(lat, lng, t.lat, t.lng, radius_m)]

    total = len(rows)
    return rows[page.offset : page.offset + page.pageSize], total


def accept_task(db: Session, user: User, task_id: int) -> dict:
    """Phase 1: accept = create THIS user's TaskParticipation.

    Deliberately does not mutate the public ``tasks`` row (status / accept_count
    / version). The old global CAS and ``open -> in_progress`` transition are
    retired; the (task_id, user_id) unique constraint now guarantees that one
    user cannot take two slots while other users remain free to join.
    """
    return participation_service.accept(db, user, task_id)
