"""blindbox_orders + reward pool config — virtual opening (01 §2.6)."""

from enum import Enum

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, UniqueConstraint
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


class BlindboxRarity(str, Enum):
    common = "common"
    rare = "rare"
    epic = "epic"
    legendary = "legendary"


class BlindboxOrderStatus(str, Enum):
    pending = "pending"
    open = "open"
    fulfilled_virtual = "fulfilled_virtual"
    cancelled = "cancelled"


class BlindboxOrder(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "blindbox_orders"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigIntFK, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    tier: Mapped[str] = mapped_column(String(16), nullable=False, default="standard")
    reward_code: Mapped[str] = mapped_column(String(80), nullable=False)
    rarity: Mapped[BlindboxRarity] = mapped_column(
        SAEnum(
            BlindboxRarity,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
    )
    cost_points: Mapped[int] = mapped_column(Integer, nullable=False)
    ledger_entry_id: Mapped[int | None] = mapped_column(BigIntFK, nullable=True)
    status: Mapped[BlindboxOrderStatus] = mapped_column(
        SAEnum(
            BlindboxOrderStatus,
            native_enum=False,
            length=24,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        default=BlindboxOrderStatus.fulfilled_virtual,
    )
    idempotency_key: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True
    )


class BlindboxReward(Base, TimestampMixin, VersionMixin):
    """Admin-managed pool; seeded from code defaults when empty."""

    __tablename__ = "blindbox_rewards"
    __table_args__ = (UniqueConstraint("reward_code", name="uq_blindbox_reward_code"),)

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    reward_code: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    rarity: Mapped[BlindboxRarity] = mapped_column(
        SAEnum(
            BlindboxRarity,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        index=True,
    )
    probability: Mapped[float] = mapped_column(Float, nullable=False)
    cost_points: Mapped[int] = mapped_column(Integer, nullable=False)
    cost_points_premium: Mapped[int] = mapped_column(Integer, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
