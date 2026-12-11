"""Idempotent local demo seed script for users and sample events."""

from __future__ import annotations

import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.event import Event
from app.models.user import User

DEMO_USERS: list[dict[str, str]] = [
    {
        "email": "admin@eventkata.dev",
        "full_name": "Demo Admin",
        "password": "AdminPass123!",
        "role": "admin",
    },
    {
        "email": "user@eventkata.dev",
        "full_name": "Demo User",
        "password": "UserPass123!",
        "role": "user",
    },
]


def _build_demo_events(now: datetime) -> list[dict[str, object]]:
    """Build 6 realistic upcoming sample events across varied categories."""
    return [
        {
            "event_code": "EVT-MUSIC-001",
            "name": "Midnight Synthwave Live",
            "venue": "The Echo Hall, San Francisco",
            "category": "Music",
            "date_time": now + timedelta(days=5, hours=3),
            "ticket_price": Decimal("49.50"),
            "seats_available": 120,
        },
        {
            "event_code": "EVT-COMEDY-002",
            "name": "Late Night Stand-Up Showcase",
            "venue": "Cellar Comedy Club, New York",
            "category": "Comedy",
            "date_time": now + timedelta(days=8, hours=4),
            "ticket_price": Decimal("28.00"),
            "seats_available": 4,
        },
        {
            "event_code": "EVT-TECH-003",
            "name": "Distributed Systems & AI Summit",
            "venue": "Moscone West, San Francisco",
            "category": "Tech",
            "date_time": now + timedelta(days=14, hours=1),
            "ticket_price": Decimal("149.00"),
            "seats_available": 85,
        },
        {
            "event_code": "EVT-ARTS-004",
            "name": "Neon Light & Sound Exhibition",
            "venue": "Tate Modern Turbine Hall, London",
            "category": "Arts",
            "date_time": now + timedelta(days=10, hours=2),
            "ticket_price": Decimal("35.00"),
            "seats_available": 0,
        },
        {
            "event_code": "EVT-SPORTS-005",
            "name": "Metro City Derby Finals",
            "venue": "Harborfront Arena, Seattle",
            "category": "Sports",
            "date_time": now + timedelta(days=18, hours=5),
            "ticket_price": Decimal("75.00"),
            "seats_available": 200,
        },
        {
            "event_code": "EVT-FEST-006",
            "name": "Solstice Electronic Weekender",
            "venue": "Red Rocks Amphitheatre, Morrison",
            "category": "Festival",
            "date_time": now + timedelta(days=25, hours=6),
            "ticket_price": Decimal("115.00"),
            "seats_available": 350,
        },
    ]


def seed_users(db: Session) -> tuple[int, int]:
    """Create demo admin and user accounts if they do not already exist."""
    created = 0
    skipped = 0
    for item in DEMO_USERS:
        existing = db.scalar(select(User).where(User.email == item["email"]))
        if existing is not None:
            skipped += 1
            continue

        user = User(
            email=item["email"],
            full_name=item["full_name"],
            password_hash=hash_password(item["password"]),
            role=item["role"],
        )
        db.add(user)
        created += 1
    return created, skipped


def seed_events(db: Session) -> tuple[int, int]:
    """Create 6 sample upcoming events if their event codes do not already exist."""
    created = 0
    skipped = 0
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)

    for item in _build_demo_events(now):
        existing = db.scalar(
            select(Event).where(Event.event_code == item["event_code"])
        )
        if existing is not None:
            skipped += 1
            continue

        event = Event(**item)
        db.add(event)
        created += 1
    return created, skipped


def main() -> None:
    """Run idempotent local demo seed."""
    with SessionLocal() as db:
        users_created, users_skipped = seed_users(db)
        events_created, events_skipped = seed_events(db)
        db.commit()

    print(
        f"Seed complete: "
        f"users(created={users_created}, skipped={users_skipped}), "
        f"events(created={events_created}, skipped={events_skipped})"
    )


if __name__ == "__main__":
    main()
