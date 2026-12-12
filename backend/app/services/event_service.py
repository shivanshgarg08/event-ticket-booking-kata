import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, Literal

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.event import Event
from app.schemas.event import EventCreate, EventUpdate

CANONICAL_CITIES = (
    "Delhi NCR",
    "Mumbai",
    "Bengaluru",
    "Pune",
    "Hyderabad",
)


def create_event(db: Session, payload: EventCreate) -> Event:
    """Create a new event, raising 409 if event_code already exists."""
    existing = db.scalar(select(Event).where(Event.event_code == payload.event_code))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event code already exists",
        )

    event = Event(
        event_code=payload.event_code,
        name=payload.name,
        venue=payload.venue,
        category=payload.category,
        date_time=payload.date_time,
        ticket_price=payload.ticket_price,
        seats_available=payload.seats_available,
        thumbnail_url=payload.thumbnail_url,
        video_url=payload.video_url,
        media_type=payload.media_type,
        city=payload.city,
        is_featured=payload.is_featured,
        booking_mode=payload.booking_mode,
        external_ticket_url=payload.external_ticket_url,
        organizer_name=payload.organizer_name,
    )
    db.add(event)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event code already exists",
        ) from exc
    db.refresh(event)
    return event


def list_events(
    db: Session,
    *,
    search: str | None = None,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    city: str | None = None,
    media_type: str | None = None,
    featured: bool | None = None,
    booking_mode: str | None = None,
    sort_by: Literal["date_asc", "date_desc", "price_asc", "price_desc", "newest"] = "date_asc",
    limit: int = 50,
    offset: int = 0,
) -> list[Event]:
    """List events with optional filters, sorting, and pagination."""
    stmt = select(Event)

    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(or_(Event.name.ilike(pattern), Event.venue.ilike(pattern)))
    if name:
        stmt = stmt.where(Event.name.ilike(f"%{name}%"))
    if venue:
        stmt = stmt.where(Event.venue.ilike(f"%{venue}%"))
    if category:
        stmt = stmt.where(Event.category.ilike(category))
    if date_from is not None:
        stmt = stmt.where(Event.date_time >= date_from)
    if date_to is not None:
        stmt = stmt.where(Event.date_time <= date_to)
    if min_price is not None:
        stmt = stmt.where(Event.ticket_price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Event.ticket_price <= max_price)
    if city:
        stmt = stmt.where(Event.city.ilike(city))
    if media_type:
        stmt = stmt.where(Event.media_type == media_type)
    if featured is not None:
        stmt = stmt.where(Event.is_featured == featured)
    if booking_mode:
        stmt = stmt.where(Event.booking_mode == booking_mode)

    order_clauses: dict[str, tuple[Any, ...]] = {
        "date_asc": (Event.date_time.asc(),),
        "date_desc": (Event.date_time.desc(),),
        "price_asc": (Event.ticket_price.asc(), Event.date_time.asc()),
        "price_desc": (Event.ticket_price.desc(), Event.date_time.asc()),
        "newest": (Event.created_at.desc(), Event.date_time.asc()),
    }
    stmt = stmt.order_by(*order_clauses[sort_by]).limit(limit).offset(offset)
    return list(db.scalars(stmt).all())


def list_city_counts(db: Session) -> list[dict[str, Any]]:
    """Return live event counts for the 5 canonical Indian cities plus any other active cities."""
    rows = db.execute(select(Event.city, func.count(Event.id)).group_by(Event.city)).all()
    counts_by_city = {city_name: int(count) for city_name, count in rows}

    results: list[dict[str, Any]] = [
        {"city": city_name, "count": counts_by_city.get(city_name, 0)}
        for city_name in CANONICAL_CITIES
    ]
    canonical_set = set(CANONICAL_CITIES)
    for city_name, count in sorted(counts_by_city.items()):
        if city_name not in canonical_set and count > 0:
            results.append({"city": city_name, "count": count})
    return results


def get_related_events(
    db: Session,
    event_id: uuid.UUID,
    *,
    limit: int = 4,
) -> list[Event]:
    """Return up to `limit` upcoming events in the same category, prioritizing same city."""
    target = get_event_by_id(db, event_id)
    now = datetime.now(UTC)
    city_priority = case(
        (func.lower(Event.city) == func.lower(target.city or ""), 0),
        else_=1,
    )
    stmt = (
        select(Event)
        .where(
            Event.id != target.id,
            Event.date_time > now,
            func.lower(Event.category) == func.lower(target.category),
        )
        .order_by(city_priority, Event.date_time.asc())
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def get_event_by_id(db: Session, event_id: uuid.UUID) -> Event:
    """Fetch an event by UUID or raise 404 if not found."""
    event = db.scalar(select(Event).where(Event.id == event_id))
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    return event


def update_event(db: Session, event_id: uuid.UUID, payload: EventUpdate) -> Event:
    """Update an existing event, raising 404 if missing or 409 on event_code conflict."""
    event = get_event_by_id(db, event_id)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(event, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event code already exists",
        ) from exc
    db.refresh(event)
    return event


def delete_event(db: Session, event_id: uuid.UUID) -> None:
    """Delete an existing event by UUID or raise 404 if not found."""
    event = get_event_by_id(db, event_id)
    db.delete(event)
    db.commit()


def add_seats(db: Session, event_id: uuid.UUID, seats: int) -> Event:
    """Atomically increment an event's available seats inside a row-locked transaction."""
    event = db.scalar(select(Event).where(Event.id == event_id).with_for_update())
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    event.seats_available += seats
    db.commit()
    db.refresh(event)
    return event
