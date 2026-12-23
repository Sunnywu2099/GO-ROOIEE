"""Scoring orchestration + manual review queue (01 §2.4, A-3/A-4)."""

from __future__ import annotations

from datetime import datetime, timezone
from math import ceil

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.core.errors import ApiError
from app.models.ledger import LedgerEntryType
from app.models.submission import Submission, SubmissionStatus
from app.models.task import Task
from app.models.user import User, UserRole
from app.models.verification import ReviewDecision, Verification, VerificationDecision
from app.modules.events import service as events_service
from app.modules.ledger.service import post_entry
from app.modules.notification import service as notification_service
from app.modules.participation import service as participation_service
from app.modules.verification.scoring import score_submission

STATUS_BY_DECISION: dict[VerificationDecision, SubmissionStatus] = {
    VerificationDecision.auto_approve: SubmissionStatus.approved,
    VerificationDecision.manual: SubmissionStatus.under_review,  # R2: 01 §3.1 canonical
    VerificationDecision.reject: SubmissionStatus.rejected,
}

SCORE_FIELDS = (
    "score_l1_mock_gps", "score_l2_distance", "score_l3_exif",
    "score_l4_ip_country", "score_l5_time_window", "score_l6_speed",
    "score_l7_phash", "total_score", "decision", "flags", "sla_due_at",
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _after_approval(db: Session, submission: Submission, *, auto: bool) -> None:
    """Best-effort W6 side effects after the approval has committed.

    North-star emission and the outbox write must never roll back or block the
    review / auto-approve chain, so each step is isolated and swallowed.
    """
    try:
        events_service.emit_submission_approved(db, submission.id, submission.user_id)
    except Exception:  # noqa: BLE001 - analytics must not break the approval
        db.rollback()
    try:
        user = db.get(User, submission.user_id)
        notification_service.enqueue_notification(
            db,
            channel="email",
            template="submission_approved",
            recipient=user.email if user is not None else str(submission.user_id),
            payload={"submission_id": submission.id, "auto_approved": auto},
        )
    except Exception:  # noqa: BLE001 - outbox must not break the approval
        db.rollback()


def _previous_submissions(db: Session, submission: Submission) -> list[Submission]:
    """Recent snapshots for L5/L6 (same user) and L7 (all users).

    Production would bound this with `created_at > now() - 30d` and a GIST
    nearest-neighbour query; the MVP keeps a small bounded window.
    """
    stmt = (
        select(Submission)
        .where(Submission.id != submission.id, Submission.deleted_at.is_(None))
        .order_by(Submission.server_received_at.desc())
        .limit(50)
    )
    return list(db.scalars(stmt))


def run_scoring(db: Session, submission: Submission) -> Verification:
    """Score a freshly created (or retried) submission and persist the result.

    Upserts the single verification row (uq_verification_submission) so a
    retry can be re-scored without violating the unique constraint.
    """
    task = db.get(Task, submission.task_id)
    user = db.get(User, submission.user_id)
    if task is None or user is None:
        raise ApiError(40001, 404, "submission context missing")

    computed = score_submission(
        submission, task, user, _previous_submissions(db, submission)
    )

    existing = db.scalar(
        select(Verification).where(Verification.submission_id == submission.id)
    )
    if existing is not None:
        for field in SCORE_FIELDS:
            setattr(existing, field, getattr(computed, field))
        # Reopen the review lifecycle for the new attempt.
        existing.reviewer_id = None
        existing.review_decision = None
        existing.review_note = None
        existing.reject_reason = None
        existing.claimed_at = None
        existing.reviewed_at = None
        existing.version += 1
        verification = existing
    else:
        db.add(computed)
        verification = computed

    decision = VerificationDecision(verification.decision)
    submission.status = STATUS_BY_DECISION[decision]
    submission.version += 1
    if decision == VerificationDecision.auto_approve:
        # Technical debt #8: auto_approve pays the task reward in the SAME
        # transaction, with the SAME idempotency key as review(approve), so a
        # later manual review or a re-score can never pay twice.
        reward = task.reward_points if task is not None else 0
        post_entry(
            db,
            user_id=submission.user_id,
            entry_type=LedgerEntryType.earn_task.value,
            amount=reward,
            reference_type="submission",
            reference_id=submission.id,
            idempotency_key=f"earn-task-submission-{submission.id}",
            memo=f"auto-approve task reward for submission #{submission.id}",
            commit=False,
        )
    # Phase 1: participation follows the submission result in the SAME commit.
    participation_service.apply_submission_status(
        db,
        participation_service.get_participation(db, submission.task_id, submission.user_id),
        submission.status,
        commit=False,
    )
    db.commit()
    if decision == VerificationDecision.auto_approve:
        _after_approval(db, submission, auto=True)
    return verification


def assert_can_view(submission: Submission, user: User) -> None:
    """01 §5.3 horizontal access control: owner or reviewer/admin only."""
    if user.role in (UserRole.reviewer, UserRole.admin):
        return
    if submission.user_id != user.id:
        raise ApiError(40001, 404, "submission not found")


def get_verification(
    db: Session, submission_id: int, user: User
) -> tuple[Verification, Submission]:
    verification = db.scalar(
        select(Verification).where(Verification.submission_id == submission_id)
    )
    submission = db.get(Submission, submission_id)
    if verification is None or submission is None or submission.deleted_at is not None:
        raise ApiError(40001, 404, "submission not found")
    assert_can_view(submission, user)
    return verification, submission


def list_queue(
    db: Session, page: Pagination, *, only_unclaimed: bool
) -> tuple[list[Verification], int]:
    """Manual queue, SLA ascending; reviewer/admin guard lives in the router."""
    stmt = select(Verification).where(
        Verification.decision == VerificationDecision.manual,
        Verification.review_decision.is_(None),
    )
    if only_unclaimed:
        stmt = stmt.where(Verification.reviewer_id.is_(None))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Verification.sla_due_at.asc(), Verification.id.asc()).limit(
                page.pageSize
            ).offset(page.offset)
        )
    )
    return rows, total


def queue_page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }


def claim(db: Session, submission_id: int, reviewer: User) -> Verification:
    """Optimistic-lock claim; 50003 when somebody else already won the row."""
    verification = db.scalar(
        select(Verification).where(Verification.submission_id == submission_id)
    )
    if verification is None:
        raise ApiError(40001, 404, "submission not found")
    if verification.review_decision is not None:
        raise ApiError(50003, 409, "verification already reviewed")
    if verification.reviewer_id is not None:
        if verification.reviewer_id == reviewer.id:
            return verification  # idempotent re-claim by the same reviewer
        raise ApiError(50003, 409, "verification already claimed")

    result = db.execute(
        update(Verification)
        .where(
            Verification.id == verification.id,
            Verification.reviewer_id.is_(None),
            Verification.version == verification.version,
            Verification.review_decision.is_(None),
        )
        .values(reviewer_id=reviewer.id, claimed_at=_utcnow(), version=Verification.version + 1)
    )
    if result.rowcount != 1:
        raise ApiError(50003, 409, "verification already claimed (version conflict)")
    db.commit()
    return verification


def review(
    db: Session,
    submission_id: int,
    reviewer: User,
    decision: ReviewDecision,
    reason: str | None,
) -> tuple[Verification, Submission]:
    """Approve or reject a claimed manual review.

    Reject with attempt < 2 => `resubmit_allowed` (one retry, A-4/TC-REVIEW).
    """
    verification = db.scalar(
        select(Verification).where(Verification.submission_id == submission_id)
    )
    submission = db.get(Submission, submission_id)
    if verification is None or submission is None:
        raise ApiError(40001, 404, "submission not found")
    if verification.review_decision is not None:
        if verification.review_decision == decision:
            return verification, submission  # idempotent replay
        raise ApiError(10003, 409, "verification already reviewed with a different decision")
    if verification.reviewer_id != reviewer.id:
        raise ApiError(50003, 409, "claim this verification before reviewing")

    verification.review_decision = decision
    verification.review_note = reason
    verification.reviewed_at = _utcnow()
    verification.version += 1
    if decision == ReviewDecision.approve:
        submission.status = SubmissionStatus.approved
        # M2 closure: post the task reward in the SAME transaction as the
        # review decision. uq_ledger_ref(submission, id, earn_task) makes a
        # repeated approval a no-op instead of a second payout.
        task = db.get(Task, submission.task_id)
        reward = task.reward_points if task is not None else 0
        post_entry(
            db,
            user_id=submission.user_id,
            entry_type=LedgerEntryType.earn_task.value,
            amount=reward,
            reference_type="submission",
            reference_id=submission.id,
            idempotency_key=f"earn-task-submission-{submission.id}",
            memo=f"task reward for submission #{submission.id}",
            commit=False,
        )
    else:
        verification.reject_reason = (reason or "manual rejection")[:80]
        if submission.attempt < 2:
            submission.status = SubmissionStatus.resubmit_allowed
        else:
            submission.status = SubmissionStatus.rejected
    submission.version += 1
    participation_service.apply_submission_status(
        db,
        participation_service.get_participation(db, submission.task_id, submission.user_id),
        submission.status,
        commit=False,
    )
    db.commit()
    if decision == ReviewDecision.approve:
        _after_approval(db, submission, auto=False)
    return verification, submission


def to_result(verification: Verification, submission: Submission | None = None) -> dict:
    """Serialize a Verification row to the 01 §2.4 VerificationResult shape."""
    decision = verification.decision
    review_decision = verification.review_decision
    return {
        "submission_id": verification.submission_id,
        "total_score": verification.total_score,
        "decision": decision.value if isinstance(decision, VerificationDecision) else decision,
        "flags": verification.flags or {},
        "scores": {
            "L1": verification.score_l1_mock_gps,
            "L2": verification.score_l2_distance,
            "L3": verification.score_l3_exif,
            "L4": verification.score_l4_ip_country,
            "L5": verification.score_l5_time_window,
            "L6": verification.score_l6_speed,
            "L7": verification.score_l7_phash,
        },
        "review_decision": (
            review_decision.value if isinstance(review_decision, ReviewDecision) else None
        ),
        "status": submission.status.value if submission is not None else None,
        "sla_due_at": verification.sla_due_at,
    }
