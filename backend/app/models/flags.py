"""feature_flags — runtime switches for third-party adapters (W6 §4).

Seeded by migration 0004; `ensure_default_flags` also seeds lazily so a fresh
in-memory test database (Base.metadata.create_all) exposes the same defaults.
"""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BigIntPK


class FeatureFlag(Base):
    """A single toggle; `key` is the stable contract identifier."""

    __tablename__ = "feature_flags"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
