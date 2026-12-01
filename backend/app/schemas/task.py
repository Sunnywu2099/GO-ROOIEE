"""Task schemas (01 §2.2 / §1.1 components)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field

from app.models.task import TaskStatus


class GeoPoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class TaskCreate(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10)
    location: GeoPoint
    location_name: str
    reward_points: int = Field(gt=0)
    deadline_at: datetime
    max_acceptants: int = Field(default=1, ge=1)


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    creator_id: int
    title: str
    description: str
    lat: float = Field(exclude=True)
    lng: float = Field(exclude=True)
    location_name: str | None = None
    reward_points: int
    status: TaskStatus
    deadline_at: datetime
    accept_count: int
    max_acceptants: int
    created_at: datetime

    @computed_field
    @property
    def location(self) -> GeoPoint:
        return GeoPoint(lat=self.lat, lng=self.lng)


class TaskDetailResponse(TaskResponse):
    remaining_slots: int


class AcceptData(BaseModel):
    task_id: int
    status: str
    deadline_at: datetime


class PageMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int


class TaskListData(BaseModel):
    items: list[TaskResponse]
    pageMeta: PageMeta
