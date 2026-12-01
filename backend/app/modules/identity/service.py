"""Identity business logic — no HTTP concerns."""

import os
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from app.models.user import User, UserStatus
from app.modules.events import service as events_service
from app.modules.notification import service as notification_service
from app.modules.tracking import service as tracking_service
from app.schemas.user import LoginRequest, RegisterRequest


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _after_registration(db: Session, user: User, utm_session_id: str | None) -> None:
    """Best-effort W6 side effects; a failure never breaks signup.

    Each step commits on its own so a degraded notification/analytics sink
    cannot roll back the (already committed) user row.
    """
    if utm_session_id:
        try:
            tracking_service.link_session_to_user(db, utm_session_id, user.id)
        except Exception:  # noqa: BLE001 - attribution is best-effort
            db.rollback()
    try:
        events_service.emit_register_completed(db, user.id, utm_session_id)
    except Exception:  # noqa: BLE001 - analytics must not block signup
        db.rollback()
    try:
        notification_service.enqueue_notification(
            db,
            channel="email",
            template="welcome",
            recipient=user.email,
            payload={"user_id": user.id},
        )
    except Exception:  # noqa: BLE001 - outbox must not block signup
        db.rollback()


def register(db: Session, payload: RegisterRequest) -> User:
    email = _normalize_email(payload.email)
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise ApiError(20006, 409, "email already registered")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        status=UserStatus.pending_verification,
        utm_session_id=payload.utm_session_id,
    )
    # Local preview only: the skeleton has no mail delivery (SendGrid is a P0
    # account still pending), so registration would otherwise be unusable.
    # Opt-in via an explicit process env var set by start.sh — never set in
    # production or in the pytest process, so the frozen contract/tests stay
    # untouched (registered users remain pending_verification by default).
    if os.environ.get("ROOIEE_LOCAL_AUTO_VERIFY") == "1":
        user.email_verified_at = datetime.now(timezone.utc)
        user.status = UserStatus.active
    db.add(user)
    db.commit()
    # W6: utm backfill + attribution closure + welcome outbox (all best-effort).
    _after_registration(db, user, payload.utm_session_id)
    # TODO(Sprint1+): Celery send_verification_email + Redis 60s cooldown.
    return user


def verify_email(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise ApiError(20001, 401, "invalid verification token")
    if user.email_verified_at is None:
        user.email_verified_at = datetime.now(timezone.utc)
        user.status = UserStatus.active
        user.version += 1
        db.commit()
    return user


def login(db: Session, payload: LoginRequest) -> tuple[User, str, str]:
    user = db.scalar(select(User).where(User.email == _normalize_email(payload.email)))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise ApiError(20005, 401, "invalid email or password")
    if user.status == UserStatus.anonymized or user.deleted_at is not None:
        raise ApiError(20001, 401, "account unavailable")
    if not user.email_verified:
        raise ApiError(20003, 403, "email not verified")

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    return user, create_access_token(user), create_refresh_token()
