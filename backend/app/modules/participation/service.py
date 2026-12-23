"""Per-user participation logic — the ONLY writer of task_participations.

Design rules for Phase 1:
* Accepting an experience NEVER touches the ``tasks`` row (status, accept_count,
  version all stay untouched), so user A can never block user B.
* ``(task_id, user_id)`` unique constraint + a real DB transaction is the
  concurrency guard; frontend button state is never trusted.
* Submission and participation status changes are applied in the SAME
  transaction as the submission/verification commit (commit=False callers).
* Historic data: a participation is only inferred when real Submission rows
  exist for that (task_id, user_id). Never guess for users without proof.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.submission import Submission, SubmissionStatus
from app.models.task import Task, TaskStatus
from app.models.task_participation import (
    PARTICIPATION_TRANSITIONS,
    SUBMITTABLE_STATUSES,
    ParticipationStatus,
    TaskParticipation,
)
from app.models.user import User
from app.schemas.task_participation import ParticipationResponse, ParticipationStateData

# Submission status -> participation status (both lifecycles stay in sync).
SUBMISSION_TO_PARTICIPATION: dict[SubmissionStatus, ParticipationStatus] = {
    SubmissionStatus.uploading: ParticipationStatus.submitted,
    SubmissionStatus.submitted: ParticipationStatus.submitted,
    SubmissionStatus.verifying: ParticipationStatus.submitted,
    SubmissionStatus.under_review: ParticipationStatus.submitted,
    SubmissionStatus.pending_review: ParticipationStatus.submitted,
    SubmissionStatus.approved: ParticipationStatus.completed,
    SubmissionStatus.rejected: ParticipationStatus.rejected,
    SubmissionStatus.resubmit_allowed: ParticipationStatus.in_progress,
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def to_dict(participation: TaskParticipation) -> dict:
    return ParticipationResponse.model_validate(participation).model_dump(mode="json")


def get_participation(db: Session, task_id: int, user_id: int) -> TaskParticipation | None:
    return db.scalar(
        select(TaskParticipation).where(
            TaskParticipation.task_id == task_id,
            TaskParticipation.user_id == user_id,
        )
    )


def state_for(db: Session, task_id: int, user_id: int) -> dict:
    """Current user's own participation — never derived from Task.status."""
    participation = get_participation(db, task_id, user_id)
    return ParticipationStateData(
        task_id=task_id,
        participating=participation is not None,
        participation=(
            ParticipationResponse.model_validate(participation)
            if participation is not None
            else None
        ),
    ).model_dump(mode="json")


def apply_transition(
    db: Session,
    participation: TaskParticipation | None,
    target: ParticipationStatus,
    *,
    commit: bool = False,
) -> TaskParticipation | None:
    """Best-effort state-machine application; illegal/duplicate moves are no-ops.

    Called with commit=False from submission/verification services so the
    participation update lands in the SAME transaction as their own commit.
    A missing participation (historic data) is a safe no-op.
    """
    if participation is None:
        return None
    if participation.status == target:
        return participation
    if target not in PARTICIPATION_TRANSITIONS.get(participation.status, set()):
        return participation

    participation.status = target
    now = _utcnow()
    if target == ParticipationStatus.completed:
        participation.completed_at = now
    elif target == ParticipationStatus.cancelled:
        participation.cancelled_at = now
    participation.version += 1
    if commit:
        db.commit()
    return participation


def apply_submission_status(
    db: Session,
    participation: TaskParticipation | None,
    submission_status: SubmissionStatus,
    *,
    commit: bool = False,
) -> None:
    if participation is None:
        return
    target = SUBMISSION_TO_PARTICIPATION.get(submission_status, ParticipationStatus.submitted)
    apply_transition(db, participation, target, commit=commit)


def _assert_acceptable(task: Task) -> None:
    """Handle missing / unpublished / archived / expired public experiences."""
    if task.status in {TaskStatus.draft, TaskStatus.pending_review, TaskStatus.rejected}:
        raise ApiError(30004, 422, "task is not published")
    if task.status != TaskStatus.open:
        raise ApiError(30003, 422, "task is archived or no longer accepting participants")
    if _aware(task.deadline_at) <= _utcnow():
        raise ApiError(30004, 422, "task deadline passed")


def accept(db: Session, user: User, task_id: int) -> dict:
    """Create this user's participation. The tasks row is read-only here."""
    if not user.email_verified:
        raise ApiError(20003, 403, "email not verified")

    task = db.get(Task, task_id)
    if task is None or task.deleted_at is not None:
        raise ApiError(30001, 404, "task not found")
    _assert_acceptable(task)

    if get_participation(db, task_id, user.id) is not None:
        raise ApiError(30002, 409, "already participating in this task")

    participation = TaskParticipation(
        task_id=task_id,
        user_id=user.id,
        status=ParticipationStatus.accepted,
        accepted_at=_utcnow(),
        version=1,
    )
    db.add(participation)
    try:
        db.commit()
    except IntegrityError as exc:
        # Concurrent duplicate accept: the unique constraint is the real guard.
        db.rollback()
        raise ApiError(30002, 409, "already participating in this task (concurrent request)") from exc

    return {
        "task_id": task_id,
        # Compatibility: same field name as before, but now the PERSONAL status.
        "status": participation.status.value,
        "deadline_at": _aware(task.deadline_at),
        "participation": to_dict(participation),
    }


def backfill_from_history(
    db: Session, task_id: int, user_id: int
) -> TaskParticipation | None:
    """Idempotently infer participation ONLY from real Submission rows.

    Mirrors migration 0005's backfill policy, for historic rows / old clients
    that never called /accept. Returns None when there is no reliable evidence;
    returns the existing row when called again (idempotent).
    """
    existing = get_participation(db, task_id, user_id)
    if existing is not None:
        return existing

    rows = list(
        db.scalars(
            select(Submission)
            .where(Submission.task_id == task_id, Submission.user_id == user_id)
            .order_by(Submission.server_received_at.asc())
        )
    )
    if not rows:
        return None

    statuses = {row.status for row in rows}
    if SubmissionStatus.approved in statuses:
        status = ParticipationStatus.completed
    elif SubmissionStatus.rejected in statuses:
        status = ParticipationStatus.rejected
    else:
        status = ParticipationStatus.submitted

    accepted_candidates = [r.task_accepted_at for r in rows if r.task_accepted_at]
    accepted_at = min(accepted_candidates) if accepted_candidates else rows[0].server_received_at
    approved_times = [r.server_received_at for r in rows if r.status == SubmissionStatus.approved]
    completed_at = max(approved_times) if approved_times else None

    participation = TaskParticipation(
        task_id=task_id,
        user_id=user_id,
        status=status,
        accepted_at=accepted_at,
        completed_at=completed_at,
        version=1,
    )
    db.add(participation)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return get_participation(db, task_id, user_id)
    return participation


def require_submittable(db: Session, task_id: int, user_id: int) -> TaskParticipation:
    """Submission creation MUST check this user's own participation."""
    participation = get_participation(db, task_id, user_id)
    if participation is None:
        participation = backfill_from_history(db, task_id, user_id)
    if participation is None:
        raise ApiError(30005, 422, "accept this experience before submitting proof")
    if participation.status in {
        ParticipationStatus.submitted,
        ParticipationStatus.completed,
        ParticipationStatus.rejected,
    }:
        # Once this user has handed in proof, keep the frozen 01 §6
        # duplicate-submission error code for old clients.
        raise ApiError(40004, 409, "duplicate submission for this task")
    if participation.status not in SUBMITTABLE_STATUSES:
        raise ApiError(
            30006,
            409,
            f"participation is {participation.status.value}; cannot submit proof",
        )
    return participation
