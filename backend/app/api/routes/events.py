import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import (
    AdminEventBookingResponse,
    BookingCreate,
    BookingResponse,
)
from app.schemas.event import (
    AddSeatsRequest,
    CityCountResponse,
    EventCreate,
    EventResponse,
    EventUpdate,
)
from app.services import booking_service, event_service

router = APIRouter(tags=["events"])


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> Event:
    """Create a new event (admin only)."""
    return event_service.create_event(db, payload)


@router.get("", response_model=list[EventResponse])
def list_events(
    db: Annotated[Session, Depends(get_db)],
    search: str | None = None,
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    city: str | None = None,
    media_type: Literal["event", "movie"] | None = None,
    featured: bool | None = None,
    booking_mode: Literal["internal", "external"] | None = None,
    sort_by: Literal["date_asc", "date_desc", "price_asc", "price_desc", "newest"] = "date_asc",
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[Event]:
    """List events with optional search, filtering, sorting, and pagination."""
    return event_service.list_events(
        db,
        search=search,
        category=category,
        date_from=date_from,
        date_to=date_to,
        min_price=min_price,
        max_price=max_price,
        city=city,
        media_type=media_type,
        featured=featured,
        booking_mode=booking_mode,
        sort_by=sort_by,
        limit=limit,
        offset=offset,
    )


@router.get("/cities", response_model=list[CityCountResponse])
def list_cities(
    db: Annotated[Session, Depends(get_db)],
) -> list[dict[str, Any]]:
    """Return live event counts per city."""
    return event_service.list_city_counts(db)


@router.get("/search", response_model=list[EventResponse])
def search_events(
    db: Annotated[Session, Depends(get_db)],
    q: str | None = None,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    city: str | None = None,
    media_type: Literal["event", "movie"] | None = None,
    featured: bool | None = None,
    booking_mode: Literal["internal", "external"] | None = None,
    sort_by: Literal["date_asc", "date_desc", "price_asc", "price_desc", "newest"] = "date_asc",
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[Event]:
    """Search events by query, name, venue, category, date range, price range, and other filters."""
    return event_service.list_events(
        db,
        search=q,
        name=name,
        venue=venue,
        category=category,
        date_from=date_from,
        date_to=date_to,
        min_price=min_price,
        max_price=max_price,
        city=city,
        media_type=media_type,
        featured=featured,
        booking_mode=booking_mode,
        sort_by=sort_by,
        limit=limit,
        offset=offset,
    )


@router.get("/{event_id}", response_model=EventResponse)
def get_event(
    event_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
) -> Event:
    """Retrieve a single event by UUID."""
    return event_service.get_event_by_id(db, event_id)


@router.get("/{event_id}/related", response_model=list[EventResponse])
def get_related_events(
    event_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
) -> list[Event]:
    """Return up to 4 upcoming events in the same city or category."""
    return event_service.get_related_events(db, event_id)


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: uuid.UUID,
    payload: EventUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> Event:
    """Update an existing event (admin only)."""
    return event_service.update_event(db, event_id, payload)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> Response:
    """Delete an event (admin only)."""
    event_service.delete_event(db, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: uuid.UUID,
    payload: AddSeatsRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> Event:
    """Atomically increment an event's available seats (admin only)."""
    return event_service.add_seats(db, event_id=event_id, seats=payload.seats)


@router.post(
    "/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_event(
    event_id: uuid.UUID,
    payload: BookingCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Booking:
    """Book tickets for an event as the authenticated user."""
    return booking_service.create_booking(
        db,
        user_id=current_user.id,
        event_id=event_id,
        payload=payload,
    )


@router.get("/{event_id}/bookings", response_model=list[AdminEventBookingResponse])
def list_event_bookings(
    event_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> list[Booking]:
    """List all attendee bookings for an event (admin only)."""
    return booking_service.list_event_bookings(db, event_id=event_id)
