import uuid
from datetime import datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.event import Event
from app.schemas.event import EventCreate, EventUpdate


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
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    city: str | None = None,
    media_type: str | None = None,
    featured: bool | None = None,
) -> list[Event]:
    """List events with optional search, category, city, media_type, featured, date, and price filters."""
    stmt = select(Event)

    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(or_(Event.name.ilike(pattern), Event.venue.ilike(pattern)))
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

    stmt = stmt.order_by(Event.date_time.asc())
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
