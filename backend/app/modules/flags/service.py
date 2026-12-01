"""feature flags + /health/dependencies service (W6 §4).

Defaults are seeded by migration 0004 and lazily re-seeded here so a fresh
in-memory test database (Base.metadata.create_all) behaves identically.
`status` is the literal product of flag `enabled` AND credential `configured`:
with no third-party account every dependency is reported as degraded, while
the local analytics sink keeps ingesting events.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.flags import FeatureFlag

DEFAULT_FLAGS: tuple[tuple[str, bool, str], ...] = (
    ("vision_enabled", False, "AWS Vision / Rekognition image checks"),
    ("sendgrid_enabled", False, "SendGrid transactional email"),
    ("s3_enabled", False, "S3 object storage and presigned uploads"),
    ("maps_enabled", False, "Google Maps / geocoding"),
    ("fcm_enabled", False, "Firebase Cloud Messaging push"),
    (
        "posthog_enabled",
        True,
        "Local analytics_events sink (PostHog-compatible)",
    ),
)

# (name, flag key, credential env var)
DEPENDENCIES: tuple[tuple[str, str, str], ...] = (
    ("vision", "vision_enabled", "ROOIEE_VISION_API_KEY"),
    ("sendgrid", "sendgrid_enabled", "ROOIEE_SENDGRID_API_KEY"),
    ("s3", "s3_enabled", "ROOIEE_S3_BUCKET"),
    ("maps", "maps_enabled", "ROOIEE_GOOGLE_MAPS_API_KEY"),
    ("posthog", "posthog_enabled", "ROOIEE_POSTHOG_API_KEY"),
    ("fcm", "fcm_enabled", "ROOIEE_FCM_SERVER_KEY"),
)

VISION_NOTE = "L1 iOS mock-GPS signal degradation retained (verification/scoring.py)"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_default_flags(db: Session) -> None:
    """Idempotent lazy seed, mirroring blindbox.seed_rewards."""
    existing = set(db.scalars(select(FeatureFlag.key)))
    missing = [row for row in DEFAULT_FLAGS if row[0] not in existing]
    if not missing:
        return
    for key, enabled, description in missing:
        db.add(FeatureFlag(key=key, enabled=enabled, description=description))
    db.commit()


def list_flags(db: Session) -> list[FeatureFlag]:
    ensure_default_flags(db)
    order = {key: index for index, (key, _, _) in enumerate(DEFAULT_FLAGS)}
    rows = list(db.scalars(select(FeatureFlag)))
    return sorted(rows, key=lambda row: order.get(row.key, len(order)))


def to_item(row: FeatureFlag) -> dict:
    return {
        "key": row.key,
        "enabled": bool(row.enabled),
        "description": row.description,
    }


def set_flag(db: Session, key: str, enabled: bool) -> FeatureFlag:
    """Toggle one flag; 70004 when the key is unknown."""
    ensure_default_flags(db)
    flag = db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
    if flag is None:
        raise ApiError(70004, 404, "feature flag not found")
    flag.enabled = enabled
    flag.updated_at = _utcnow()
    db.commit()
    return flag


def dependencies(db: Session) -> dict:
    """Public health view: feature flag state x environment credentials."""
    ensure_default_flags(db)
    flags = {row.key: bool(row.enabled) for row in db.scalars(select(FeatureFlag))}
    items = []
    for name, flag_key, env_var in DEPENDENCIES:
        enabled = flags.get(flag_key, False)
        configured = bool(os.environ.get(env_var, "").strip())
        status = "ok" if (configured and enabled) else "degraded"
        reasons = []
        if not enabled:
            reasons.append("flag disabled")
        if not configured:
            reasons.append("credential not configured")
        note = "; ".join(reasons) if reasons else "credential configured and flag enabled"
        note = f"{note}; local fallback in use"
        if name == "vision":
            note = f"{note}; {VISION_NOTE}"
        if name == "posthog":
            note = f"{note}; local analytics_events sink always active"
        items.append(
            {
                "name": name,
                "configured": configured,
                "enabled": enabled,
                "status": status,
                "note": note,
            }
        )
    return {"items": items, "checked_at": _utcnow()}
