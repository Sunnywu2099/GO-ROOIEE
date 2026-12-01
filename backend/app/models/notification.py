"""notification_outbox — transactional outbox for SendGrid / FCM (W6 §3).

W6 ships adapters as reserved stubs: with no third-party account the row is
persisted with status `degraded` and provider `local`, and nothing is sent.
Writes are best-effort and MUST never roll back the caller's main transaction.
"""

from datetime import datetime
from enum import Enum
from typing import Any

from sqlalchemy import JSON, DateTime, Integer, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntPK, TimestampMixin


class NotificationChannel(str, Enum):
    email = "email"
    push = "push"


class NotificationStatus(str, Enum):
    pending = "pending"
    sent = "sent"
    degraded = "degraded"
    failed = "failed"


class NotificationOutbox(Base, TimestampMixin):
    """One outbound message; `error` records why a send was degraded."""

    __tablename__ = "notification_outbox"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    channel: Mapped[NotificationChannel] = mapped_column(
        SAEnum(
            NotificationChannel,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        index=True,
    )
    template: Mapped[str] = mapped_column(String(120), nullable=False)
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    status: Mapped[NotificationStatus] = mapped_column(
        SAEnum(
            NotificationStatus,
            native_enum=False,
            length=16,
            values_callable=lambda e: [x.value for x in e],
        ),
        nullable=False,
        default=NotificationStatus.pending,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="local")
    attempt_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
