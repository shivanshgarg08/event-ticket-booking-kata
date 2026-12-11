import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import BookingCreate


def create_booking(
    db: Session,
    *,
    user_id: uuid.UUID,
    event_id: uuid.UUID,
    payload: BookingCreate,
) -> Booking:
    """Create a confirmed booking inside a row-locked transaction."""
    event = db.scalar(select(Event).where(Event.id == event_id).with_for_update())
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    if event.booking_mode == "external":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="External events must be booked through the provider's ticket link.",
        )

    if event.date_time <= datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event has already started",
        )

    if event.seats_available < payload.tickets:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient seats available",
        )

    event.seats_available -= payload.tickets
    total_price = event.ticket_price * payload.tickets
    booking = Booking(
        user_id=user_id,
        event_id=event_id,
        tickets=payload.tickets,
        total_price=total_price,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    loaded = db.scalar(
        select(Booking)
        .options(joinedload(Booking.event))
        .where(Booking.id == booking.id)
    )
    assert loaded is not None
    return loaded


def list_user_bookings(
    db: Session,
    *,
    user_id: uuid.UUID,
    status: str | None = None,
) -> list[Booking]:
    """Return bookings for the given user ordered newest-first, optionally filtered by status."""
    stmt = (
        select(Booking)
        .options(joinedload(Booking.event))
        .where(Booking.user_id == user_id)
    )
    if status is not None:
        stmt = stmt.where(Booking.status == status)
    stmt = stmt.order_by(Booking.booked_at.desc())
    return list(db.scalars(stmt).all())


def get_booking_by_id(
    db: Session,
    *,
    booking_id: uuid.UUID,
    current_user: User,
) -> Booking:
    """Fetch a single booking by UUID, enforcing owner or admin access."""
    booking = db.scalar(
        select(Booking)
        .options(joinedload(Booking.event))
        .where(Booking.id == booking_id)
    )
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this booking",
        )
    return booking


def list_event_bookings(db: Session, *, event_id: uuid.UUID) -> list[Booking]:
    """Return all bookings for an event with user and event details (admin)."""
    event = db.scalar(select(Event).where(Event.id == event_id))
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    stmt = (
        select(Booking)
        .options(joinedload(Booking.event), joinedload(Booking.user))
        .where(Booking.event_id == event_id)
        .order_by(Booking.booked_at.desc())
    )
    return list(db.scalars(stmt).all())


def cancel_booking(
    db: Session,
    *,
    booking_id: uuid.UUID,
    current_user: User,
) -> Booking:
    """Cancel a confirmed booking and restore event seats inside a row-locked transaction."""
    booking = db.scalar(select(Booking).where(Booking.id == booking_id).with_for_update())
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to cancel this booking",
        )

    if booking.status != "confirmed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking is already cancelled",
        )

    event = db.scalar(
        select(Event).where(Event.id == booking.event_id).with_for_update()
    )
    if event is not None:
        if event.date_time <= datetime.now(UTC):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot cancel booking for an event that has already started",
            )
        event.seats_available += booking.tickets

    booking.status = "cancelled"
    db.commit()
    loaded = db.scalar(
        select(Booking)
        .options(joinedload(Booking.event))
        .where(Booking.id == booking.id)
    )
    assert loaded is not None
    return loaded
