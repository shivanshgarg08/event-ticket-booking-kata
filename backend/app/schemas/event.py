import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_http_url(value: str | None) -> str | None:
    """Validate that a non-null URL uses http:// or https:// with a network host."""
    if value is None:
        return None
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must be a valid http:// or https:// URL")
    return value


class EventCreate(BaseModel):
    """Payload for creating a new event."""

    event_code: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=255)
    venue: str = Field(min_length=1, max_length=255)
    category: str = Field(min_length=1, max_length=100)
    date_time: datetime
    ticket_price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    seats_available: int = Field(ge=0)
    thumbnail_url: str | None = None
    video_url: str | None = None
    media_type: Literal["event", "movie"] = "event"
    city: str = Field(default="Delhi NCR", min_length=1, max_length=100)
    is_featured: bool = False

    @field_validator("thumbnail_url", "video_url")
    @classmethod
    def validate_media_urls(cls, value: str | None) -> str | None:
        return _validate_http_url(value)


class EventUpdate(BaseModel):
    """Payload for updating an existing event."""

    event_code: str | None = Field(default=None, min_length=1, max_length=100)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    venue: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    date_time: datetime | None = None
    ticket_price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    seats_available: int | None = Field(default=None, ge=0)
    thumbnail_url: str | None = None
    video_url: str | None = None
    media_type: Literal["event", "movie"] | None = None
    city: str | None = Field(default=None, min_length=1, max_length=100)
    is_featured: bool | None = None

    @field_validator("thumbnail_url", "video_url")
    @classmethod
    def validate_media_urls(cls, value: str | None) -> str | None:
        return _validate_http_url(value)


class EventResponse(BaseModel):
    """Public event representation returned by event endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    event_code: str
    name: str
    venue: str
    category: str
    date_time: datetime
    ticket_price: Decimal
    seats_available: int
    thumbnail_url: str | None = None
    video_url: str | None = None
    media_type: Literal["event", "movie"] = "event"
    city: str = "Delhi NCR"
    is_featured: bool = False
    external_source: str = "manual"
    external_id: str | None = None
    created_at: datetime
    updated_at: datetime
