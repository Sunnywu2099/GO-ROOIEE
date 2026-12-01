"""verifications table — maps 01 DDL §3.2 and the A-4 risk-score model.

Score weights (frozen A-4, 100 total):
  L1 mock GPS 25 / L2 distance 20 / L3 EXIF 20 / L4 IP country 10 /
  L5 time window 15 / L6 speed 10.
L7 pHash is INDEPENDENT of the 100 points: hamming <= 8 forces `manual`,
never a direct reject (A-3). `score_l7_phash` therefore records a hit flag
(1/0), not a weighted contribution.
"""

from datetime import datetime
from enum import Enum

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, SmallInteger, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntFK, BigIntPK, TimestampMixin, VersionMixin


class VerificationDecision(str, Enum):
    auto_approve = "auto_approve"
    manual = "manual"
    reject = "reject"


class ReviewDecision(str, Enum):
    approve = "approve"
    reject = "reject"


class Verification(Base, TimestampMixin, VersionMixin):
    __tablename__ = "verifications"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("submissions.id", ondelete="RESTRICT"),
        nullable=False, index=True, unique=True,
    )

    # A-4 weights. L7 stays 0-weighted and only flags a near-duplicate.
    score_l1_mock_gps: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l2_distance: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l3_exif: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l4_ip_country: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l5_time_window: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l6_speed: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_l7_phash: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)

    total_score: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, index=True)
    decision: Mapped[VerificationDecision] = mapped_column(
        SAEnum(
            VerificationDecision,
            native_enum=False,
            length=32,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        index=True,
    )
    # Per-layer evidence snapshot: raw distances/speeds, reasons,
    # `phash_near_duplicate`, `l1_degraded_reason`, `l2_l7_executed`.
    flags: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    reviewer_id: Mapped[int | None] = mapped_column(BigIntFK, nullable=True, index=True)
    review_decision: Mapped[ReviewDecision | None] = mapped_column(
        SAEnum(
            ReviewDecision,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=True,
    )
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reject_reason: Mapped[str | None] = mapped_column(String(80), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Manual queue SLA <= 48h (01 §2.4 / A-4).
    sla_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
