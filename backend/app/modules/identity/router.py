"""Routes: /api/v1/auth/* and GDPR placeholders (01 §2.1)."""

from uuid import uuid4

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_request_id
from app.core.errors import ok
from app.core.security import CurrentUser, decode_email_verification_token
from app.db import get_db
from app.models.user import User
from app.modules.identity import service
from app.schemas.user import (
    LoginData,
    LoginRequest,
    RegisterData,
    RegisterRequest,
    UserResponse,
    VerifyEmailRequest,
)

router = APIRouter(tags=["auth"])


def _user_out(user: User) -> dict:
    return UserResponse.model_validate(user).model_dump(mode="json")


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    user = service.register(db, payload)
    return ok(
        RegisterData(user=UserResponse.model_validate(user), redirect_to=payload.redirect_to).model_dump(
            mode="json"
        ),
        "created",
    )


@router.post("/auth/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)) -> dict:
    user_id = decode_email_verification_token(payload.token)
    user = service.verify_email(db, user_id)
    return ok({"user": _user_out(user)}, "verified")


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    user, access_token, refresh_token = service.login(db, payload)
    data = LoginData(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=900,
        user=UserResponse.model_validate(user),
        redirect_to=payload.redirect_to,
    )
    return ok(data.model_dump(mode="json"))


@router.get("/auth/me")
def me(current_user: CurrentUser, request_id: str = Depends(get_request_id)) -> dict:
    return ok(_user_out(current_user))


@router.post("/users/me/data-export", status_code=status.HTTP_202_ACCEPTED)
def data_export(current_user: CurrentUser) -> dict:
    # TODO(Sprint1+): Celery generate_export -> signed download link; 30d receipt.
    return ok(
        {"export_job_id": f"exp_{uuid4().hex}", "status": "pending", "user_id": current_user.id},
        "accepted",
    )


@router.delete("/users/me", status_code=status.HTTP_202_ACCEPTED)
def delete_me(current_user: CurrentUser) -> dict:
    # TODO(Sprint1+): A-5 — cancel tasks, reverse frozen points, anonymize PII,
    # blacklist jti, async receipt within 30 days. No physical delete.
    return ok({"status": "accepted", "user_id": current_user.id}, "deletion accepted")
