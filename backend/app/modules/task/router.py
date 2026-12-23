"""Routes: /api/v1/tasks* (01 §2.2)."""

from datetime import datetime
from math import ceil

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ApiError, ok
from app.core.security import CurrentUser, get_optional_current_user
from app.db import get_db
from app.models.task import TaskStatus
from app.models.user import User
from app.modules.participation import service as participation_service
from app.modules.task import service
from app.schemas.task import TaskCreate, TaskDetailResponse, TaskResponse

router = APIRouter(tags=["task"])


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskCreate, current_user: CurrentUser, db: Session = Depends(get_db)) -> dict:
    task = service.create_task(db, current_user, payload)
    return ok(TaskResponse.model_validate(task).model_dump(mode="json"), "created")


@router.get("/tasks")
def list_tasks(
    page: Pagination = Depends(pagination),
    status_filter: TaskStatus | None = Query(None, alias="status"),
    near: str | None = None,
    min_points: int | None = None,
    max_points: int | None = None,
    deadline_before: datetime | None = None,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        items, total = service.list_tasks(
            db,
            page,
            status=status_filter,
            near=near,
            min_points=min_points,
            max_points=max_points,
            deadline_before=deadline_before,
            current_user=current_user,
        )
    except ValueError as exc:
        raise ApiError(10001, 422, str(exc)) from exc

    data = {
        "items": [TaskResponse.model_validate(t).model_dump(mode="json") for t in items],
        "pageMeta": {
            "page": page.page,
            "pageSize": page.pageSize,
            "total": total,
            "totalPages": ceil(total / page.pageSize) if total else 0,
        },
    }
    return ok(data)


@router.get("/tasks/{task_id}")
def get_task(
    task_id: int,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict:
    task = service.get_task(db, task_id, current_user)
    return ok(TaskDetailResponse.model_validate(task).model_dump(mode="json"))


@router.get("/tasks/{task_id}/participation")
def get_my_participation(
    task_id: int, current_user: CurrentUser, db: Session = Depends(get_db)
) -> dict:
    """Phase 1: the caller's OWN participation, independent of Task.status."""
    return ok(participation_service.state_for(db, task_id, current_user.id))


@router.post("/tasks/{task_id}/accept", status_code=status.HTTP_201_CREATED)
def accept_task(
    task_id: int, current_user: CurrentUser, db: Session = Depends(get_db)
) -> dict:
    data = service.accept_task(db, current_user, task_id)
    return ok(data, "accepted")
