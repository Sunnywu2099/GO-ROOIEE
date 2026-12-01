"""Per-test SQLite in-memory DB + dependency override; no external services."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.idempotency import clear_idempotency_store
from app.core.security import create_access_token, create_email_verification_token
from app.db import get_db
from app.main import app
from app.models import Base, User


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as session:
        yield session
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture()
def client(db_session):
    def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    clear_idempotency_store()
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    clear_idempotency_store()


@pytest.fixture()
def new_key():
    return lambda: str(uuid4())


@pytest.fixture()
def make_user(client, db_session):
    """Register -> verify email -> login; returns token headers and the ORM user."""

    def _make(email: str, password: str = "ROOIEE!2027!!") -> dict:
        register = client.post(
            "/api/v1/auth/register",
            json={"email": email, "password": password, "redirect_to": "/tasks/42"},
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert register.status_code == 201, register.text

        user = db_session.query(User).filter(User.email == email.lower()).one()
        verify = client.post(
            "/api/v1/auth/verify-email",
            json={"token": create_email_verification_token(user.id)},
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert verify.status_code == 200, verify.text

        login = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert login.status_code == 200, login.text
        token = login.json()["data"]["access_token"]
        return {
            "id": user.id,
            "email": user.email,
            "password": password,
            "token": token,
            "headers": {"Authorization": f"Bearer {token}"},
            "user": user,
        }

    return _make


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def admin_headers(db_session, user: User) -> dict:
    from app.models.user import UserRole

    user.role = UserRole.admin
    db_session.commit()
    return auth_header(create_access_token(user))
