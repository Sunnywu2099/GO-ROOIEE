"""notification outbox service (W6 §3).

`enqueue_notification` is a hard reliability boundary: it NEVER raises to the
caller. With no configured third-party account (the W6 default) or when an
adapter stub fails, the message is persisted as `degraded` / `local` and the
main business transaction continues. Callers additionally wrap it in
try/except so even a patched-out function cannot break the chain.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from math import ceil
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import Pagination
from app.models.notification import (
    NotificationChannel,
    NotificationOutbox,
    NotificationStatus,
)

NOTIFICATION_PROVIDER_ENV = "ROOIEE_NOTIFICATION_PROVIDER"
SENDGRID_KEY_ENV = "ROOIEE_SENDGRID_API_KEY"
FCM_KEY_ENV = "ROOIEE_FCM_SERVER_KEY"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _send_via_sendgrid(
    *, recipient: str, template: str, payload: dict[str, Any]
) -> None:
    """SendGrid adapter reserve. Real HTTP call lands once the account is ready."""
    if not os.environ.get(SENDGRID_KEY_ENV):
        raise RuntimeError(f"{SENDGRID_KEY_ENV} is not configured")
    raise NotImplementedError("SendGrid adapter reserved for W6 local degradation")


def _send_via_fcm(
    *, recipient: str, template: str, payload: dict[str, Any]
) -> None:
    """FCM adapter reserve. Real push call lands once the account is ready."""
    if not os.environ.get(FCM_KEY_ENV):
        raise RuntimeError(f"{FCM_KEY_ENV} is not configured")
    raise NotImplementedError("FCM adapter reserved for W6 local degradation")


def _safe_channel(channel: str) -> NotificationChannel:
    try:
        return NotificationChannel(channel)
    except (ValueError, TypeError):
        # Never fail the caller on a bad channel; the admin API validates first.
        return NotificationChannel.email


def enqueue_notification(
    db: Session,
    channel: str,
    template: str,
    recipient: str,
    payload: dict[str, Any] | None,
) -> NotificationOutbox:
    """Best-effort outbox insert; all failures degrade to local, never raise."""
    provider_name = os.environ.get(NOTIFICATION_PROVIDER_ENV, "local").strip().lower()
    status = NotificationStatus.degraded
    provider = "local"
    error: str | None = None
    attempted = 0
    try:
        safe_payload = dict(payload or {})
    except (TypeError, ValueError):
        safe_payload = {}

    try:
        if provider_name == "sendgrid" and channel == NotificationChannel.email.value:
            attempted = 1
            _send_via_sendgrid(
                recipient=recipient, template=template, payload=safe_payload
            )
            status, provider = NotificationStatus.sent, "sendgrid"
        elif provider_name == "fcm" and channel == NotificationChannel.push.value:
            attempted = 1
            _send_via_fcm(
                recipient=recipient, template=template, payload=safe_payload
            )
            status, provider = NotificationStatus.sent, "fcm"
        else:
            error = f"provider '{provider_name}' not configured; degraded to local"
    except Exception as exc:  # noqa: BLE001 - third-party failures are non-fatal
        status, provider = NotificationStatus.degraded, "local"
        error = f"provider dispatch failed: {exc}"[:500]

    row = NotificationOutbox(
        channel=_safe_channel(channel),
        template=template,
        recipient=recipient,
        payload=safe_payload,
        status=status,
        provider=provider,
        attempt_count=attempted,
        error=error,
        sent_at=_utcnow() if status == NotificationStatus.sent else None,
    )
    try:
        db.add(row)
        db.commit()
    except Exception as exc:  # noqa: BLE001 - outbox must not poison the session
        db.rollback()
        row.status = NotificationStatus.degraded
        row.provider = "local"
        row.error = f"outbox write failed: {exc}"[:500]
    return row


def list_notifications(
    db: Session,
    page: Pagination,
    *,
    status: str | None = None,
    channel: str | None = None,
) -> tuple[list[NotificationOutbox], int]:
    stmt = select(NotificationOutbox)
    if status in {item.value for item in NotificationStatus}:
        stmt = stmt.where(NotificationOutbox.status == NotificationStatus(status))
    if channel in {item.value for item in NotificationChannel}:
        stmt = stmt.where(NotificationOutbox.channel == NotificationChannel(channel))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(NotificationOutbox.id.desc())
            .limit(page.pageSize)
            .offset(page.offset)
        )
    )
    return rows, total


def to_item(row: NotificationOutbox) -> dict:
    """Serialize one outbox row."""
    channel = row.channel
    status = row.status
    return {
        "id": row.id,
        "channel": channel.value if isinstance(channel, NotificationChannel) else channel,
        "template": row.template,
        "recipient": row.recipient,
        "payload": row.payload or {},
        "status": status.value if isinstance(status, NotificationStatus) else status,
        "provider": row.provider,
        "attempt_count": row.attempt_count,
        "error": row.error,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "sent_at": row.sent_at,
    }


def page_meta(page: Pagination, total: int) -> dict:
    return {
        "page": page.page,
        "pageSize": page.pageSize,
        "total": total,
        "totalPages": ceil(total / page.pageSize) if total else 0,
    }
