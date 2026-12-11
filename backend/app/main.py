from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.admin_sync import router as admin_sync_router
from app.api.routes.auth import router as auth_router
from app.api.routes.bookings import router as bookings_router
from app.api.routes.events import router as events_router
from app.core.config import settings

app = FastAPI(title="Event Ticket Booking API")

DEFAULT_LOCAL_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
allowed_origins = list(dict.fromkeys(settings.cors_origins_list or DEFAULT_LOCAL_ORIGINS))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/auth")
app.include_router(events_router, prefix="/api/events")
app.include_router(bookings_router, prefix="/api/bookings")
app.include_router(admin_sync_router, prefix="/api/admin/sync")


@app.get("/health")
def root_health_check() -> dict[str, str]:
    """Return service health status for Render/Docker health checks."""
    return {"status": "ok"}


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok"}
