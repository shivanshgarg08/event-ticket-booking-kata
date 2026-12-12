import concurrent.futures
import threading
import uuid
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.main import app
from app.models.event import Event
from app.models.user import User
from tests.conftest import test_engine


def _event_payload(**overrides: Any) -> dict[str, Any]:
    """Build a valid event creation payload using DATABASE_DESIGN.md fields."""
    payload: dict[str, Any] = {
        "event_code": f"EVT-{uuid.uuid4().hex[:8].upper()}",
        "name": "Summer Jazz Night",
        "venue": "Blue Note Hall",
        "category": "Music",
        "date_time": "2027-06-15T19:00:00Z",
        "ticket_price": "49.99",
        "seats_available": 100,
    }
    payload.update(overrides)
    return payload


def _create_event(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    **overrides: Any,
) -> dict[str, Any]:
    """Create an event via POST /api/events and assert 201."""
    response = client.post(
        "/api/events",
        json=_event_payload(**overrides),
        headers=admin_auth_headers,
    )
    assert response.status_code == 201
    return response.json()


def test_create_event_as_admin_returns_201(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events by an admin creates an event and returns 201 with UUID id."""
    payload = _event_payload(event_code="JAZZ-2027")
    response = client.post(
        "/api/events",
        json=payload,
        headers=admin_auth_headers,
    )

    assert response.status_code == 201
    data = response.json()
    parsed_id = uuid.UUID(data["id"])
    assert str(parsed_id) == data["id"]
    assert data["event_code"] == "JAZZ-2027"
    assert data["name"] == payload["name"]
    assert data["venue"] == payload["venue"]
    assert data["category"] == payload["category"]
    assert data["seats_available"] == 100
    assert Decimal(str(data["ticket_price"])) == Decimal("49.99")
    assert "date_time" in data


def test_create_event_duplicate_code_returns_409(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events with a duplicate event_code returns 409 Conflict."""
    _create_event(client, admin_auth_headers, event_code="DUP-2027")

    duplicate_response = client.post(
        "/api/events",
        json=_event_payload(event_code="DUP-2027"),
        headers=admin_auth_headers,
    )
    assert duplicate_response.status_code == 409


def test_create_event_as_regular_user_returns_403(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/events by a regular user returns 403 Forbidden."""
    response = client.post(
        "/api/events",
        json=_event_payload(),
        headers=user_auth_headers,
    )
    assert response.status_code == 403


def test_create_event_unauthenticated_returns_401(client: TestClient) -> None:
    """POST /api/events without authentication returns 401 Unauthorized."""
    response = client.post("/api/events", json=_event_payload())
    assert response.status_code == 401


@pytest.mark.parametrize(
    "invalid_override",
    [
        {"seats_available": -1},
        {"ticket_price": "-5.00"},
    ],
)
def test_create_event_invalid_payload_returns_422(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    invalid_override: dict[str, Any],
) -> None:
    """POST /api/events rejects negative seats_available or ticket_price with 422."""
    response = client.post(
        "/api/events",
        json=_event_payload(**invalid_override),
        headers=admin_auth_headers,
    )
    assert response.status_code == 422


def test_list_events_public_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events publicly lists created events with 200."""
    first = _create_event(client, admin_auth_headers, event_code="PUB-001")
    second = _create_event(client, admin_auth_headers, event_code="PUB-002")

    response = client.get("/api/events")
    assert response.status_code == 200
    items = response.json()
    returned_codes = {item["event_code"] for item in items}
    assert first["event_code"] in returned_codes
    assert second["event_code"] in returned_codes


def test_list_events_multi_filter_search(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events supports search, category, date range, and price range filters."""
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-JAZZ",
        name="Midnight Jazz Gala",
        venue="Blue Note Hall",
        category="Music",
        date_time="2027-06-15T19:00:00Z",
        ticket_price="50.00",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-TECH",
        name="Python Summit",
        venue="Convention Center",
        category="Tech",
        date_time="2027-07-20T10:00:00Z",
        ticket_price="150.00",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-ROCK",
        name="Indie Rock Fest",
        venue="Sunset Arena",
        category="Music",
        date_time="2027-08-10T20:00:00Z",
        ticket_price="90.00",
    )

    # Search by name (case-insensitive)
    res_name = client.get("/api/events", params={"search": "jazz"})
    assert res_name.status_code == 200
    assert [e["event_code"] for e in res_name.json()] == ["FLT-JAZZ"]

    # Search by venue (case-insensitive)
    res_venue = client.get("/api/events", params={"search": "convention"})
    assert res_venue.status_code == 200
    assert [e["event_code"] for e in res_venue.json()] == ["FLT-TECH"]

    # Filter by category
    res_cat = client.get("/api/events", params={"category": "music"})
    assert res_cat.status_code == 200
    assert {e["event_code"] for e in res_cat.json()} == {"FLT-JAZZ", "FLT-ROCK"}

    # Filter by date range
    res_date = client.get(
        "/api/events",
        params={
            "date_from": "2027-07-01T00:00:00Z",
            "date_to": "2027-07-31T23:59:59Z",
        },
    )
    assert res_date.status_code == 200
    assert [e["event_code"] for e in res_date.json()] == ["FLT-TECH"]

    # Filter by price range
    res_price = client.get(
        "/api/events",
        params={"min_price": "60.00", "max_price": "120.00"},
    )
    assert res_price.status_code == 200
    assert [e["event_code"] for e in res_price.json()] == ["FLT-ROCK"]

    # Combined filters
    res_combined = client.get(
        "/api/events",
        params={
            "search": "arena",
            "category": "Music",
            "date_from": "2027-08-01T00:00:00Z",
            "date_to": "2027-08-31T23:59:59Z",
            "min_price": "80.00",
            "max_price": "100.00",
        },
    )
    assert res_combined.status_code == 200
    assert [e["event_code"] for e in res_combined.json()] == ["FLT-ROCK"]


def test_get_event_by_id_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/{event_id} returns 200 with full event details."""
    created = _create_event(client, admin_auth_headers, event_code="GET-001")

    response = client.get(f"/api/events/{created['id']}")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == created["id"]
    assert data["event_code"] == "GET-001"
    assert data["name"] == created["name"]


def test_get_event_nonexistent_returns_404(client: TestClient) -> None:
    """GET /api/events/{event_id} with unknown UUID returns 404."""
    response = client.get(f"/api/events/{uuid.uuid4()}")
    assert response.status_code == 404


def test_update_event_as_admin_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """PUT /api/events/{event_id} by an admin updates fields and returns 200."""
    created = _create_event(client, admin_auth_headers, event_code="UPD-001")

    update_payload = {
        "event_code": "UPD-001",
        "name": "Updated Jazz Night",
        "venue": "Grand Symphony Hall",
        "category": "Music",
        "date_time": "2027-06-16T20:00:00Z",
        "ticket_price": "75.50",
        "seats_available": 150,
    }
    response = client.put(
        f"/api/events/{created['id']}",
        json=update_payload,
        headers=admin_auth_headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "Updated Jazz Night"
    assert data["venue"] == "Grand Symphony Hall"
    assert data["seats_available"] == 150
    assert Decimal(str(data["ticket_price"])) == Decimal("75.50")


def test_update_event_as_regular_user_returns_403(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """PUT /api/events/{event_id} by a regular user returns 403 Forbidden."""
    created = _create_event(client, admin_auth_headers, event_code="UPD-403")

    response = client.put(
        f"/api/events/{created['id']}",
        json=_event_payload(event_code="UPD-403", name="Hacked"),
        headers=user_auth_headers,
    )
    assert response.status_code == 403


def test_update_event_nonexistent_returns_404(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """PUT /api/events/{event_id} for an unknown UUID returns 404."""
    response = client.put(
        f"/api/events/{uuid.uuid4()}",
        json=_event_payload(),
        headers=admin_auth_headers,
    )
    assert response.status_code == 404


def test_delete_event_as_regular_user_returns_403(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """DELETE /api/events/{event_id} by a regular user returns 403 Forbidden."""
    created = _create_event(client, admin_auth_headers, event_code="DEL-403")

    response = client.delete(
        f"/api/events/{created['id']}",
        headers=user_auth_headers,
    )
    assert response.status_code == 403


def test_delete_event_as_admin_returns_204_and_subsequent_get_returns_404(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """DELETE /api/events/{event_id} by an admin returns 204 and removes the event."""
    created = _create_event(client, admin_auth_headers, event_code="DEL-204")

    delete_response = client.delete(
        f"/api/events/{created['id']}",
        headers=admin_auth_headers,
    )
    assert delete_response.status_code == 204

    get_response = client.get(f"/api/events/{created['id']}")
    assert get_response.status_code == 404


def test_create_event_with_media_fields_and_defaults(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events persists optional media fields and defaults them when omitted."""
    movie_payload = _event_payload(
        event_code="MOV-001",
        thumbnail_url="https://example.com/poster.jpg",
        video_url="https://example.com/trailer.mp4",
        media_type="movie",
    )
    movie_res = client.post(
        "/api/events",
        json=movie_payload,
        headers=admin_auth_headers,
    )
    assert movie_res.status_code == 201
    movie_data = movie_res.json()
    assert movie_data["thumbnail_url"] == "https://example.com/poster.jpg"
    assert movie_data["video_url"] == "https://example.com/trailer.mp4"
    assert movie_data["media_type"] == "movie"

    fetched = client.get(f"/api/events/{movie_data['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["thumbnail_url"] == "https://example.com/poster.jpg"
    assert fetched.json()["video_url"] == "https://example.com/trailer.mp4"
    assert fetched.json()["media_type"] == "movie"

    event_type_res = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-TYP", media_type="event"),
        headers=admin_auth_headers,
    )
    assert event_type_res.status_code == 201
    assert event_type_res.json()["media_type"] == "event"

    default_res = client.post(
        "/api/events",
        json=_event_payload(event_code="DEF-001"),
        headers=admin_auth_headers,
    )
    assert default_res.status_code == 201
    default_data = default_res.json()
    assert default_data["thumbnail_url"] is None
    assert default_data["video_url"] is None
    assert default_data["media_type"] == "event"


@pytest.mark.parametrize(
    "invalid_media_override",
    [
        {"thumbnail_url": "not-a-url"},
        {"thumbnail_url": "javascript:alert(1)"},
        {"video_url": "not-a-url"},
        {"video_url": "javascript:alert(1)"},
        {"media_type": "podcast"},
    ],
)
def test_create_event_invalid_media_fields_returns_422(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    invalid_media_override: dict[str, Any],
) -> None:
    """POST /api/events rejects invalid URL schemes or invalid media_type with 422."""
    response = client.post(
        "/api/events",
        json=_event_payload(**invalid_media_override),
        headers=admin_auth_headers,
    )
    assert response.status_code == 422


def test_update_event_media_fields_as_admin_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """PUT /api/events/{event_id} updates thumbnail_url and video_url and returns 200."""
    created = _create_event(client, admin_auth_headers, event_code="UPD-MED")

    update_payload = _event_payload(
        event_code="UPD-MED",
        thumbnail_url="https://cdn.example.com/updated-thumb.png",
        video_url="https://cdn.example.com/updated-video.mp4",
    )
    response = client.put(
        f"/api/events/{created['id']}",
        json=update_payload,
        headers=admin_auth_headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["thumbnail_url"] == "https://cdn.example.com/updated-thumb.png"
    assert data["video_url"] == "https://cdn.example.com/updated-video.mp4"


def test_create_event_with_city_and_featured_returns_201(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events persists city, is_featured, and media_type and defaults is_featured=False."""
    payload = _event_payload(
        event_code="DEL-MOV-001",
        name="Dune IMAX",
        venue="PVR Priya",
        category="Movies",
        city="Delhi NCR",
        is_featured=True,
        media_type="movie",
    )
    response = client.post(
        "/api/events",
        json=payload,
        headers=admin_auth_headers,
    )
    assert response.status_code == 201
    data = response.json()
    assert data["city"] == "Delhi NCR"
    assert data["is_featured"] is True
    assert data["media_type"] == "movie"

    fetched = client.get(f"/api/events/{data['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["city"] == "Delhi NCR"
    assert fetched.json()["is_featured"] is True
    assert fetched.json()["media_type"] == "movie"

    default_res = client.post(
        "/api/events",
        json=_event_payload(event_code="DEF-FEAT-001"),
        headers=admin_auth_headers,
    )
    assert default_res.status_code == 201
    assert default_res.json()["is_featured"] is False


def test_list_events_filter_by_city_media_type_and_featured(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events filters accurately by city, media_type, and featured."""
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-DEL-MOV",
        name="Delhi Featured Movie",
        category="Movies",
        city="Delhi NCR",
        media_type="movie",
        is_featured=True,
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-DEL-EVT",
        name="Delhi Concert",
        category="Music",
        city="Delhi NCR",
        media_type="event",
        is_featured=False,
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="FLT-MUM-MOV",
        name="Mumbai Movie",
        category="Movies",
        city="Mumbai",
        media_type="movie",
        is_featured=False,
    )

    res_city = client.get("/api/events?city=Delhi+NCR")
    assert res_city.status_code == 200
    assert {e["event_code"] for e in res_city.json()} == {"FLT-DEL-MOV", "FLT-DEL-EVT"}

    res_media = client.get("/api/events", params={"media_type": "movie"})
    assert res_media.status_code == 200
    assert {e["event_code"] for e in res_media.json()} == {"FLT-DEL-MOV", "FLT-MUM-MOV"}

    res_featured = client.get("/api/events", params={"featured": "true"})
    assert res_featured.status_code == 200
    assert [e["event_code"] for e in res_featured.json()] == ["FLT-DEL-MOV"]


def test_create_event_with_booking_mode_and_external_metadata(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events persists booking_mode, external_ticket_url, and organizer_name."""
    payload = _event_payload(
        event_code="EXT-001",
        booking_mode="external",
        external_ticket_url="https://example.com/tickets/123",
        organizer_name="Auro Live",
    )
    response = client.post("/api/events", json=payload, headers=admin_auth_headers)
    assert response.status_code == 201
    data = response.json()
    assert data["booking_mode"] == "external"
    assert data["external_ticket_url"] == "https://example.com/tickets/123"
    assert data["organizer_name"] == "Auro Live"

    fetched = client.get(f"/api/events/{data['id']}")
    assert fetched.status_code == 200
    fetched_data = fetched.json()
    assert fetched_data["booking_mode"] == "external"
    assert fetched_data["external_ticket_url"] == "https://example.com/tickets/123"
    assert fetched_data["organizer_name"] == "Auro Live"

    default_res = client.post(
        "/api/events",
        json=_event_payload(event_code="INT-DEF-001"),
        headers=admin_auth_headers,
    )
    assert default_res.status_code == 201
    default_data = default_res.json()
    assert default_data["booking_mode"] == "internal"
    assert default_data["external_ticket_url"] is None
    assert default_data["organizer_name"] is None


@pytest.mark.parametrize(
    "invalid_override",
    [
        {"external_ticket_url": "javascript:alert(1)"},
        {"external_ticket_url": "not-a-url"},
        {"booking_mode": "partner"},
    ],
)
def test_create_event_invalid_booking_mode_or_external_url_returns_422(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    invalid_override: dict[str, Any],
) -> None:
    """POST /api/events rejects invalid external_ticket_url or booking_mode with 422."""
    response = client.post(
        "/api/events",
        json=_event_payload(**invalid_override),
        headers=admin_auth_headers,
    )
    assert response.status_code == 422


def test_list_events_sorting_and_pagination(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events supports sort_by (price_asc, price_desc, date_asc) and limit/offset."""
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRT-100",
        ticket_price="100.00",
        date_time="2027-09-01T18:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRT-400",
        ticket_price="400.00",
        date_time="2027-06-01T18:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRT-200",
        ticket_price="200.00",
        date_time="2027-08-01T18:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRT-300",
        ticket_price="300.00",
        date_time="2027-07-01T18:00:00Z",
    )

    res_price_asc = client.get("/api/events", params={"sort_by": "price_asc"})
    assert res_price_asc.status_code == 200
    assert [e["event_code"] for e in res_price_asc.json()] == [
        "SRT-100",
        "SRT-200",
        "SRT-300",
        "SRT-400",
    ]

    res_price_desc = client.get("/api/events", params={"sort_by": "price_desc"})
    assert res_price_desc.status_code == 200
    assert [e["event_code"] for e in res_price_desc.json()] == [
        "SRT-400",
        "SRT-300",
        "SRT-200",
        "SRT-100",
    ]

    res_date_asc = client.get("/api/events", params={"sort_by": "date_asc"})
    assert res_date_asc.status_code == 200
    assert [e["event_code"] for e in res_date_asc.json()] == [
        "SRT-400",
        "SRT-300",
        "SRT-200",
        "SRT-100",
    ]

    res_paged = client.get(
        "/api/events",
        params={"sort_by": "price_asc", "limit": 2, "offset": 1},
    )
    assert res_paged.status_code == 200
    assert [e["event_code"] for e in res_paged.json()] == ["SRT-200", "SRT-300"]

    res_invalid = client.get("/api/events", params={"sort_by": "popularity"})
    assert res_invalid.status_code == 422


def test_list_events_five_cities_and_city_counts(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events filters 5 Indian cities and GET /api/events/cities summarizes counts."""
    _create_event(client, admin_auth_headers, event_code="CTY-DEL", city="Delhi NCR")
    _create_event(client, admin_auth_headers, event_code="CTY-MUM", city="Mumbai")
    _create_event(client, admin_auth_headers, event_code="CTY-BLR-1", city="Bengaluru")
    _create_event(client, admin_auth_headers, event_code="CTY-BLR-2", city="Bengaluru")
    _create_event(client, admin_auth_headers, event_code="CTY-PUN", city="Pune")
    _create_event(client, admin_auth_headers, event_code="CTY-HYD", city="Hyderabad")

    res_all = client.get("/api/events")
    assert res_all.status_code == 200
    assert {e["event_code"] for e in res_all.json()} == {
        "CTY-DEL",
        "CTY-MUM",
        "CTY-BLR-1",
        "CTY-BLR-2",
        "CTY-PUN",
        "CTY-HYD",
    }

    res_pune = client.get("/api/events", params={"city": "Pune"})
    assert res_pune.status_code == 200
    assert [e["event_code"] for e in res_pune.json()] == ["CTY-PUN"]

    res_hyd = client.get("/api/events", params={"city": "Hyderabad"})
    assert res_hyd.status_code == 200
    assert [e["event_code"] for e in res_hyd.json()] == ["CTY-HYD"]

    res_cities = client.get("/api/events/cities")
    assert res_cities.status_code == 200
    counts_by_city = {item["city"]: item["count"] for item in res_cities.json()}
    assert counts_by_city == {
        "Delhi NCR": 1,
        "Mumbai": 1,
        "Bengaluru": 2,
        "Pune": 1,
        "Hyderabad": 1,
    }


def test_get_related_events_returns_up_to_4_and_404_for_unknown(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/{id}/related returns up to 4 upcoming matching events and 404 if missing."""
    target = _create_event(
        client,
        admin_auth_headers,
        event_code="REL-TARGET",
        city="Pune",
        category="Music",
        date_time="2027-07-01T19:00:00Z",
    )
    matching_codes: set[str] = set()
    for idx in range(5):
        code = f"REL-MATCH-{idx}"
        matching_codes.add(code)
        _create_event(
            client,
            admin_auth_headers,
            event_code=code,
            city="Pune" if idx % 2 == 0 else "Mumbai",
            category="Music",
            date_time=f"2027-08-0{idx + 1}T19:00:00Z",
        )

    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-PAST",
        city="Pune",
        category="Music",
        date_time="2020-01-01T10:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-OTHER",
        city="Mumbai",
        category="Tech",
        date_time="2027-08-15T10:00:00Z",
    )

    res = client.get(f"/api/events/{target['id']}/related")
    assert res.status_code == 200
    related = res.json()
    assert 1 <= len(related) <= 4
    returned_codes = {e["event_code"] for e in related}
    assert "REL-TARGET" not in returned_codes
    assert "REL-PAST" not in returned_codes
    assert "REL-OTHER" not in returned_codes
    assert returned_codes.issubset(matching_codes)

    not_found_res = client.get(f"/api/events/{uuid.uuid4()}/related")
    assert not_found_res.status_code == 404


def test_get_related_events_strict_category_filtering_and_city_ranking(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/{id}/related strictly filters by category and prioritizes same-city matches."""
    target_movie = _create_event(
        client,
        admin_auth_headers,
        event_code="REL-MOV-1",
        city="Mumbai",
        category="Movies",
        media_type="movie",
        date_time="2027-07-01T19:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-MOV-OTHER-CITY",
        city="Delhi NCR",
        category="Movies",
        media_type="movie",
        date_time="2027-07-02T19:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-MOV-SAME-CITY",
        city="Mumbai",
        category="Movies",
        media_type="movie",
        date_time="2027-07-05T19:00:00Z",
    )
    # Same city but different categories — must NEVER be included
    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-MUS-SAME-CITY",
        city="Mumbai",
        category="Music",
        date_time="2027-07-02T20:00:00Z",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="REL-COM-SAME-CITY",
        city="Mumbai",
        category="Comedy",
        date_time="2027-07-03T20:00:00Z",
    )

    movie_res = client.get(f"/api/events/{target_movie['id']}/related")
    assert movie_res.status_code == 200
    movie_related = movie_res.json()
    assert [e["event_code"] for e in movie_related] == [
        "REL-MOV-SAME-CITY",
        "REL-MOV-OTHER-CITY",
    ]
    assert all(e["category"] == "Movies" for e in movie_related)

    # Comedy event returns only Comedy events (excluding same-city Music/Movies)
    target_comedy = _create_event(
        client,
        admin_auth_headers,
        event_code="REL-COM-TARGET",
        city="Mumbai",
        category="Comedy",
        date_time="2027-07-01T20:00:00Z",
    )
    comedy_res = client.get(f"/api/events/{target_comedy['id']}/related")
    assert comedy_res.status_code == 200
    assert [e["event_code"] for e in comedy_res.json()] == ["REL-COM-SAME-CITY"]

    # Unique category with no other events returns 200 with []
    solo_sports = _create_event(
        client,
        admin_auth_headers,
        event_code="REL-SPO-SOLO",
        city="Mumbai",
        category="Sports",
        date_time="2027-07-10T18:00:00Z",
    )
    sports_res = client.get(f"/api/events/{solo_sports['id']}/related")
    assert sports_res.status_code == 200
    assert sports_res.json() == []


def test_search_events_filters_by_query_name_venue_category_date_and_price(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/search supports q/name, venue, category, date_from/date_to, and min_price/max_price."""
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRCH-JAZZ",
        name="Midnight Jazz Gala",
        venue="Blue Note Hall",
        category="Music",
        date_time="2027-06-15T19:00:00Z",
        ticket_price="50.00",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRCH-TECH",
        name="Python Summit",
        venue="Convention Center",
        category="Tech",
        date_time="2027-07-20T10:00:00Z",
        ticket_price="150.00",
    )
    _create_event(
        client,
        admin_auth_headers,
        event_code="SRCH-ROCK",
        name="Indie Rock Fest",
        venue="Sunset Arena",
        category="Music",
        date_time="2027-08-10T20:00:00Z",
        ticket_price="90.00",
    )

    # Filter by q (case-insensitive search across name/venue)
    res_q = client.get("/api/events/search", params={"q": "jazz"})
    assert res_q.status_code == 200
    assert [e["event_code"] for e in res_q.json()] == ["SRCH-JAZZ"]

    # Filter by name (case-insensitive)
    res_name = client.get("/api/events/search", params={"name": "summit"})
    assert res_name.status_code == 200
    assert [e["event_code"] for e in res_name.json()] == ["SRCH-TECH"]

    # Filter by venue (case-insensitive)
    res_venue = client.get("/api/events/search", params={"venue": "sunset"})
    assert res_venue.status_code == 200
    assert [e["event_code"] for e in res_venue.json()] == ["SRCH-ROCK"]

    # Filter by category (case-insensitive)
    res_cat = client.get("/api/events/search", params={"category": "music"})
    assert res_cat.status_code == 200
    assert {e["event_code"] for e in res_cat.json()} == {"SRCH-JAZZ", "SRCH-ROCK"}

    # Filter by date_from / date_to
    res_date = client.get(
        "/api/events/search",
        params={
            "date_from": "2027-07-01T00:00:00Z",
            "date_to": "2027-07-31T23:59:59Z",
        },
    )
    assert res_date.status_code == 200
    assert [e["event_code"] for e in res_date.json()] == ["SRCH-TECH"]

    # Filter by min_price / max_price
    res_price = client.get(
        "/api/events/search",
        params={"min_price": "60.00", "max_price": "120.00"},
    )
    assert res_price.status_code == 200
    assert [e["event_code"] for e in res_price.json()] == ["SRCH-ROCK"]

    # Combined filters
    res_combined = client.get(
        "/api/events/search",
        params={
            "q": "arena",
            "category": "Music",
            "date_from": "2027-08-01T00:00:00Z",
            "date_to": "2027-08-31T23:59:59Z",
            "min_price": "80.00",
            "max_price": "100.00",
        },
    )
    assert res_combined.status_code == 200
    assert [e["event_code"] for e in res_combined.json()] == ["SRCH-ROCK"]


def test_add_seats_as_admin_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{event_id}/add-seats by an admin increments seats_available and returns 200."""
    created = _create_event(client, admin_auth_headers, seats_available=100)

    response = client.post(
        f"/api/events/{created['id']}/add-seats",
        json={"seats": 50},
        headers=admin_auth_headers,
    )
    assert response.status_code == 200
    assert response.json()["seats_available"] == 150

    refreshed = client.get(f"/api/events/{created['id']}")
    assert refreshed.status_code == 200
    assert refreshed.json()["seats_available"] == 150


def test_add_seats_as_regular_user_returns_403(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{event_id}/add-seats by a non-admin user returns 403 Forbidden."""
    created = _create_event(client, admin_auth_headers, seats_available=100)

    response = client.post(
        f"/api/events/{created['id']}/add-seats",
        json={"seats": 50},
        headers=user_auth_headers,
    )
    assert response.status_code == 403


def test_add_seats_unauthenticated_returns_401(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{event_id}/add-seats without authentication returns 401 Unauthorized."""
    created = _create_event(client, admin_auth_headers, seats_available=100)

    response = client.post(
        f"/api/events/{created['id']}/add-seats",
        json={"seats": 50},
    )
    assert response.status_code == 401


@pytest.mark.parametrize("invalid_seats", [0, -10])
def test_add_seats_invalid_count_returns_422(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    invalid_seats: int,
) -> None:
    """POST /api/events/{event_id}/add-seats rejects seats <= 0 with 422."""
    created = _create_event(client, admin_auth_headers, seats_available=100)

    response = client.post(
        f"/api/events/{created['id']}/add-seats",
        json={"seats": invalid_seats},
        headers=admin_auth_headers,
    )
    assert response.status_code == 422


def test_add_seats_nonexistent_event_returns_404(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{event_id}/add-seats for an unknown event UUID returns 404."""
    response = client.post(
        f"/api/events/{uuid.uuid4()}/add-seats",
        json={"seats": 50},
        headers=admin_auth_headers,
    )
    assert response.status_code == 404


def test_add_seats_concurrent_atomic_increment() -> None:
    """5 parallel add-seats calls of +10 on a 20-seat event atomically reach 70 seats."""
    admin_id = uuid.uuid4()
    event_id = uuid.uuid4()
    unique_code = f"ADDSEATS-{uuid.uuid4().hex[:8].upper()}"

    with Session(bind=test_engine) as setup_session:
        admin = User(
            id=admin_id,
            email=f"admin.seats.{uuid.uuid4().hex[:8]}@example.com",
            full_name="Seats Admin",
            password_hash=hash_password("StrongPass123!"),
            role="admin",
        )
        event = Event(
            id=event_id,
            event_code=unique_code,
            name="Atomic Seats Show",
            venue="Main Arena",
            category="Music",
            date_time=datetime.now(UTC) + timedelta(days=30),
            ticket_price=Decimal("50.00"),
            seats_available=20,
        )
        setup_session.add_all([admin, event])
        setup_session.commit()

    token = create_access_token(subject=str(admin_id), role="admin")
    headers = {"Authorization": f"Bearer {token}"}

    def override_get_db() -> Generator[Session]:
        session = Session(bind=test_engine)
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    barrier = threading.Barrier(5)

    def add_ten_seats() -> int:
        barrier.wait(timeout=10)
        with TestClient(app) as thread_client:
            resp = thread_client.post(
                f"/api/events/{event_id}/add-seats",
                json={"seats": 10},
                headers=headers,
            )
            return resp.status_code

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(add_ten_seats) for _ in range(5)]
            status_codes = [future.result(timeout=15) for future in futures]

        assert status_codes == [200, 200, 200, 200, 200]

        with Session(bind=test_engine) as verify_session:
            refreshed_event = verify_session.get(Event, event_id)
            assert refreshed_event is not None
            assert refreshed_event.seats_available == 70
    finally:
        app.dependency_overrides.clear()
        with Session(bind=test_engine) as cleanup_session:
            cleanup_event = cleanup_session.get(Event, event_id)
            if cleanup_event is not None:
                cleanup_session.delete(cleanup_event)
            cleanup_admin = cleanup_session.get(User, admin_id)
            if cleanup_admin is not None:
                cleanup_session.delete(cleanup_admin)
            cleanup_session.commit()
