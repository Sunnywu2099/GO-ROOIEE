"""Auth / user schemas (01 §2.1)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.user import UserRole, UserStatus

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class RegisterRequest(BaseModel):
    email: str = Field(pattern=EMAIL_PATTERN)
    password: str = Field(min_length=12, description="bcrypt cost12 on storage")
    redirect_to: str = Field(description="login-wall resume path, echoed verbatim")
    utm_session_id: str | None = None


class VerifyEmailRequest(BaseModel):
    token: str


class LoginRequest(BaseModel):
    email: str = Field(pattern=EMAIL_PATTERN)
    password: str
    redirect_to: str | None = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    display_name: str | None = None
    status: UserStatus
    role: UserRole
    email_verified: bool
    registration_country: str | None = None
    created_at: datetime


class RegisterData(BaseModel):
    user: UserResponse
    redirect_to: str


class LoginData(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int
    user: UserResponse
    redirect_to: str | None = None
