import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator


class BookingCreate(BaseModel):
    """Payload for booking tickets to an event."""

    tickets: int = Field(ge=1)


class BookingResponse(BaseModel):
    """Public booking representation enriched with event metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    event_id: uuid.UUID
    tickets: int
    total_price: Decimal
    status: str
    booked_at: datetime
    event_title: str
    event_venue: str
    event_date: datetime
    event_thumbnail_url: str | None = None

    @model_validator(mode="before")
    @classmethod
    def populate_event_fields(cls, data: Any) -> Any:
        """Populate flattened event fields when validating from a Booking ORM instance."""
        if isinstance(data, dict) or not hasattr(data, "event"):
            return data

        event = data.event
        return {
            "id": data.id,
            "user_id": data.user_id,
            "event_id": data.event_id,
            "tickets": data.tickets,
            "total_price": data.total_price,
            "status": data.status,
            "booked_at": data.booked_at,
            "event_title": event.name,
            "event_venue": event.venue,
            "event_date": event.date_time,
            "event_thumbnail_url": event.thumbnail_url,
        }


class AdminEventBookingResponse(BookingResponse):
    """Admin booking representation extending BookingResponse with attendee identity."""

    user_email: str
    user_full_name: str

    @computed_field
    @property
    def num_seats(self) -> int:
        """Alias for tickets to match admin attendee booking contract."""
        return self.tickets

    @model_validator(mode="before")
    @classmethod
    def populate_admin_fields(cls, data: Any) -> Any:
        """Populate flattened event and user fields from a Booking ORM instance."""
        if isinstance(data, dict) or not hasattr(data, "user"):
            return data

        base = BookingResponse.populate_event_fields(data)
        user = data.user
        return {
            **base,
            "user_email": user.email,
            "user_full_name": user.full_name,
        }
