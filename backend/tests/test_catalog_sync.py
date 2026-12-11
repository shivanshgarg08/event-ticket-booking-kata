from collections.abc import Callable
from decimal import Decimal
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings


def _mock_httpx(
    monkeypatch: pytest.MonkeyPatch,
    handler: Callable[[httpx.Request], httpx.Response],
) -> None:
    """Patch both sync and async httpx transports so zero live network calls occur."""
    original_sync_send = httpx.Client.send
    original_async_send = httpx.AsyncClient.send

    def sync_send(
        self: httpx.Client,
        request: httpx.Request,
        *args: Any,
        **kwargs: Any,
    ) -> httpx.Response:
        if request.url.host == "testserver":
            return original_sync_send(self, request, *args, **kwargs)
        return handler(request)

    async def async_send(
        self: httpx.AsyncClient,
        request: httpx.Request,
        *args: Any,
        **kwargs: Any,
    ) -> httpx.Response:
        if request.url.host == "testserver":
            return await original_async_send(self, request, *args, **kwargs)
        return handler(request)

    monkeypatch.setattr(httpx.Client, "send", sync_send)
    monkeypatch.setattr(httpx.AsyncClient, "send", async_send)


def test_sync_endpoints_require_admin_rbac(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/admin/sync/movies and /events return 401 unauthenticated and 403 for users."""
    for path in ("/api/admin/sync/movies", "/api/admin/sync/events"):
        unauth_res = client.post(path)
        assert unauth_res.status_code == 401

        user_res = client.post(path, headers=user_auth_headers)
        assert user_res.status_code == 403


def test_sync_movies_missing_api_key_returns_503(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/movies returns 503 when TMDB_API_KEY is unset or empty."""
    monkeypatch.setattr(settings, "TMDB_API_KEY", "", raising=False)

    response = client.post("/api/admin/sync/movies", headers=admin_auth_headers)
    assert response.status_code == 503
    data = response.json()
    assert isinstance(data.get("detail"), str) and len(data["detail"]) > 0


def test_sync_events_missing_api_key_returns_503(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/events returns 503 when TICKETMASTER_API_KEY is unset or empty."""
    monkeypatch.setattr(settings, "TICKETMASTER_API_KEY", "", raising=False)

    response = client.post("/api/admin/sync/events", headers=admin_auth_headers)
    assert response.status_code == 503
    data = response.json()
    assert isinstance(data.get("detail"), str) and len(data["detail"]) > 0


def test_sync_movies_tmdb_persists_movies_with_inr_pricing(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/movies syncs TMDB now_playing + trailer into INR-priced movie events."""
    monkeypatch.setattr(settings, "TMDB_API_KEY", "test-tmdb-key", raising=False)

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/movie/now_playing"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": 693134,
                            "title": "Dune: Part Two",
                            "poster_path": "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
                            "release_date": "2027-05-15",
                            "vote_average": 8.4,
                        }
                    ]
                },
                request=request,
            )
        if path.endswith("/movie/693134/videos"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "site": "YouTube",
                            "type": "Trailer",
                            "key": "Way9Dexny3w",
                            "official": True,
                        }
                    ]
                },
                request=request,
            )
        raise AssertionError(f"Unexpected HTTP request: {request.url}")

    _mock_httpx(monkeypatch, handler)

    sync_res = client.post("/api/admin/sync/movies", headers=admin_auth_headers)
    assert sync_res.status_code == 200
    summary = sync_res.json()
    assert summary["source"] == "tmdb"
    assert summary["created"] == 1
    assert summary["updated"] == 0
    assert summary["skipped"] == 0
    assert summary["total_processed"] == 1

    events_res = client.get("/api/events", params={"media_type": "movie"})
    assert events_res.status_code == 200
    movies = [e for e in events_res.json() if e.get("external_id") == "693134"]
    assert len(movies) == 1
    movie = movies[0]
    assert movie["name"] == "Dune: Part Two"
    assert movie["category"] == "Movies"
    assert movie["media_type"] == "movie"
    assert movie["city"] == "Delhi NCR"
    assert movie["external_source"] == "tmdb"
    assert movie["external_id"] == "693134"
    assert "1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg" in (movie["thumbnail_url"] or "")
    assert "Way9Dexny3w" in (movie["video_url"] or "")
    assert Decimal(str(movie["ticket_price"])) >= Decimal(200)


def test_sync_movies_idempotent_upsert_preserves_seats(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Re-running TMDB sync updates metadata without duplicating rows or resetting seats."""
    monkeypatch.setattr(settings, "TMDB_API_KEY", "test-tmdb-key", raising=False)
    movie_title = "Interstellar IMAX"

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/movie/now_playing"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": 157336,
                            "title": movie_title,
                            "poster_path": "/interstellar.jpg",
                            "release_date": "2027-06-20",
                            "vote_average": 8.7,
                        }
                    ]
                },
                request=request,
            )
        if path.endswith("/movie/157336/videos"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "site": "YouTube",
                            "type": "Trailer",
                            "key": "zSWdZVtXT7E",
                            "official": True,
                        }
                    ]
                },
                request=request,
            )
        raise AssertionError(f"Unexpected HTTP request: {request.url}")

    _mock_httpx(monkeypatch, handler)

    first_sync = client.post("/api/admin/sync/movies", headers=admin_auth_headers)
    assert first_sync.status_code == 200
    assert first_sync.json()["created"] == 1

    events_res = client.get("/api/events", params={"media_type": "movie"})
    assert events_res.status_code == 200
    synced = [e for e in events_res.json() if e.get("external_id") == "157336"]
    assert len(synced) == 1
    event_id = synced[0]["id"]
    initial_seats = synced[0]["seats_available"]

    book_res = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert book_res.status_code == 201
    expected_seats = initial_seats - 2

    movie_title = "Interstellar IMAX (Re-Release)"
    second_sync = client.post("/api/admin/sync/movies", headers=admin_auth_headers)
    assert second_sync.status_code == 200
    second_summary = second_sync.json()
    assert second_summary["source"] == "tmdb"
    assert second_summary["created"] == 0
    assert second_summary["updated"] == 1
    assert second_summary["total_processed"] == 1

    after_res = client.get("/api/events", params={"media_type": "movie"})
    assert after_res.status_code == 200
    matching = [e for e in after_res.json() if e.get("external_id") == "157336"]
    assert len(matching) == 1
    assert matching[0]["name"] == "Interstellar IMAX (Re-Release)"
    assert matching[0]["seats_available"] == expected_seats


def test_sync_events_ticketmaster_persists_events_with_inr_pricing(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/events syncs Ticketmaster events with INR price normalization."""
    monkeypatch.setattr(settings, "TICKETMASTER_API_KEY", "test-tm-key", raising=False)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/discovery/v2/events.json"):
            return httpx.Response(
                200,
                json={
                    "_embedded": {
                        "events": [
                            {
                                "id": "tm-evt-901",
                                "name": "Coldplay: Music of the Spheres",
                                "dates": {"start": {"dateTime": "2027-09-10T18:30:00Z"}},
                                "images": [
                                    {"url": "https://s1.ticketm.net/coldplay.jpg", "width": 1024}
                                ],
                                "priceRanges": [{"min": 25.0, "max": 120.0, "currency": "USD"}],
                                "classifications": [{"segment": {"name": "Music"}}],
                                "_embedded": {
                                    "venues": [
                                        {
                                            "name": "JLN Stadium",
                                            "city": {"name": "Delhi NCR"},
                                        }
                                    ]
                                },
                            }
                        ]
                    }
                },
                request=request,
            )
        raise AssertionError(f"Unexpected HTTP request: {request.url}")

    _mock_httpx(monkeypatch, handler)

    sync_res = client.post("/api/admin/sync/events", headers=admin_auth_headers)
    assert sync_res.status_code == 200
    summary = sync_res.json()
    assert summary["source"] == "ticketmaster"
    assert summary["created"] == 1
    assert summary["updated"] == 0
    assert summary["skipped"] == 0
    assert summary["total_processed"] == 1

    events_res = client.get("/api/events", params={"media_type": "event"})
    assert events_res.status_code == 200
    matched = [e for e in events_res.json() if e.get("external_id") == "tm-evt-901"]
    assert len(matched) == 1
    evt = matched[0]
    assert evt["name"] == "Coldplay: Music of the Spheres"
    assert evt["external_source"] == "ticketmaster"
    assert evt["external_id"] == "tm-evt-901"
    assert evt["media_type"] == "event"
    assert evt["thumbnail_url"] == "https://s1.ticketm.net/coldplay.jpg"
    assert Decimal(str(evt["ticket_price"])) >= Decimal(200)


@pytest.mark.parametrize("failure_mode", ["http_500", "timeout"])
@pytest.mark.parametrize(
    ("endpoint", "key_attr"),
    [
        ("/api/admin/sync/movies", "TMDB_API_KEY"),
        ("/api/admin/sync/events", "TICKETMASTER_API_KEY"),
    ],
)
def test_sync_upstream_failure_returns_502_without_corrupting_db(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    endpoint: str,
    key_attr: str,
    failure_mode: str,
) -> None:
    """Upstream 500 or timeout returns 502 Bad Gateway cleanly without corrupting existing DB rows."""
    monkeypatch.setattr(settings, key_attr, "test-api-key", raising=False)

    seed_res = client.post(
        "/api/events",
        json={
            "event_code": "PRE-SYNC-SAFE",
            "name": "Existing Safe Event",
            "venue": "Safe Hall",
            "category": "Music",
            "date_time": "2027-08-01T18:00:00Z",
            "ticket_price": "500.00",
            "seats_available": 50,
        },
        headers=admin_auth_headers,
    )
    assert seed_res.status_code == 201

    def failing_handler(request: httpx.Request) -> httpx.Response:
        if failure_mode == "timeout":
            raise httpx.ReadTimeout("Upstream timed out", request=request)
        return httpx.Response(500, json={"error": "upstream down"}, request=request)

    _mock_httpx(monkeypatch, failing_handler)

    res = client.post(endpoint, headers=admin_auth_headers)
    assert res.status_code == 502

    after_res = client.get("/api/events")
    assert after_res.status_code == 200
    codes = [e["event_code"] for e in after_res.json()]
    assert "PRE-SYNC-SAFE" in codes


def test_sync_india_events_requires_admin_rbac(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/admin/sync/india-events returns 401 unauthenticated and 403 for users."""
    unauth_res = client.post("/api/admin/sync/india-events")
    assert unauth_res.status_code == 401

    user_res = client.post("/api/admin/sync/india-events", headers=user_auth_headers)
    assert user_res.status_code == 403


def test_sync_india_events_missing_api_key_returns_503(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/india-events returns 503 when SERPAPI_API_KEY is unset."""
    monkeypatch.setattr(settings, "SERPAPI_API_KEY", "", raising=False)

    response = client.post("/api/admin/sync/india-events", headers=admin_auth_headers)
    assert response.status_code == 503
    data = response.json()
    assert isinstance(data.get("detail"), str) and len(data["detail"]) > 0


def test_sync_india_events_pune_and_all_cities_deduplicates(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /api/admin/sync/india-events syncs SerpApi Google Events and deduplicates reruns."""
    monkeypatch.setattr(settings, "SERPAPI_API_KEY", "test-serpapi-key", raising=False)
    supported_cities = ("Delhi NCR", "Mumbai", "Bengaluru", "Pune", "Hyderabad")
    queried_cities: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        q = request.url.params.get("q", "")
        matched_city = next((c for c in supported_cities if c.lower() in q.lower()), "Pune")
        queried_cities.append(matched_city)
        slug = matched_city.lower().replace(" ", "-")
        return httpx.Response(
            200,
            json={
                "events_results": [
                    {
                        "title": f"Sunburn Arena {matched_city}",
                        "date": {"start_date": "Jul 25", "when": "2027-07-25T19:00:00Z"},
                        "address": [f"Main Arena, {matched_city}"],
                        "link": f"https://tickets.example.com/{slug}/sunburn-2027",
                        "thumbnail": f"https://cdn.example.com/{slug}.jpg",
                        "venue": {"name": f"{matched_city} Dome"},
                    }
                ]
            },
            request=request,
        )

    _mock_httpx(monkeypatch, handler)

    pune_res = client.post(
        "/api/admin/sync/india-events",
        params={"city": "Pune"},
        headers=admin_auth_headers,
    )
    assert pune_res.status_code == 200
    summary = pune_res.json()
    assert summary["source"] == "serpapi_google_events"
    assert summary["created"] == 1
    assert summary["updated"] == 0
    assert summary["skipped"] == 0
    assert summary["total_processed"] == 1

    events_res = client.get("/api/events", params={"city": "Pune"})
    assert events_res.status_code == 200
    pune_events = events_res.json()
    assert len(pune_events) == 1
    evt = pune_events[0]
    assert evt["booking_mode"] == "external"
    assert evt["external_source"] == "serpapi_google_events"
    assert evt["external_ticket_url"] == "https://tickets.example.com/pune/sunburn-2027"
    assert evt["last_synced_at"] is not None

    rerun_res = client.post(
        "/api/admin/sync/india-events",
        params={"city": "Pune"},
        headers=admin_auth_headers,
    )
    assert rerun_res.status_code == 200
    rerun_summary = rerun_res.json()
    assert rerun_summary["source"] == "serpapi_google_events"
    assert rerun_summary["created"] == 0
    assert rerun_summary["updated"] == 1
    assert rerun_summary["total_processed"] == 1

    dedup_events_res = client.get("/api/events", params={"city": "Pune"})
    assert dedup_events_res.status_code == 200
    assert len(dedup_events_res.json()) == 1

    queried_cities.clear()
    all_res = client.post(
        "/api/admin/sync/india-events",
        params={"city": "all"},
        headers=admin_auth_headers,
    )
    assert all_res.status_code == 200
    all_summary = all_res.json()
    assert all_summary["source"] == "serpapi_google_events"
    assert all_summary["total_processed"] == 5
    assert set(queried_cities) == set(supported_cities)

    all_events_res = client.get("/api/events")
    assert all_events_res.status_code == 200
    assert {e["city"] for e in all_events_res.json()} == set(supported_cities)


@pytest.mark.parametrize("failure_mode", ["http_500", "timeout"])
def test_sync_india_events_upstream_failure_returns_502(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    failure_mode: str,
) -> None:
    """Upstream 500 or ReadTimeout on India events sync returns 502 without corrupting DB."""
    monkeypatch.setattr(settings, "SERPAPI_API_KEY", "test-serpapi-key", raising=False)

    seed_res = client.post(
        "/api/events",
        json={
            "event_code": "PRE-INDIA-SAFE",
            "name": "Existing India Event",
            "venue": "Safe Arena",
            "category": "Music",
            "date_time": "2027-08-01T18:00:00Z",
            "ticket_price": "500.00",
            "seats_available": 50,
        },
        headers=admin_auth_headers,
    )
    assert seed_res.status_code == 201

    def failing_handler(request: httpx.Request) -> httpx.Response:
        if failure_mode == "timeout":
            raise httpx.ReadTimeout("Upstream timed out", request=request)
        return httpx.Response(500, json={"error": "upstream down"}, request=request)

    _mock_httpx(monkeypatch, failing_handler)

    res = client.post("/api/admin/sync/india-events", headers=admin_auth_headers)
    assert res.status_code == 502

    after_res = client.get("/api/events")
    assert after_res.status_code == 200
    assert "PRE-INDIA-SAFE" in [e["event_code"] for e in after_res.json()]
