"""task_participations — per-user participation state (Phase 1 refactor).

Two different lifecycles must never be conflated:

* ``Task.status`` manages the PUBLIC experience (draft/pending_review/open/...).
* ``TaskParticipation.status`` manages ONE user's private participation
  (accepted/in_progress/submitted/completed/rejected/cancelled).

Accepting an experience writes ONLY this table; the ``tasks`` row is read-only
during participation so user A can never block user B. The ``(task_id, user_id)``
unique constraint is the concurrency guard against duplicate accept requests.
"""

from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, ForeignKey, Index, UniqueConstraint
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntFK, BigIntPK, TimestampMixin, VersionMixin


class ParticipationStatus(str, Enum):
    accepted = "accepted"
    in_progress = "in_progress"
    submitted = "submitted"
    completed = "completed"
    rejected = "rejected"
    cancelled = "cancelled"


# Application-layer guard, mirroring TASK_TRANSITIONS / SUBMISSION_TRANSITIONS.
PARTICIPATION_TRANSITIONS: dict[ParticipationStatus, set[ParticipationStatus]] = {
    ParticipationStatus.accepted: {
        ParticipationStatus.in_progress,
        ParticipationStatus.submitted,
        ParticipationStatus.cancelled,
    },
    ParticipationStatus.in_progress: {
        ParticipationStatus.submitted,
        ParticipationStatus.cancelled,
    },
    # resubmit_allowed / a new attempt reopens the participation for this user.
    ParticipationStatus.submitted: {
        ParticipationStatus.completed,
        ParticipationStatus.rejected,
        ParticipationStatus.in_progress,
    },
    ParticipationStatus.completed: set(),
    ParticipationStatus.rejected: set(),
    ParticipationStatus.cancelled: set(),
}

# Which participation states allow a submission to be created.
SUBMITTABLE_STATUSES = {
    ParticipationStatus.accepted,
    ParticipationStatus.in_progress,
}


class TaskParticipation(Base, TimestampMixin, VersionMixin):
    __tablename__ = "task_participations"
    __table_args__ = (
        UniqueConstraint("task_id", "user_id", name="uq_task_participations_task_user"),
        Index("ix_task_participations_task_id", "task_id"),
        Index("ix_task_participations_user_id", "user_id"),
        Index("ix_task_participations_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    task_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("tasks.id", ondelete="RESTRICT"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[ParticipationStatus] = mapped_column(
        SAEnum(
            ParticipationStatus,
            native_enum=False,
            length=32,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        default=ParticipationStatus.accepted,
    )
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
