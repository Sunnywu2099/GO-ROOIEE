"""TaskParticipation response schemas (Phase 1)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.task_participation import ParticipationStatus


class ParticipationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    user_id: int
    status: ParticipationStatus
    accepted_at: datetime | None
    completed_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ParticipationStateData(BaseModel):
    """GET /tasks/{id}/participation — always scoped to the current user."""

    task_id: int
    participating: bool
    participation: ParticipationResponse | None = None
