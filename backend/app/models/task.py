"""tasks table + task status machine — maps 01 DDL §3.2 / §3.3.

NOTE on the Sprint1 assignment wording: `accepted/submitted/approved/rejected`
are *submission* states in 01 §3.3, not task states. The task enum below is the
7-state task_status from 01 §3.1/§3.3. Accepting a task moves it to `in_progress`.
This discrepancy is flagged to the orchestrator; upstream contract wins.
"""

from datetime import datetime
from enum import Enum

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntFK, BigIntPK, SoftDeleteMixin, TimestampMixin, VersionMixin


class TaskStatus(str, Enum):
    draft = "draft"
    pending_review = "pending_review"
    open = "open"
    in_progress = "in_progress"
    completed = "completed"
    rejected = "rejected"
    cancelled = "cancelled"


# Application-layer state machine guard; DB constraints are the second line.
TASK_TRANSITIONS: dict[TaskStatus, set[TaskStatus]] = {
    TaskStatus.draft: {TaskStatus.pending_review, TaskStatus.cancelled},
    TaskStatus.pending_review: {TaskStatus.open, TaskStatus.rejected, TaskStatus.cancelled},
    TaskStatus.open: {TaskStatus.in_progress, TaskStatus.cancelled},
    TaskStatus.in_progress: {TaskStatus.completed, TaskStatus.cancelled},
    TaskStatus.completed: set(),
    TaskStatus.rejected: set(),
    TaskStatus.cancelled: set(),
}


class Task(Base, TimestampMixin, SoftDeleteMixin, VersionMixin):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("accept_count >= 0 AND accept_count <= max_acceptants", name="ck_tasks_accept"),
    )

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    creator_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    location_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # WGS84 point. Production: geography(Point, 4326) + GIST index (PostGIS).
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    reward_points: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[TaskStatus] = mapped_column(
        SAEnum(TaskStatus, native_enum=False, length=32, values_callable=lambda e: [x.value for x in e]),
        nullable=False,
        default=TaskStatus.pending_review,
        index=True,
    )
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    accept_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_acceptants: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    @property
    def remaining_slots(self) -> int:
        return max(0, self.max_acceptants - self.accept_count)
