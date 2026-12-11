from fastapi.testclient import TestClient


def test_health_returns_ok(client: TestClient) -> None:
    """GET /api/health returns 200 and {'status': 'ok'}."""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_health_returns_ok(client: TestClient) -> None:
    """GET /health returns 200 and {'status': 'ok'} for Render/Docker health checks."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
