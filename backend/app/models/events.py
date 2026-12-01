"""analytics_events — append-only funnel events (W6 §2).

No updated_at / deleted_at: events are immutable observations. The north-star
metric (`submission_approved`) is emitted server-side on every approval so the
count does not depend on client reporting.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntFK, BigIntPK


class AnalyticsEvent(Base):
    """Append-only event row; `request_id` also carries server dedup markers."""

    __tablename__ = "analytics_events"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    event_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    user_id: Mapped[int | None] = mapped_column(BigIntFK, nullable=True, index=True)
    properties: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(96), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True, server_default=func.now()
    )
