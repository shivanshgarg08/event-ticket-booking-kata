"""Admin-only routes for syncing external movie and event catalogs."""

from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.db.session import get_db
from app.models.user import User
from app.services.catalog_sync_service import CatalogSyncService

router = APIRouter(tags=["admin-sync"])


class SyncSummaryResponse(BaseModel):
    """Summary of an external catalog sync run."""

    source: str
    created: int
    updated: int
    skipped: int
    total_processed: int


@router.post("/movies", response_model=SyncSummaryResponse)
def sync_movies(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    region: str = "IN",
    city: str = "Delhi NCR",
    limit: int = Query(default=10, ge=1, le=50),
) -> SyncSummaryResponse:
    """Sync now-playing movies from TMDB into local INR-priced movie events (admin only)."""
    summary = CatalogSyncService.sync_tmdb_movies(
        db,
        region=region,
        city=city,
        limit=limit,
    )
    return SyncSummaryResponse(**asdict(summary))


@router.post("/events", response_model=SyncSummaryResponse)
def sync_events(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    city: str | None = None,
    country_code: str = "IN",
    limit: int = Query(default=10, ge=1, le=50),
) -> SyncSummaryResponse:
    """Sync live events from Ticketmaster Discovery into local INR-priced events (admin only)."""
    summary = CatalogSyncService.sync_ticketmaster_events(
        db,
        city=city,
        country_code=country_code,
        limit=limit,
    )
    return SyncSummaryResponse(**asdict(summary))


@router.post("/india-events", response_model=SyncSummaryResponse)
def sync_india_events(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    city: str = "Delhi NCR",
    limit: int = Query(default=10, ge=1, le=50),
) -> SyncSummaryResponse:
    """Sync 5-city Indian events from SerpApi Google Events as external listings (admin only)."""
    summary = CatalogSyncService.sync_india_events_serpapi(
        db,
        city=city,
        limit=limit,
    )
    return SyncSummaryResponse(**asdict(summary))
