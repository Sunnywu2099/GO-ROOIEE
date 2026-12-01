"""utm_sessions — landing attribution (01 DDL §3.2, W6 §1).

A row exists only after the visitor has given cookie consent: `consent_given`
defaults to false and the service never persists a non-consented report.
`session_id` is the client-side `ql_sid` cookie and is the idempotency key.
"""

from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntFK, BigIntPK, TimestampMixin


class UtmSession(Base, TimestampMixin):
    """Consented landing session, optionally backfilled with a user on signup."""

    __tablename__ = "utm_sessions"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(
        String(36), nullable=False, unique=True, index=True
    )
    utm_source: Mapped[str | None] = mapped_column(String(100), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(100), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(150), nullable=True, index=True)
    utm_term: Mapped[str | None] = mapped_column(String(150), nullable=True)
    utm_content: Mapped[str | None] = mapped_column(String(150), nullable=True)
    landing_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # INET in PostgreSQL; VARCHAR in the SQLite skeleton (01 DDL §3.2).
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    consent_given: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    user_id: Mapped[int | None] = mapped_column(
        BigIntFK,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
