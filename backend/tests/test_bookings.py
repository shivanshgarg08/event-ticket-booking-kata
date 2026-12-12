import concurrent.futures
import threading
import uuid
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.main import app
from app.models.event import Event
from app.models.user import User
from tests.conftest import _create_auth_headers, test_engine


def _future_iso(days: int = 30) -> str:
    """Return an ISO-8601 UTC timestamp in the future."""
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _create_event(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    **overrides: Any,
) -> dict[str, Any]:
    """Create an event via POST /api/events and assert 201."""
    payload: dict[str, Any] = {
        "event_code": f"EVT-{uuid.uuid4().hex[:8].upper()}",
        "name": "Booking Test Concert",
        "venue": "Grand Arena",
        "category": "Music",
        "date_time": _future_iso(),
        "ticket_price": "49.99",
        "seats_available": 10,
    }
    payload.update(overrides)
    response = client.post(
        "/api/events",
        json=payload,
        headers=admin_auth_headers,
    )
    assert response.status_code == 201
    return response.json()


def test_create_booking_success(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{id}/book creates a confirmed booking and decrements seats."""
    event = _create_event(
        client,
        admin_auth_headers,
        ticket_price="49.99",
        seats_available=10,
    )

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers=user_auth_headers,
    )

    assert response.status_code == 201
    data = response.json()
    assert uuid.UUID(data["id"])
    assert data["event_id"] == event["id"]
    assert data["tickets"] == 3
    assert data["status"] == "confirmed"
    assert Decimal(str(data["total_price"])) == Decimal("149.97")
    assert "booked_at" in data

    event_response = client.get(f"/api/events/{event['id']}")
    assert event_response.status_code == 200
    assert event_response.json()["seats_available"] == 7


def test_create_booking_unauthenticated_returns_401(
    client: TestClient,
    admin_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{id}/book without auth headers returns 401 Unauthorized."""
    event = _create_event(client, admin_auth_headers)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
    )
    assert response.status_code == 401


@pytest.mark.parametrize("invalid_tickets", [0, -2])
def test_create_booking_invalid_tickets_returns_422(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
    invalid_tickets: int,
) -> None:
    """POST /api/events/{id}/book rejects tickets <= 0 with 422."""
    event = _create_event(client, admin_auth_headers)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": invalid_tickets},
        headers=user_auth_headers,
    )
    assert response.status_code == 422


def test_create_booking_nonexistent_event_returns_404(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/events/{id}/book for an unknown event UUID returns 404 Not Found."""
    response = client.post(
        f"/api/events/{uuid.uuid4()}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert response.status_code == 404


def test_create_booking_insufficient_seats_returns_400(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """Booking more seats than available returns 400 and leaves seats unchanged."""
    event = _create_event(client, admin_auth_headers, seats_available=2)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers=user_auth_headers,
    )
    assert response.status_code == 400

    event_response = client.get(f"/api/events/{event['id']}")
    assert event_response.status_code == 200
    assert event_response.json()["seats_available"] == 2


def test_create_booking_sold_out_event_returns_400(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """Booking a sold-out event (0 seats) returns 400 and leaves seats at 0."""
    event = _create_event(client, admin_auth_headers, seats_available=0)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert response.status_code == 400

    event_response = client.get(f"/api/events/{event['id']}")
    assert event_response.status_code == 200
    assert event_response.json()["seats_available"] == 0


def test_concurrent_bookings_prevent_overselling() -> None:
    """5 parallel 1-seat bookings on a 1-seat event allow only 1 success (201) and 4 failures (400)."""
    user_id = uuid.uuid4()
    event_id = uuid.uuid4()
    unique_code = f"CONC-{uuid.uuid4().hex[:8].upper()}"

    with Session(bind=test_engine) as setup_session:
        user = User(
            id=user_id,
            email=f"concurrent.{uuid.uuid4().hex[:8]}@example.com",
            full_name="Concurrent Tester",
            password_hash=hash_password("StrongPass123!"),
            role="user",
        )
        event = Event(
            id=event_id,
            event_code=unique_code,
            name="High Demand Show",
            venue="Intimate Club",
            category="Music",
            date_time=datetime.now(UTC) + timedelta(days=30),
            ticket_price=Decimal("75.00"),
            seats_available=1,
        )
        setup_session.add_all([user, event])
        setup_session.commit()

    token = create_access_token(subject=str(user_id), role="user")
    headers = {"Authorization": f"Bearer {token}"}

    def override_get_db() -> Generator[Session]:
        session = Session(bind=test_engine)
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    barrier = threading.Barrier(5)

    def book_one_seat() -> int:
        barrier.wait(timeout=10)
        with TestClient(app) as thread_client:
            resp = thread_client.post(
                f"/api/events/{event_id}/book",
                json={"tickets": 1},
                headers=headers,
            )
            return resp.status_code

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(book_one_seat) for _ in range(5)]
            status_codes = [future.result(timeout=15) for future in futures]

        assert status_codes.count(201) == 1
        assert status_codes.count(400) == 4

        with Session(bind=test_engine) as verify_session:
            refreshed_event = verify_session.get(Event, event_id)
            assert refreshed_event is not None
            assert refreshed_event.seats_available == 0
    finally:
        app.dependency_overrides.clear()
        with Session(bind=test_engine) as cleanup_session:
            if inspect(test_engine).has_table("bookings"):
                cleanup_session.execute(
                    text("DELETE FROM bookings WHERE event_id = :event_id"),
                    {"event_id": event_id},
                )
            cleanup_event = cleanup_session.get(Event, event_id)
            if cleanup_event is not None:
                cleanup_session.delete(cleanup_event)
            cleanup_user = cleanup_session.get(User, user_id)
            if cleanup_user is not None:
                cleanup_session.delete(cleanup_user)
            cleanup_session.commit()


def test_list_user_bookings_returns_only_own_bookings(
    client: TestClient,
    db_session: Session,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings returns only the authenticated user's bookings."""
    other_user_headers = _create_auth_headers(
        db_session,
        email="other.user@example.com",
        full_name="Other User",
        role="user",
    )
    event_a = _create_event(client, admin_auth_headers, seats_available=10)
    event_b = _create_event(client, admin_auth_headers, seats_available=10)

    booking_a = client.post(
        f"/api/events/{event_a['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert booking_a.status_code == 201

    booking_b = client.post(
        f"/api/events/{event_b['id']}/book",
        json={"tickets": 1},
        headers=other_user_headers,
    )
    assert booking_b.status_code == 201

    response = client.get("/api/bookings", headers=user_auth_headers)
    assert response.status_code == 200
    bookings = response.json()
    assert len(bookings) == 1
    assert bookings[0]["id"] == booking_a.json()["id"]
    assert bookings[0]["event_id"] == event_a["id"]


def test_cancel_booking_success_restores_seats(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """POST /api/bookings/{id}/cancel sets status to cancelled and restores seats."""
    event = _create_event(client, admin_auth_headers, seats_available=10)
    book_response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 4},
        headers=user_auth_headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]

    cancel_response = client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=user_auth_headers,
    )
    assert cancel_response.status_code == 200
    assert cancel_response.json()["status"] == "cancelled"

    event_response = client.get(f"/api/events/{event['id']}")
    assert event_response.status_code == 200
    assert event_response.json()["seats_available"] == 10


def test_cancel_already_cancelled_booking_returns_409(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """Cancelling an already-cancelled booking returns 409 without double-restoring seats."""
    event = _create_event(client, admin_auth_headers, seats_available=10)
    book_response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers=user_auth_headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]

    first_cancel = client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=user_auth_headers,
    )
    assert first_cancel.status_code == 200

    second_cancel = client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=user_auth_headers,
    )
    assert second_cancel.status_code == 409

    event_response = client.get(f"/api/events/{event['id']}")
    assert event_response.status_code == 200
    assert event_response.json()["seats_available"] == 10


def test_cancel_another_users_booking_returns_403(
    client: TestClient,
    db_session: Session,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """Cancelling another user's booking returns 403 Forbidden."""
    other_user_headers = _create_auth_headers(
        db_session,
        email="intruder@example.com",
        full_name="Intruder User",
        role="user",
    )
    event = _create_event(client, admin_auth_headers, seats_available=10)
    book_response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]

    cancel_response = client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=other_user_headers,
    )
    assert cancel_response.status_code == 403


def test_cancel_nonexistent_booking_returns_404(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """Cancelling a non-existent booking UUID returns 404 Not Found."""
    response = client.post(
        f"/api/bookings/{uuid.uuid4()}/cancel",
        headers=user_auth_headers,
    )
    assert response.status_code == 404


def test_list_user_bookings_includes_enriched_event_metadata(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings returns bookings enriched with event_title, event_venue, event_date, and event_thumbnail_url."""
    event = _create_event(
        client,
        admin_auth_headers,
        name="Enriched Jazz Night",
        venue="Blue Note Hall",
        thumbnail_url="https://example.com/jazz-thumb.jpg",
    )
    book_res = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert book_res.status_code == 201

    response = client.get("/api/bookings", headers=user_auth_headers)
    assert response.status_code == 200
    bookings = response.json()
    assert len(bookings) == 1
    booking = bookings[0]
    assert booking["event_title"] == "Enriched Jazz Night"
    assert booking["event_venue"] == "Blue Note Hall"
    assert booking["event_thumbnail_url"] == "https://example.com/jazz-thumb.jpg"
    assert booking["event_date"] is not None


def test_get_booking_by_id_owner_and_admin_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings/{booking_id} returns 200 with booking + event metadata for owner and admin."""
    event = _create_event(
        client,
        admin_auth_headers,
        name="Single Booking Show",
        venue="Symphony Hall",
        thumbnail_url="https://example.com/symphony.jpg",
    )
    book_res = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert book_res.status_code == 201
    booking_id = book_res.json()["id"]

    owner_res = client.get(f"/api/bookings/{booking_id}", headers=user_auth_headers)
    assert owner_res.status_code == 200
    owner_data = owner_res.json()
    assert owner_data["id"] == booking_id
    assert owner_data["event_id"] == event["id"]
    assert owner_data["tickets"] == 2
    assert owner_data["status"] == "confirmed"
    assert owner_data["event_title"] == "Single Booking Show"
    assert owner_data["event_venue"] == "Symphony Hall"
    assert owner_data["event_thumbnail_url"] == "https://example.com/symphony.jpg"
    assert owner_data["event_date"] is not None

    admin_res = client.get(f"/api/bookings/{booking_id}", headers=admin_auth_headers)
    assert admin_res.status_code == 200
    admin_data = admin_res.json()
    assert admin_data["id"] == booking_id
    assert admin_data["event_title"] == "Single Booking Show"


def test_get_booking_by_id_other_user_returns_403(
    client: TestClient,
    db_session: Session,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings/{booking_id} returns 403 for another regular user."""
    other_user_headers = _create_auth_headers(
        db_session,
        email="snooper@example.com",
        full_name="Snooper User",
        role="user",
    )
    event = _create_event(client, admin_auth_headers)
    book_res = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert book_res.status_code == 201
    booking_id = book_res.json()["id"]

    response = client.get(f"/api/bookings/{booking_id}", headers=other_user_headers)
    assert response.status_code == 403


def test_get_booking_by_id_nonexistent_returns_404(
    client: TestClient,
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings/{booking_id} returns 404 for a non-existent UUID."""
    response = client.get(f"/api/bookings/{uuid.uuid4()}", headers=user_auth_headers)
    assert response.status_code == 404


def test_list_event_bookings_as_admin_returns_200(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/{event_id}/bookings returns all attendee bookings for an admin."""
    event = _create_event(
        client,
        admin_auth_headers,
        ticket_price="49.99",
        seats_available=10,
    )
    book_res = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert book_res.status_code == 201

    response = client.get(
        f"/api/events/{event['id']}/bookings",
        headers=admin_auth_headers,
    )
    assert response.status_code == 200
    items = response.json()
    assert len(items) == 1
    attendee_booking = items[0]
    assert attendee_booking["user_email"] == "regular.user@example.com"
    assert attendee_booking["user_full_name"] == "Regular User"
    assert attendee_booking["num_seats"] == 2
    assert Decimal(str(attendee_booking["total_price"])) == Decimal("99.98")
    assert attendee_booking["status"] == "confirmed"


def test_list_event_bookings_permissions_and_404(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/events/{event_id}/bookings enforces admin role (403), auth (401), and 404."""
    event = _create_event(client, admin_auth_headers)

    user_res = client.get(
        f"/api/events/{event['id']}/bookings",
        headers=user_auth_headers,
    )
    assert user_res.status_code == 403

    unauth_res = client.get(f"/api/events/{event['id']}/bookings")
    assert unauth_res.status_code == 401

    not_found_res = client.get(
        f"/api/events/{uuid.uuid4()}/bookings",
        headers=admin_auth_headers,
    )
    assert not_found_res.status_code == 404


def test_list_user_bookings_status_filter_and_newest_first_order(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings filters by status and orders full history newest-first."""
    event = _create_event(client, admin_auth_headers, seats_available=20)

    b1 = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert b1.status_code == 201
    b1_id = b1.json()["id"]

    b2 = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert b2.status_code == 201
    b2_id = b2.json()["id"]

    b3 = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert b3.status_code == 201
    b3_id = b3.json()["id"]

    cancel_res = client.post(
        f"/api/bookings/{b2_id}/cancel",
        headers=user_auth_headers,
    )
    assert cancel_res.status_code == 200

    confirmed_res = client.get(
        "/api/bookings",
        params={"status": "confirmed"},
        headers=user_auth_headers,
    )
    assert confirmed_res.status_code == 200
    confirmed_items = confirmed_res.json()
    assert {b["id"] for b in confirmed_items} == {b1_id, b3_id}
    assert all(b["status"] == "confirmed" for b in confirmed_items)

    cancelled_res = client.get(
        "/api/bookings",
        params={"status": "cancelled"},
        headers=user_auth_headers,
    )
    assert cancelled_res.status_code == 200
    cancelled_items = cancelled_res.json()
    assert [b["id"] for b in cancelled_items] == [b2_id]
    assert cancelled_items[0]["status"] == "cancelled"

    all_res = client.get("/api/bookings", headers=user_auth_headers)
    assert all_res.status_code == 200
    all_items = all_res.json()
    assert [b["id"] for b in all_items] == [b3_id, b2_id, b1_id]


def test_create_booking_external_event_returns_400(
    client: TestClient,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """Booking an event with booking_mode='external' returns 400 and creates no booking row."""
    event = _create_event(
        client,
        admin_auth_headers,
        booking_mode="external",
        external_ticket_url="https://example.com/tickets/123",
        seats_available=50,
    )

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers=user_auth_headers,
    )
    assert response.status_code == 400
    detail = response.json().get("detail", "")
    assert "external" in detail.lower()
    assert "provider" in detail.lower() or "link" in detail.lower()

    bookings_res = client.get("/api/bookings", headers=user_auth_headers)
    assert bookings_res.status_code == 200
    assert bookings_res.json() == []


def test_get_my_bookings_returns_only_callers_bookings(
    client: TestClient,
    db_session: Session,
    admin_auth_headers: dict[str, str],
    user_auth_headers: dict[str, str],
) -> None:
    """GET /api/bookings/me returns only the authenticated caller's bookings."""
    other_user_headers = _create_auth_headers(
        db_session,
        email="other.me.tester@example.com",
        full_name="Other Me Tester",
        role="user",
    )
    event = _create_event(client, admin_auth_headers, seats_available=20)

    caller_booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_auth_headers,
    )
    assert caller_booking.status_code == 201
    caller_booking_id = caller_booking.json()["id"]

    other_booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers=other_user_headers,
    )
    assert other_booking.status_code == 201
    other_booking_id = other_booking.json()["id"]

    response = client.get("/api/bookings/me", headers=user_auth_headers)
    assert response.status_code == 200
    items = response.json()
    returned_ids = [item["id"] for item in items]
    assert caller_booking_id in returned_ids
    assert other_booking_id not in returned_ids
    assert returned_ids == [caller_booking_id]


def test_get_my_bookings_unauthenticated_returns_401(client: TestClient) -> None:
    """GET /api/bookings/me without authentication returns 401 Unauthorized."""
    response = client.get("/api/bookings/me")
    assert response.status_code == 401
