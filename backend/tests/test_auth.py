import pytest
from fastapi.testclient import TestClient


def _register_user(
    client: TestClient,
    email: str = "alice@example.com",
    full_name: str = "Alice Example",
    password: str = "StrongPass123!",
):
    """Helper to send a user registration request."""
    return client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "password": password,
        },
    )


def test_register_user_success(client: TestClient) -> None:
    """POST /api/auth/register returns 201 with user profile and no password fields."""
    response = _register_user(client)

    assert response.status_code == 201
    data = response.json()
    assert "id" in data
    assert data["email"] == "alice@example.com"
    assert data["full_name"] == "Alice Example"
    assert data["role"] == "user"
    assert "password" not in data
    assert "password_hash" not in data


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    """POST /api/auth/register with an existing email returns 409 Conflict."""
    first_response = _register_user(client)
    assert first_response.status_code == 201

    duplicate_response = _register_user(client)
    assert duplicate_response.status_code == 409
    data = duplicate_response.json()
    assert isinstance(data.get("detail"), str)
    assert len(data["detail"]) > 0


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("not-an-email", "StrongPass123!"),
        ("bob@example.com", "short"),
    ],
)
def test_register_invalid_payload_returns_422(
    client: TestClient,
    email: str,
    password: str,
) -> None:
    """POST /api/auth/register rejects invalid email or password < 8 chars with 422."""
    response = _register_user(client, email=email, password=password)
    assert response.status_code == 422


def test_login_success_returns_bearer_token(client: TestClient) -> None:
    """POST /api/auth/login with valid credentials returns 200 and a bearer token."""
    register_response = _register_user(client)
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/auth/login",
        json={
            "email": "alice@example.com",
            "password": "StrongPass123!",
        },
    )

    assert login_response.status_code == 200
    data = login_response.json()
    assert isinstance(data.get("access_token"), str)
    assert len(data["access_token"]) > 0
    assert data["token_type"] == "bearer"


def test_login_wrong_password_returns_401(client: TestClient) -> None:
    """POST /api/auth/login with wrong password returns 401."""
    register_response = _register_user(client)
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/auth/login",
        json={
            "email": "alice@example.com",
            "password": "WrongPassword123!",
        },
    )

    assert login_response.status_code == 401


def test_login_unregistered_email_returns_401(client: TestClient) -> None:
    """POST /api/auth/login with an unregistered email returns 401."""
    login_response = client.post(
        "/api/auth/login",
        json={
            "email": "nobody@example.com",
            "password": "StrongPass123!",
        },
    )

    assert login_response.status_code == 401


def test_get_me_valid_token_returns_200(client: TestClient) -> None:
    """GET /api/auth/me with a valid Bearer token returns 200 and user details."""
    register_response = _register_user(client)
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/auth/login",
        json={
            "email": "alice@example.com",
            "password": "StrongPass123!",
        },
    )
    assert login_response.status_code == 200
    token = login_response.json()["access_token"]

    me_response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert me_response.status_code == 200
    data = me_response.json()
    assert data["email"] == "alice@example.com"
    assert data["full_name"] == "Alice Example"
    assert data["role"] == "user"


def test_get_me_missing_token_returns_401(client: TestClient) -> None:
    """GET /api/auth/me without an Authorization header returns 401."""
    response = client.get("/api/auth/me")
    assert response.status_code == 401


def test_get_me_invalid_token_returns_401(client: TestClient) -> None:
    """GET /api/auth/me with an invalid Bearer token returns 401."""
    response = client.get(
        "/api/auth/me",
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert response.status_code == 401
