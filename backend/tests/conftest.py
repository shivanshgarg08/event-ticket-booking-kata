import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app


@pytest.fixture
def client() -> TestClient:
    """Provide a FastAPI TestClient for API tests."""
    return TestClient(app)
