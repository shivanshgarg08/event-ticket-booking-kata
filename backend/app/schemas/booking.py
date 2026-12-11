import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BookingCreate(BaseModel):
    """Payload for booking tickets to an event."""

    tickets: int = Field(ge=1)


class BookingResponse(BaseModel):
    """Public booking representation returned by booking endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    event_id: uuid.UUID
    tickets: int
    total_price: Decimal
    status: str
    booked_at: datetime
