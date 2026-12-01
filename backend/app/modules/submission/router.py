"""Routes: /api/v1/submissions* (01 §2.3)."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.errors import ok
from app.core.security import CurrentUser
from app.db import get_db
from app.modules.submission import service
from app.modules.verification import service as verification_service
from app.schemas.submission import (
    RetryRequest,
    SubmissionCreate,
    UploadUrlRequest,
)

router = APIRouter(tags=["submission"])


@router.post("/submissions/upload-url")
def upload_url(
    payload: UploadUrlRequest,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    return ok(service.get_upload_url(db, current_user, payload))


@router.post("/submissions", status_code=status.HTTP_201_CREATED)
def create_submission(
    payload: SubmissionCreate,
    request: Request,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    submission, verification = service.create_submission(
        db,
        current_user,
        payload,
        client_ip=request.client.host if request.client else None,
    )
    return ok(
        {
            "submission_id": submission.id,
            "attempt": submission.attempt,
            "status": submission.status.value,
            "decision": verification.decision.value,
            "total_score": verification.total_score,
            "verification_id": verification.id,
        },
        "created",
    )


@router.get("/submissions/{submission_id}")
def get_submission(
    submission_id: int,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
) -> dict:
    submission, verification = service.get_submission(db, submission_id, current_user)
    return ok(
        {
            "submission_id": submission.id,
            "status": submission.status.value,
            "attempt": submission.attempt,
            "verification": (
                verification_service.to_result(verification, submission)
                if verification is not None
                else None
            ),
        }
    )


@router.post("/submissions/{submission_id}/retry")
def retry_submission(
    submission_id: int,
    current_user: CurrentUser,
    payload: RetryRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    submission, verification = service.retry_submission(
        db, submission_id, current_user, payload or RetryRequest()
    )
    return ok(
        {
            "submission_id": submission.id,
            "attempt": submission.attempt,
            "status": submission.status.value,
            "decision": verification.decision.value,
            "total_score": verification.total_score,
        },
        "retry accepted",
    )
