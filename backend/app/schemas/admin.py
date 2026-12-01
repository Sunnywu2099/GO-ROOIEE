"""Admin schemas (01 §2.7)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

TASK_STATUSES = Literal[
    "draft", "pending_review", "open", "in_progress", "completed", "rejected", "cancelled"
]


class TaskPatchRequest(BaseModel):
    status: TASK_STATUSES | None = None
    featured: bool | None = None


class UserPatchRequest(BaseModel):
    status: Literal["active", "suspended"] | None = None
    role: Literal["user", "reviewer", "admin"] | None = None


class LedgerAdjustRequest(BaseModel):
    user_id: int
    amount: int
    reason: str = Field(min_length=5)


class ExportRequest(BaseModel):
    resource: Literal["tasks", "users", "ledger", "verifications"]
    filters: dict[str, Any] = Field(default_factory=dict)


class ExportJob(BaseModel):
    job_id: str
    status: str
    resource: str
    download_url: str | None = None
    created_at: datetime | None = None


class AuditLogItem(BaseModel):
    id: int
    actor_id: int | None
    actor_type: str
    action: str
    resource_type: str | None = None
    resource_id: str | None = None
    before_state: dict[str, Any] | None = None
    after_state: dict[str, Any] | None = None
    request_id: str | None = None
    created_at: datetime
