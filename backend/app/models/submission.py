"""submissions table — maps 01 DDL §3.2 / state machine §3.3.

Sprint2 (W4) anti-fraud module. Column names follow the frozen task brief:
`object_key`, `gps_lat/lng`, `gps_accuracy`, `exif_gps_lat/lng`, `task_accepted_at`.
Production DDL uses PostGIS `geography(Point,4326)` + GIST; this ORM keeps plain
floats so the SQLite test harness works, see migrations/versions/0002_*.

STATUS NOTE (orchestrator ruling R2, 2026-12-02):
  01 §3.1 DDL names the manual-review state `under_review`; that is the
  canonical flow state. `pending_review` is a TASK publish state and must not
  be reused for submissions. Both enum values are retained for backward
  compatibility with any already-persisted rows, but ALL transitions write
  `under_review` only.
"""

from datetime import datetime
from enum import Enum

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    BigIntFK,
    BigIntPK,
    SoftDeleteMixin,
    TimestampMixin,
    VersionMixin,
)


class SubmissionStatus(str, Enum):
    uploading = "uploading"
    submitted = "submitted"
    verifying = "verifying"
    under_review = "under_review"  # 01 §3.1 canonical manual-review state
    pending_review = "pending_review"  # legacy alias, kept for old rows; not written
    approved = "approved"
    rejected = "rejected"
    resubmit_allowed = "resubmit_allowed"  # manual reject, attempt < 2


# Application-layer guard; DB CHECK/unique constraints are the second line.
SUBMISSION_TRANSITIONS: dict[SubmissionStatus, set[SubmissionStatus]] = {
    SubmissionStatus.uploading: {SubmissionStatus.submitted},
    SubmissionStatus.submitted: {SubmissionStatus.verifying},
    SubmissionStatus.verifying: {
        SubmissionStatus.approved,
        SubmissionStatus.pending_review,
        SubmissionStatus.under_review,
        SubmissionStatus.rejected,
    },
    SubmissionStatus.pending_review: {
        SubmissionStatus.approved,
        SubmissionStatus.rejected,
        SubmissionStatus.resubmit_allowed,
    },
    SubmissionStatus.under_review: {
        SubmissionStatus.approved,
        SubmissionStatus.rejected,
        SubmissionStatus.resubmit_allowed,
    },
    SubmissionStatus.resubmit_allowed: {SubmissionStatus.submitted, SubmissionStatus.verifying},
    SubmissionStatus.approved: set(),
    SubmissionStatus.rejected: set(),
}


class Submission(Base, TimestampMixin, SoftDeleteMixin, VersionMixin):
    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint("attempt BETWEEN 1 AND 2", name="ck_submission_attempt"),
        UniqueConstraint("task_id", "user_id", "attempt", name="uq_submission_attempt"),
    )

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    task_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("tasks.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    attempt: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    object_key: Mapped[str] = mapped_column(String(512), nullable=False)
    # WGS84 submitted GPS (PostGIS geography(Point,4326) in production).
    gps_lat: Mapped[float] = mapped_column(Float, nullable=False)
    gps_lng: Mapped[float] = mapped_column(Float, nullable=False)
    gps_accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    text_content: Mapped[str] = mapped_column(Text, nullable=False)
    client_submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    server_received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    task_accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
        comment="L3 old-photo / L5 time-window baseline; injected by client or upstream event",
    )
    submit_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # A-6 signals: platform / is_from_mock_provider / mock_app_packages /
    # mock_signal_available / accuracy / https / submit_country (gateway-resolved).
    device_signals: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    # L3 EXIF cross-check (parse_exif is a skeleton until Vision/Pillow is wired).
    exif_gps_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    exif_gps_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    exif_captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # A-3: 64-bit pHash as 16-char hex; hamming <= 8 forces manual review.
    phash: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    status: Mapped[SubmissionStatus] = mapped_column(
        SAEnum(
            SubmissionStatus,
            native_enum=False,
            length=32,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        default=SubmissionStatus.verifying,
        index=True,
    )
