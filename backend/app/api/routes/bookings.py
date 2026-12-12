import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.booking import Booking
from app.models.user import User
from app.schemas.booking import BookingResponse
from app.services import booking_service

router = APIRouter(tags=["bookings"])


@router.get("", response_model=list[BookingResponse])
def list_bookings(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    status: Literal["confirmed", "cancelled"] | None = None,
) -> list[Booking]:
    """List bookings for the authenticated user, optionally filtered by status."""
    return booking_service.list_user_bookings(db, user_id=current_user.id, status=status)


@router.get("/me", response_model=list[BookingResponse])
def list_my_bookings(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    status: Literal["confirmed", "cancelled"] | None = None,
) -> list[Booking]:
    """List bookings for the authenticated user (alias for GET /api/bookings)."""
    return list_bookings(db=db, current_user=current_user, status=status)


@router.get("/{booking_id}", response_model=BookingResponse)
def get_booking(
    booking_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Booking:
    """Retrieve a single booking by UUID (owner or admin)."""
    return booking_service.get_booking_by_id(
        db,
        booking_id=booking_id,
        current_user=current_user,
    )


@router.post("/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Booking:
    """Cancel a confirmed booking owned by the current user (or by an admin)."""
    return booking_service.cancel_booking(
        db,
        booking_id=booking_id,
        current_user=current_user,
    )
