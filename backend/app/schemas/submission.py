"""Submission request/response schemas (01 §2.3)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.submission import SubmissionStatus
from app.models.verification import VerificationDecision
from app.schemas.task import GeoPoint


class UploadUrlRequest(BaseModel):
    task_id: int
    content_type: Literal["image/jpeg", "image/heic", "image/png"]
    sha256: str = Field(min_length=64, max_length=64)
    size_bytes: int | None = Field(default=None, ge=0)


class UploadUrlData(BaseModel):
    upload_url: str
    object_key: str
    expires_in: int = 900
    method: str = "PUT"


class SubmissionCreate(BaseModel):
    """01 §2.3 POST /submissions body.

    `text_content` deliberately has NO min_length: the service raises 40002
    (422) for <10 chars so the business error code wins over 10001.
    """

    task_id: int
    object_key: str = Field(min_length=1)
    gps: GeoPoint
    gps_accuracy_m: float | None = None
    text_content: str
    client_submitted_at: datetime
    device_signals: dict[str, Any] = Field(default_factory=dict)
    # Optional baseline for L3/L5; gateway-derived from the acceptance event.
    task_accepted_at: datetime | None = None


class SubmissionCreatedData(BaseModel):
    submission_id: int
    attempt: int
    status: SubmissionStatus
    decision: VerificationDecision | None = None
    total_score: int | None = None
    verification_id: int | None = None


class RetryRequest(BaseModel):
    object_key: str | None = None


class SubmissionDetailData(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    submission_id: int
    status: SubmissionStatus
    attempt: int
    verification: dict | None = None
