"""users table — maps 01 DDL §3.2 (PostgreSQL CITEXT/INET -> portable String)."""

from datetime import datetime
from enum import Enum

from sqlalchemy import BigInteger, DateTime, Integer, Enum as SAEnum, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntPK, SoftDeleteMixin, TimestampMixin, VersionMixin


class UserStatus(str, Enum):
    pending_verification = "pending_verification"
    active = "active"
    suspended = "suspended"
    anonymized = "anonymized"


class UserRole(str, Enum):
    user = "user"
    reviewer = "reviewer"
    admin = "admin"


class User(Base, TimestampMixin, SoftDeleteMixin, VersionMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(72), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[UserStatus] = mapped_column(
        SAEnum(UserStatus, native_enum=False, length=32, values_callable=lambda e: [x.value for x in e]),
        nullable=False,
        default=UserStatus.pending_verification,
        index=True,
    )
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, native_enum=False, length=16, values_callable=lambda e: [x.value for x in e]),
        nullable=False,
        default=UserRole.user,
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # INET in PostgreSQL; VARCHAR in SQLite skeleton.
    registration_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    registration_country: Mapped[str | None] = mapped_column(String(2), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    utm_session_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    email_verification_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # W5 expand: materialized balances. Every mutation goes through
    # ledger.post_entry under a version optimistic lock (01 §2.5).
    available_points: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        nullable=False,
        default=0,
        server_default="0",
    )
    frozen_points: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        nullable=False,
        default=0,
        server_default="0",
    )
    total_points: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        nullable=False,
        default=0,
        server_default="0",
    )

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None
