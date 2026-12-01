"""ledger_entries — append-only points ledger (01 DDL §3.2 / F-07).

The ORM exposes no update/delete path: reversals are a new negative row, never
a mutation of the original. Production additionally enforces this with a PG
BEFORE UPDATE OR DELETE trigger (see migrations/versions/0003_*).
"""

from enum import Enum

from sqlalchemy import BigInteger, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    BigIntFK,
    BigIntPK,
    TimestampMixin,
    VersionMixin,
)


class LedgerEntryType(str, Enum):
    earn_task = "earn_task"
    spend_blindbox = "spend_blindbox"
    freeze = "freeze"
    unfreeze = "unfreeze"
    reverse = "reverse"
    admin_adjust = "admin_adjust"
    gdpr_reversal = "gdpr_reversal"


class LedgerEntryStatus(str, Enum):
    available = "available"
    frozen = "frozen"
    reversed = "reversed"


class LedgerEntry(Base, TimestampMixin, VersionMixin):
    __tablename__ = "ledger_entries"
    __table_args__ = (
        # Business idempotency: one reward/spend per (source, source id, type).
        UniqueConstraint(
            "reference_type", "reference_id", "entry_type", name="uq_ledger_ref"
        ),
    )

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    entry_type: Mapped[LedgerEntryType] = mapped_column(
        SAEnum(
            LedgerEntryType,
            native_enum=False,
            length=32,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        index=True,
    )
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    balance_after: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[LedgerEntryStatus] = mapped_column(
        SAEnum(
            LedgerEntryStatus,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        default=LedgerEntryStatus.available,
    )
    reference_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    reference_id: Mapped[int] = mapped_column(BigIntFK, nullable=False, index=True)
    idempotency_key: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True
    )
    reversed_by: Mapped[int | None] = mapped_column(BigIntFK, nullable=True)
    memo: Mapped[str | None] = mapped_column(Text, nullable=True)
