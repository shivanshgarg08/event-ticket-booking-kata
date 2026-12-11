"""Service for syncing external movie and event catalogs into local Event records."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.event import Event

TMDB_BASE_URL = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w780"
TICKETMASTER_EVENTS_URL = "https://app.ticketmaster.com/discovery/v2/events.json"
SERPAPI_SEARCH_URL = "https://serpapi.com/search.json"
INDIA_CITIES = (
    "Delhi NCR",
    "Mumbai",
    "Bengaluru",
    "Pune",
    "Hyderabad",
)

DELHI_MOVIE_VENUES = (
    "PVR ICON: DLF Promenade, Vasant Kunj",
    "Cinépolis: DLF Mall of India, Noida",
    "INOX: Nehru Place, New Delhi",
    "PVR Director's Cut, Ambience Mall Gurugram",
)

CURRENCY_TO_INR: dict[str, Decimal] = {
    "INR": Decimal("1.00"),
    "USD": Decimal("84.00"),
    "EUR": Decimal("91.00"),
    "GBP": Decimal("107.00"),
    "AUD": Decimal("55.00"),
    "CAD": Decimal("60.00"),
    "SGD": Decimal("63.00"),
}


@dataclass(frozen=True)
class SyncSummary:
    """Result summary returned by catalog sync operations."""

    source: str
    created: int
    updated: int
    skipped: int
    total_processed: int


def _require_api_key(value: str | None, env_name: str) -> str:
    """Return a configured API key or raise 503 Service Unavailable."""
    if not value or not value.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{env_name} is not configured",
        )
    return value.strip()


def _create_http_client() -> httpx.Client:
    """Create a configured httpx.Client for outbound catalog requests."""
    return httpx.Client(timeout=15.0)


def _fetch_json(
    client: httpx.Client,
    url: str,
    params: dict[str, Any],
    *,
    db: Session | None = None,
) -> dict[str, Any]:
    """Perform a GET request and return parsed JSON, mapping transport/HTTP errors to 502."""
    try:
        response = client.get(url, params=params)
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        if db is not None:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Upstream catalog provider failed: {exc}",
        ) from exc
    if not isinstance(data, dict):
        if db is not None:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Upstream catalog provider returned unexpected payload",
        )
    return data


def _parse_future_datetime(raw: str | None, *, fallback_days: int = 7) -> datetime:
    """Parse an ISO date or datetime string into a future UTC datetime."""
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    fallback = now + timedelta(days=fallback_days, hours=12)
    if not raw:
        return fallback
    try:
        normalized = raw.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(normalized)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        else:
            parsed = parsed.astimezone(UTC)
    except ValueError:
        return fallback
    if parsed <= now:
        return fallback
    return parsed


def _compute_movie_inr_price(vote_average: Any) -> Decimal:
    """Map TMDB vote_average (0-10) into realistic Delhi-NCR cinema pricing (₹280-₹550)."""
    try:
        rating = float(vote_average) if vote_average is not None else 7.0
    except (TypeError, ValueError):
        rating = 7.0
    clamped = max(0.0, min(10.0, rating))
    raw_price = 280.0 + (clamped / 10.0) * 270.0
    rounded = round(raw_price / 10.0) * 10
    return Decimal(f"{max(280, min(550, rounded)):.2f}")


def _normalize_ticketmaster_inr_price(price_ranges: Any) -> Decimal:
    """Convert Ticketmaster priceRanges into INR (₹), defaulting to ₹999.00 when absent."""
    if not isinstance(price_ranges, list) or not price_ranges:
        return Decimal("999.00")
    first = price_ranges[0]
    if not isinstance(first, dict):
        return Decimal("999.00")

    raw_min = first.get("min")
    if raw_min is None:
        raw_min = first.get("max")
    if raw_min is None:
        return Decimal("999.00")

    try:
        amount = Decimal(str(raw_min))
    except InvalidOperation:
        return Decimal("999.00")

    currency = str(first.get("currency") or "INR").upper()
    rate = CURRENCY_TO_INR.get(currency, Decimal("84.00"))
    converted = (amount * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return max(Decimal("200.00"), converted)


def _pick_youtube_trailer(videos_payload: dict[str, Any]) -> str | None:
    """Select the best YouTube trailer URL from TMDB videos payload."""
    results = videos_payload.get("results")
    if not isinstance(results, list):
        return None
    trailers = [
        item
        for item in results
        if isinstance(item, dict)
        and item.get("site") == "YouTube"
        and item.get("type") == "Trailer"
        and item.get("key")
    ]
    if not trailers:
        return None
    trailers.sort(key=lambda item: bool(item.get("official")), reverse=True)
    return f"https://www.youtube.com/watch?v={trailers[0]['key']}"


def _pick_best_image(images: Any) -> str | None:
    """Select the highest-width HTTPS image URL from Ticketmaster images list."""
    if not isinstance(images, list) or not images:
        return None
    valid = [img for img in images if isinstance(img, dict) and img.get("url")]
    if not valid:
        return None
    valid.sort(key=lambda img: int(img.get("width") or 0), reverse=True)
    return str(valid[0]["url"])


def _upsert_external_event(
    db: Session,
    *,
    external_source: str,
    external_id: str,
    event_code: str,
    name: str,
    venue: str,
    category: str,
    city: str,
    date_time: datetime,
    ticket_price: Decimal,
    default_seats: int,
    thumbnail_url: str | None,
    video_url: str | None,
    media_type: str,
    booking_mode: str = "internal",
    external_ticket_url: str | None = None,
    organizer_name: str | None = None,
    last_synced_at: datetime | None = None,
) -> str:
    """Insert or update an external event by (external_source, external_id), preserving seats."""
    existing = db.scalar(
        select(Event).where(
            Event.external_source == external_source,
            Event.external_id == external_id,
        )
    )
    if existing is not None:
        existing.name = name
        existing.venue = venue
        existing.category = category
        existing.city = city
        existing.date_time = date_time
        existing.ticket_price = ticket_price
        existing.thumbnail_url = thumbnail_url
        existing.video_url = video_url
        existing.media_type = media_type
        existing.booking_mode = booking_mode
        existing.external_ticket_url = external_ticket_url
        existing.organizer_name = organizer_name
        existing.last_synced_at = last_synced_at
        return "updated"

    db.add(
        Event(
            event_code=event_code,
            name=name,
            venue=venue,
            category=category,
            city=city,
            date_time=date_time,
            ticket_price=ticket_price,
            seats_available=default_seats,
            thumbnail_url=thumbnail_url,
            video_url=video_url,
            media_type=media_type,
            is_featured=False,
            external_source=external_source,
            external_id=external_id,
            booking_mode=booking_mode,
            external_ticket_url=external_ticket_url,
            organizer_name=organizer_name,
            last_synced_at=last_synced_at,
        )
    )
    return "created"


class CatalogSyncService:
    """Orchestrates syncing external movie and event feeds into PostgreSQL."""

    @staticmethod
    def sync_tmdb_movies(
        db: Session,
        *,
        region: str = "IN",
        city: str = "Delhi NCR",
        limit: int = 10,
    ) -> SyncSummary:
        """Fetch TMDB now_playing movies + trailers and upsert them in INR."""
        api_key = _require_api_key(settings.TMDB_API_KEY, "TMDB_API_KEY")

        with _create_http_client() as client:
            now_playing = _fetch_json(
                client,
                f"{TMDB_BASE_URL}/movie/now_playing",
                {"api_key": api_key, "region": region, "page": 1},
                db=db,
            )
            raw_movies = now_playing.get("results") or []
            movies = raw_movies[:limit] if isinstance(raw_movies, list) else []

            prepared: list[dict[str, Any]] = []
            skipped = 0
            for idx, item in enumerate(movies):
                if not isinstance(item, dict) or not item.get("id") or not item.get("title"):
                    skipped += 1
                    continue
                tmdb_id = str(item["id"])
                videos = _fetch_json(
                    client,
                    f"{TMDB_BASE_URL}/movie/{tmdb_id}/videos",
                    {"api_key": api_key},
                    db=db,
                )
                poster_path = item.get("poster_path")
                prepared.append(
                    {
                        "external_id": tmdb_id,
                        "event_code": f"TMDB-{tmdb_id}",
                        "name": str(item["title"])[:255],
                        "venue": DELHI_MOVIE_VENUES[idx % len(DELHI_MOVIE_VENUES)],
                        "category": "Movies",
                        "city": city,
                        "date_time": _parse_future_datetime(item.get("release_date"), fallback_days=5),
                        "ticket_price": _compute_movie_inr_price(item.get("vote_average")),
                        "default_seats": 120,
                        "thumbnail_url": f"{TMDB_IMAGE_BASE}{poster_path}" if poster_path else None,
                        "video_url": _pick_youtube_trailer(videos),
                        "media_type": "movie",
                    }
                )

        created = 0
        updated = 0
        for row in prepared:
            outcome = _upsert_external_event(db, external_source="tmdb", **row)
            if outcome == "created":
                created += 1
            else:
                updated += 1
        db.commit()

        return SyncSummary(
            source="tmdb",
            created=created,
            updated=updated,
            skipped=skipped,
            total_processed=created + updated + skipped,
        )

    @staticmethod
    def sync_ticketmaster_events(
        db: Session,
        *,
        city: str | None = None,
        country_code: str = "IN",
        limit: int = 10,
    ) -> SyncSummary:
        """Fetch Ticketmaster Discovery events and upsert them in INR."""
        api_key = _require_api_key(settings.TICKETMASTER_API_KEY, "TICKETMASTER_API_KEY")
        params: dict[str, Any] = {
            "apikey": api_key,
            "countryCode": country_code,
            "size": limit,
        }
        if city:
            params["city"] = city

        with _create_http_client() as client:
            payload = _fetch_json(client, TICKETMASTER_EVENTS_URL, params, db=db)

        embedded = payload.get("_embedded")
        raw_events = embedded.get("events") if isinstance(embedded, dict) else []
        events_list = raw_events[:limit] if isinstance(raw_events, list) else []

        created = 0
        updated = 0
        skipped = 0

        for item in events_list:
            if not isinstance(item, dict) or not item.get("id") or not item.get("name"):
                skipped += 1
                continue

            tm_id = str(item["id"])
            dates = item.get("dates") or {}
            start = dates.get("start") if isinstance(dates, dict) else {}
            start_raw = None
            if isinstance(start, dict):
                start_raw = start.get("dateTime") or start.get("localDate")

            venues_container = item.get("_embedded") or {}
            venues = venues_container.get("venues") if isinstance(venues_container, dict) else []
            first_venue = venues[0] if isinstance(venues, list) and venues and isinstance(venues[0], dict) else {}
            venue_name = str(first_venue.get("name") or "Main Arena")[:255]
            venue_city_obj = first_venue.get("city")
            venue_city = (
                str(venue_city_obj.get("name"))
                if isinstance(venue_city_obj, dict) and venue_city_obj.get("name")
                else (city or "Delhi NCR")
            )[:100]

            classifications = item.get("classifications")
            category = "Music"
            if isinstance(classifications, list) and classifications:
                first_cls = classifications[0]
                if isinstance(first_cls, dict):
                    segment = first_cls.get("segment")
                    if isinstance(segment, dict) and segment.get("name"):
                        category = str(segment["name"])[:100]

            outcome = _upsert_external_event(
                db,
                external_source="ticketmaster",
                external_id=tm_id,
                event_code=f"TM-{tm_id}"[:100],
                name=str(item["name"])[:255],
                venue=venue_name,
                category=category,
                city=venue_city,
                date_time=_parse_future_datetime(start_raw, fallback_days=10),
                ticket_price=_normalize_ticketmaster_inr_price(item.get("priceRanges")),
                default_seats=150,
                thumbnail_url=_pick_best_image(item.get("images")),
                video_url=None,
                media_type="event",
            )
            if outcome == "created":
                created += 1
            else:
                updated += 1

        db.commit()
        return SyncSummary(
            source="ticketmaster",
            created=created,
            updated=updated,
            skipped=skipped,
            total_processed=created + updated + skipped,
        )

    @staticmethod
    def sync_india_events_serpapi(
        db: Session,
        *,
        city: str = "Delhi NCR",
        limit: int = 10,
    ) -> SyncSummary:
        """Fetch Indian events from SerpApi Google Events and upsert as external listings."""
        api_key = _require_api_key(settings.SERPAPI_API_KEY, "SERPAPI_API_KEY")
        target_cities = list(INDIA_CITIES) if city.strip().lower() == "all" else [city]

        created = 0
        updated = 0
        skipped = 0
        synced_at = datetime.now(UTC)

        with _create_http_client() as client:
            for target_city in target_cities:
                payload = _fetch_json(
                    client,
                    SERPAPI_SEARCH_URL,
                    {
                        "engine": "google_events",
                        "q": f"events in {target_city}",
                        "hl": "en",
                        "gl": "in",
                        "api_key": api_key,
                    },
                    db=db,
                )
                raw_events = payload.get("events_results") or []
                events_list = raw_events[:limit] if isinstance(raw_events, list) else []

                for item in events_list:
                    if not isinstance(item, dict) or not item.get("title"):
                        skipped += 1
                        continue

                    title = str(item["title"])[:255]
                    raw_link = item.get("link")
                    ticket_url = (
                        str(raw_link)
                        if isinstance(raw_link, str) and raw_link.startswith(("http://", "https://"))
                        else None
                    )
                    dedup_key = f"{target_city}|{title}|{ticket_url or ''}"
                    ext_id = hashlib.sha256(dedup_key.encode("utf-8")).hexdigest()[:32]

                    venue_obj = item.get("venue")
                    address = item.get("address")
                    if isinstance(venue_obj, dict) and venue_obj.get("name"):
                        venue_name = str(venue_obj["name"])[:255]
                    elif isinstance(address, list) and address:
                        venue_name = str(address[0])[:255]
                    else:
                        venue_name = f"{target_city} Venue"

                    date_obj = item.get("date")
                    raw_when = None
                    if isinstance(date_obj, dict):
                        raw_when = date_obj.get("when") or date_obj.get("start_date")

                    raw_thumb = item.get("thumbnail")
                    thumb_url = (
                        str(raw_thumb)
                        if isinstance(raw_thumb, str)
                        and raw_thumb.startswith(("http://", "https://"))
                        else None
                    )

                    outcome = _upsert_external_event(
                        db,
                        external_source="serpapi_google_events",
                        external_id=ext_id,
                        event_code=f"SERP-{ext_id[:20]}",
                        name=title,
                        venue=venue_name,
                        category="Festival",
                        city=target_city[:100],
                        date_time=_parse_future_datetime(raw_when, fallback_days=14),
                        ticket_price=Decimal("0.00"),
                        default_seats=0,
                        thumbnail_url=thumb_url,
                        video_url=None,
                        media_type="event",
                        booking_mode="external",
                        external_ticket_url=ticket_url,
                        organizer_name=venue_name[:160],
                        last_synced_at=synced_at,
                    )
                    if outcome == "created":
                        created += 1
                    else:
                        updated += 1

        db.commit()
        return SyncSummary(
            source="serpapi_google_events",
            created=created,
            updated=updated,
            skipped=skipped,
            total_processed=created + updated + skipped,
        )
