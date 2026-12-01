from uuid import uuid4

from tests.conftest import auth_header

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"


def _register_body(email: str, password: str = "ROOIEE!2027!!") -> dict:
    return {"email": email, "password": password, "redirect_to": "/tasks/42"}


def _key() -> dict:
    return {"Idempotency-Key": str(uuid4())}


def test_register_login_me(client, make_user):
    account = make_user("explorer@example.com")
    response = client.get("/api/v1/auth/me", headers=account["headers"])
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["email"] == "explorer@example.com"
    assert data["status"] == "active"
    assert data["email_verified"] is True
    assert data["role"] == "user"


def test_register_returns_pending_verification(client):
    response = client.post(REGISTER_URL, json=_register_body("pending@example.com"), headers=_key())
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["user"]["status"] == "pending_verification"
    assert data["user"]["email_verified"] is False
    assert data["redirect_to"] == "/tasks/42"


def test_duplicate_email(client):
    client.post(REGISTER_URL, json=_register_body("dupe@example.com"), headers=_key())
    response = client.post(REGISTER_URL, json=_register_body("dupe@example.com"), headers=_key())
    assert response.status_code == 409
    assert response.json()["code"] == 20006


def test_wrong_password(client, make_user):
    account = make_user("wrongpwd@example.com")
    response = client.post(
        LOGIN_URL,
        json={"email": account["email"], "password": "NotTheRight!2027"},
        headers=_key(),
    )
    assert response.status_code == 401
    assert response.json()["code"] == 20005


def test_me_requires_bearer_token(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["code"] == 20001

    response = client.get("/api/v1/auth/me", headers=auth_header("garbage.token.value"))
    assert response.status_code == 401
    assert response.json()["code"] == 20001


def test_missing_idempotency_key(client):
    response = client.post(REGISTER_URL, json=_register_body("nokey@example.com"))
    assert response.status_code == 400
    assert response.json()["code"] == 10004


def test_gdpr_placeholders(client, make_user):
    account = make_user("gdpr@example.com")
    exported = client.post(
        "/api/v1/users/me/data-export", json={}, headers={**account["headers"], **_key()}
    )
    assert exported.status_code == 202
    assert exported.json()["data"]["status"] == "pending"

    deleted = client.delete(
        "/api/v1/users/me", headers={**account["headers"], **_key()}
    )
    assert deleted.status_code == 202
    assert deleted.json()["code"] == 0
