"""Routes: /api/v1/verifications* (01 §2.4)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import Pagination, pagination
from app.core.errors import ApiError, ok
from app.core.security import CurrentUser
from app.db import get_db
from app.models.user import User, UserRole
from app.models.verification import ReviewDecision
from app.modules.verification import service
from app.schemas.verification import ReviewRequest

router = APIRouter(tags=["verification"])


def require_reviewer(user: CurrentUser) -> User:
    """Vertical access control: reviewer/admin only (01 §1.3 / §5.3)."""
    if user.role not in (UserRole.reviewer, UserRole.admin):
        raise ApiError(20002, 403, "reviewer role required")
    return user


@router.get("/verifications/queue")
def verification_queue(
    page: Pagination = Depends(pagination),
    only_unclaimed: bool = True,
    user: User = Depends(require_reviewer),
    db: Session = Depends(get_db),
) -> dict:
    rows, total = service.list_queue(db, page, only_unclaimed=only_unclaimed)
    items = [
        {
            "submission_id": row.submission_id,
            "total_score": row.total_score,
            "decision": row.decision.value,
            "sla_due_at": row.sla_due_at,
            "claimed_by": row.reviewer_id,
        }
        for row in rows
    ]
    return ok({"items": items, "pageMeta": service.queue_page_meta(page, total)})


@router.get("/verifications/{submission_id}")
def get_verification(
    submission_id: int,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    verification, submission = service.get_verification(db, submission_id, current_user)
    return ok(service.to_result(verification, submission))


@router.post("/verifications/{submission_id}/claim")
def claim_verification(
    submission_id: int,
    user: User = Depends(require_reviewer),
    db: Session = Depends(get_db),
) -> dict:
    verification = service.claim(db, submission_id, user)
    return ok(
        {
            "submission_id": submission_id,
            "claimed_by": verification.reviewer_id,
            "status": "claimed",
        },
        "claimed",
    )


def _review(
    db: Session,
    submission_id: int,
    user: User,
    decision: ReviewDecision,
    reason: str | None,
) -> dict:
    verification, submission = service.review(db, submission_id, user, decision, reason)
    data = {
        "submission_id": submission_id,
        "status": submission.status.value,
        "review_decision": verification.review_decision.value,
        "resubmit_available": submission.status.value == "resubmit_allowed",
    }
    return ok(data, "reviewed")


@router.post("/verifications/{submission_id}/review")
def review_verification(
    submission_id: int,
    payload: ReviewRequest,
    user: User = Depends(require_reviewer),
    db: Session = Depends(get_db),
) -> dict:
    return _review(db, submission_id, user, ReviewDecision(payload.decision), payload.reason)


# Contract-compatible aliases (01 §2.4 exposes /approve and /reject separately).
@router.post("/verifications/{submission_id}/approve")
def approve_verification(
    submission_id: int,
    user: User = Depends(require_reviewer),
    db: Session = Depends(get_db),
) -> dict:
    return _review(db, submission_id, user, ReviewDecision.approve, "manual approval")


@router.post("/verifications/{submission_id}/reject")
def reject_verification(
    submission_id: int,
    payload: ReviewRequest | None = None,
    user: User = Depends(require_reviewer),
    db: Session = Depends(get_db),
) -> dict:
    reason = payload.reason if payload else "manual rejection"
    return _review(db, submission_id, user, ReviewDecision.reject, reason)
