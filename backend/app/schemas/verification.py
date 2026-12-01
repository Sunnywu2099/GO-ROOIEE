"""Verification result / queue / review schemas (01 §2.4)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.models.submission import SubmissionStatus
from app.models.verification import ReviewDecision, VerificationDecision


class VerificationResult(BaseModel):
    """01 §1.1 components.schemas.VerificationResult, plus audit-friendly extras."""

    model_config = ConfigDict(from_attributes=True)

    submission_id: int
    total_score: int
    decision: VerificationDecision
    flags: dict[str, Any]
    scores: dict[str, int]
    review_decision: ReviewDecision | None = None
    status: SubmissionStatus | None = None
    sla_due_at: datetime | None = None


class QueueItem(BaseModel):
    submission_id: int
    total_score: int
    decision: VerificationDecision
    sla_due_at: datetime
    claimed_by: int | None = None


class QueueData(BaseModel):
    items: list[QueueItem]
    pageMeta: dict[str, Any]


class ReviewRequest(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str | None = None
