import sys
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.config import settings
from app.core.security import create_access_token, hash_password
from app.db.session import Base, get_db
from app.main import app
from app.models.user import User

test_engine = create_engine(settings.TEST_DATABASE_URL, pool_pre_ping=True)


@pytest.fixture(scope="session", autouse=True)
def setup_test_database() -> Generator[None]:
    """Create all tables in the test database before tests and drop them after."""
    Base.metadata.create_all(bind=test_engine)
    try:
        yield
    finally:
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


@pytest.fixture
def db_session() -> Generator[Session]:
    """Provide an isolated PostgreSQL session that rolls back after each test."""
    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def client(db_session: Session) -> Generator[TestClient]:
    """Provide a FastAPI TestClient with get_db overridden to use db_session."""

    def override_get_db() -> Generator[Session]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _create_auth_headers(
    db_session: Session,
    *,
    email: str,
    full_name: str,
    role: str,
) -> dict[str, str]:
    """Create a user in db_session and return Bearer auth headers."""
    user = User(
        email=email,
        full_name=full_name,
        password_hash=hash_password("StrongPass123!"),
        role=role,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    token = create_access_token(subject=str(user.id), role=user.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def user_auth_headers(db_session: Session) -> dict[str, str]:
    """Provide Bearer auth headers for a regular user."""
    return _create_auth_headers(
        db_session,
        email="regular.user@example.com",
        full_name="Regular User",
        role="user",
    )


@pytest.fixture
def admin_auth_headers(db_session: Session) -> dict[str, str]:
    """Provide Bearer auth headers for an admin user."""
    return _create_auth_headers(
        db_session,
        email="admin.user@example.com",
        full_name="Admin User",
        role="admin",
    )
