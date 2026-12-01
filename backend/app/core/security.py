"""bcrypt hashing, HS256 JWT (Sprint1 skeleton), and get_current_user.

Production TODO (frozen baseline §5.2 / §0.2): switch access tokens to RS256
with a private key in Secrets Manager, store refresh tokens in Redis with
rotation, and blacklist jti on logout/GDPR.
"""

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, Request
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.config import settings
from app.core.errors import ApiError
from app.db import get_db
from app.models.user import User, UserStatus

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return pwd_context.using(bcrypt__rounds=settings.bcrypt_rounds).hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(plain, hashed)
    except Exception:
        return False


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def create_access_token(user: User) -> str:
    now = _utcnow()
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=settings.access_token_ttl_seconds)).timestamp()),
        "jti": uuid.uuid4().hex,
        "ver": user.version,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise ApiError(20001, 401, "invalid or expired token") from exc


def create_refresh_token() -> str:
    # Opaque; Redis persistence + rotation is a production TODO.
    return "rt_" + secrets.token_urlsafe(32)


def create_email_verification_token(user_id: int) -> str:
    now = _utcnow()
    payload = {
        "sub": str(user_id),
        "purpose": "verify_email",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=24)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_email_verification_token(token: str) -> int:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise ApiError(20001, 401, "invalid verification token") from exc
    if payload.get("purpose") != "verify_email":
        raise ApiError(20001, 401, "invalid verification token")
    return int(payload["sub"])


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise ApiError(20001, 401, "missing bearer token")

    payload = decode_access_token(token)
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ApiError(20001, 401, "invalid token subject") from exc

    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None or user.status == UserStatus.anonymized:
        raise ApiError(20001, 401, "account unavailable")
    if user.status == UserStatus.suspended:
        raise ApiError(20002, 403, "account suspended")
    return user


def get_optional_current_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    """Public endpoints (task square/detail) may still read the caller's role."""
    if not request.headers.get("Authorization"):
        return None
    return get_current_user(request, db)


CurrentUser = Annotated[User, Depends(get_current_user)]
