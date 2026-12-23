"""Submission business logic: upload URL, create -> score, query, retry.

Hard-reject boundary (orchestrator ruling): ONLY `text_content` < 10 chars.
GPS distance / EXIF anomalies / pHash near-duplicates are risk-scored instead
of rejected, to avoid killing legitimate submissions (see scoring.py).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.submission import Submission, SubmissionStatus
from app.models.task import Task
from app.models.task_participation import ParticipationStatus
from app.models.user import User
from app.models.verification import Verification
from app.modules.participation import service as participation_service
from app.modules.verification import service as verification_service
from app.schemas.submission import RetryRequest, SubmissionCreate, UploadUrlRequest
from app.utils.exif import parse_exif
from app.utils.phash import phash_from_file

MIN_TEXT_CHARS = 10
MAX_ATTEMPTS = 2


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _parse_dt(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return _aware(value)
    return _aware(datetime.fromisoformat(str(value).replace("Z", "+00:00")))


def get_upload_url(db: Session, user: User, payload: UploadUrlRequest) -> dict:
    """Skeleton presigned URL. Production: boto3 generate_presigned_url PUT."""
    ext = {"image/jpeg": "jpg", "image/heic": "heic", "image/png": "png"}[payload.content_type]
    object_key = f"sub/{payload.task_id}/{user.id}/{payload.sha256[:16]}.{ext}"
    return {
        "upload_url": f"https://questly-uploads.example.com/{object_key}?X-Amz-Signature=mock",
        "object_key": object_key,
        "expires_in": 900,
        "method": "PUT",
    }


def create_submission(
    db: Session,
    user: User,
    payload: SubmissionCreate,
    client_ip: str | None = None,
) -> tuple[Submission, Verification]:
    """Persist a submission, then run L1-L7 synchronously (Celery in production)."""
    text = payload.text_content.strip()
    # 40002 is the ONLY hard reject; see scoring.py module docstring.
    if len(text) < MIN_TEXT_CHARS:
        raise ApiError(40002, 422, "text_content must be at least 10 characters")

    task = db.get(Task, payload.task_id)
    if task is None or task.deleted_at is not None:
        raise ApiError(30001, 404, "task not found")
    # Phase 1: proof requires THIS user's participation, never Task.status.
    # Historic rows / old clients get an idempotent backfill from real
    # Submission history; users with no evidence must /accept first (30005).
    participation = participation_service.require_submittable(db, payload.task_id, user.id)

    history = list(
        db.scalars(
            select(Submission)
            .where(
                Submission.task_id == payload.task_id,
                Submission.user_id == user.id,
                Submission.deleted_at.is_(None),
            )
            .order_by(Submission.attempt.desc())
        )
    )
    if history and history[0].status != SubmissionStatus.resubmit_allowed:
        raise ApiError(40004, 409, "duplicate submission for this task")
    attempt = history[0].attempt + 1 if history else 1
    if attempt > MAX_ATTEMPTS:
        raise ApiError(40004, 409, "retry limit exceeded (1 retry allowed)")

    signals: dict[str, Any] = dict(payload.device_signals or {})
    exif = parse_exif(payload.object_key)

    # EXIF skeleton returns no facts; accept gateway-verified values injected
    # via device_signals so L3 remains unit/integration testable today.
    exif_gps = exif.get("gps")
    if exif_gps is None and "exif_gps_lat" in signals and "exif_gps_lng" in signals:
        exif_gps = (float(signals["exif_gps_lat"]), float(signals["exif_gps_lng"]))
    captured_at = exif.get("captured_at") or _parse_dt(signals.get("exif_captured_at"))
    accepted_at = _parse_dt(signals.get("task_accepted_at")) or _parse_dt(payload.task_accepted_at)

    phash = signals.get("phash") or phash_from_file(payload.object_key)

    submission = Submission(
        task_id=payload.task_id,
        user_id=user.id,
        attempt=attempt,
        object_key=payload.object_key,
        gps_lat=payload.gps.lat,
        gps_lng=payload.gps.lng,
        gps_accuracy=payload.gps_accuracy_m,
        text_content=text,
        client_submitted_at=_aware(payload.client_submitted_at),
        server_received_at=datetime.now(timezone.utc),
        task_accepted_at=accepted_at,
        submit_ip=client_ip or signals.get("submit_ip"),
        device_signals=signals,
        exif_gps_lat=float(exif_gps[0]) if exif_gps else None,
        exif_gps_lng=float(exif_gps[1]) if exif_gps else None,
        exif_captured_at=captured_at,
        phash=str(phash).lower() if phash else None,
        status=SubmissionStatus.verifying,
        version=1,
    )
    db.add(submission)
    # Same transaction as the submission insert: participation -> submitted.
    participation_service.apply_transition(
        db, participation, ParticipationStatus.submitted, commit=False
    )
    db.commit()

    verification = verification_service.run_scoring(db, submission)
    return submission, verification


def get_submission(
    db: Session, submission_id: int, user: User
) -> tuple[Submission, Verification | None]:
    submission = db.get(Submission, submission_id)
    if submission is None or submission.deleted_at is not None:
        raise ApiError(40001, 404, "submission not found")
    verification_service.assert_can_view(submission, user)
    verification = db.scalar(
        select(Verification).where(Verification.submission_id == submission_id)
    )
    return submission, verification


def retry_submission(
    db: Session, submission_id: int, user: User, payload: RetryRequest
) -> tuple[Submission, Verification]:
    """Manual-reject retry: exactly one extra attempt, then re-score."""
    submission = db.get(Submission, submission_id)
    if submission is None or submission.deleted_at is not None:
        raise ApiError(40001, 404, "submission not found")
    verification_service.assert_can_view(submission, user)
    if (
        submission.status != SubmissionStatus.resubmit_allowed
        or submission.attempt >= MAX_ATTEMPTS
    ):
        raise ApiError(40004, 409, "no retry available for this submission")

    if payload.object_key:
        submission.object_key = payload.object_key
        # A new object gets fresh EXIF/phash facts once Vision/Pillow is wired.
        exif = parse_exif(payload.object_key)
        if exif.get("gps"):
            submission.exif_gps_lat, submission.exif_gps_lng = exif["gps"]
        submission.exif_captured_at = exif.get("captured_at")
    submission.attempt += 1
    submission.status = SubmissionStatus.verifying
    submission.version += 1
    participation = participation_service.get_participation(
        db, submission.task_id, submission.user_id
    )
    participation_service.apply_transition(
        db, participation, ParticipationStatus.in_progress, commit=False
    )
    db.commit()

    verification = verification_service.run_scoring(db, submission)
    return submission, verification
