"""Idempotent local demo seed script for users, Delhi-NCR/India INR catalog, and sample bookings."""

from __future__ import annotations

import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.booking import Booking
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

LEGACY_USD_EVENT_CODES = (
    "EVT-MUSIC-001",
    "EVT-COMEDY-002",
    "EVT-TECH-003",
    "EVT-ARTS-004",
    "EVT-SPORTS-005",
    "EVT-FEST-006",
)


def _build_demo_events(now: datetime) -> list[dict[str, object]]:
    """Build 24 realistic 5-city India listings (movies + internal/external events) priced in INR."""
    return [
        # --- 6 Movies across Delhi NCR, Mumbai, Bengaluru, Hyderabad (₹250 - ₹590) ---
        {
            "event_code": "MOV-DEL-001",
            "name": "Dune: Part Two (IMAX 2D)",
            "venue": "PVR ICON: DLF Promenade, Vasant Kunj",
            "category": "Movies",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=2, hours=18),
            "ticket_price": Decimal("550.00"),
            "seats_available": 95,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
            "video_url": "https://www.youtube.com/watch?v=Way9Dexny3w",
            "media_type": "movie",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "PVR INOX",
        },
        {
            "event_code": "MOV-DEL-002",
            "name": "Interstellar: 10th Anniversary IMAX",
            "venue": "PVR Director's Cut, Ambience Mall Gurugram",
            "category": "Movies",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=3, hours=19),
            "ticket_price": Decimal("590.00"),
            "seats_available": 42,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
            "video_url": "https://www.youtube.com/watch?v=zSWdZVtXT7E",
            "media_type": "movie",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "PVR INOX",
        },
        {
            "event_code": "MOV-DEL-003",
            "name": "Oppenheimer (70mm Experience)",
            "venue": "Cinépolis: DLF Mall of India, Noida",
            "category": "Movies",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=4, hours=20),
            "ticket_price": Decimal("420.00"),
            "seats_available": 110,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
            "video_url": "https://www.youtube.com/watch?v=uYPbbksJxIg",
            "media_type": "movie",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "Cinépolis India",
        },
        {
            "event_code": "MOV-BLR-004",
            "name": "Spider-Man: Across the Spider-Verse",
            "venue": "INOX: Garuda Mall, Magrath Road, Bengaluru",
            "category": "Movies",
            "city": "Bengaluru",
            "date_time": now + timedelta(days=5, hours=16),
            "ticket_price": Decimal("320.00"),
            "seats_available": 78,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg",
            "video_url": "https://www.youtube.com/watch?v=cqGjhVJWtEg",
            "media_type": "movie",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "PVR INOX",
        },
        {
            "event_code": "MOV-HYD-005",
            "name": "The Batman (Dolby Atmos)",
            "venue": "AMB Cinemas, Gachibowli, Hyderabad",
            "category": "Movies",
            "city": "Hyderabad",
            "date_time": now + timedelta(days=6, hours=21),
            "ticket_price": Decimal("350.00"),
            "seats_available": 64,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/74xTEgt7R36Fpooo50r9T25onhq.jpg",
            "video_url": "https://www.youtube.com/watch?v=mqqft2x_Aa4",
            "media_type": "movie",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "AMB Cinemas",
        },
        {
            "event_code": "MOV-MUM-006",
            "name": "Everything Everywhere All at Once",
            "venue": "INOX: Jio World Drive, BKC Mumbai",
            "category": "Movies",
            "city": "Mumbai",
            "date_time": now + timedelta(days=7, hours=19),
            "ticket_price": Decimal("250.00"),
            "seats_available": 88,
            "thumbnail_url": "https://image.tmdb.org/t/p/w780/w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg",
            "video_url": "https://www.youtube.com/watch?v=wxN1T1uxQ2g",
            "media_type": "movie",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "PVR INOX",
        },
        # --- 18 Live Events across 5 Indian Cities (15 internal + 3 external) ---
        {
            "event_code": "DEL-MUS-001",
            "name": "Boxout Soundsystem: Late Night Boiler Room",
            "venue": "Auro Kitchen & Bar, Hauz Khas, New Delhi",
            "category": "Music",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=4, hours=22),
            "ticket_price": Decimal("1299.00"),
            "seats_available": 140,
            "thumbnail_url": "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
            "video_url": "https://www.youtube.com/watch?v=4NRXx6U8ABQ",
            "media_type": "event",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "StagePass Originals",
        },
        {
            "event_code": "DEL-COM-002",
            "name": "Samay & Friends: Unfiltered Stand-Up",
            "venue": "Siri Fort Auditorium, New Delhi",
            "category": "Comedy",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=6, hours=20),
            "ticket_price": Decimal("799.00"),
            "seats_available": 4,
            "thumbnail_url": "https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "LBB Experiences",
        },
        {
            "event_code": "DEL-TECH-003",
            "name": "AI & Distributed Systems Builders Conclave",
            "venue": "India Habitat Centre, Lodhi Road, New Delhi",
            "category": "Tech",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=10, hours=10),
            "ticket_price": Decimal("1499.00"),
            "seats_available": 120,
            "thumbnail_url": "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
            "video_url": "https://www.youtube.com/watch?v=aircAruvnKk",
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "StagePass Originals",
        },
        {
            "event_code": "DEL-ARTS-004",
            "name": "Qutub Nocturne: Projection & Sound Art",
            "venue": "Kiran Nadar Museum of Art, Saket, New Delhi",
            "category": "Arts",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=9, hours=18),
            "ticket_price": Decimal("499.00"),
            "seats_available": 0,
            "thumbnail_url": "https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "LBB Experiences",
        },
        {
            "event_code": "DEL-SPT-005",
            "name": "Delhi Capital Derby: Pro Football Night",
            "venue": "Jawaharlal Nehru Stadium, New Delhi",
            "category": "Sports",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=12, hours=19),
            "ticket_price": Decimal("999.00"),
            "seats_available": 450,
            "thumbnail_url": "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "District by Zomato",
        },
        {
            "event_code": "DEL-FEST-006",
            "name": "Zomaland & District Electronic Weekender",
            "venue": "Jawaharlal Nehru Stadium Grounds, New Delhi",
            "category": "Festival",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=18, hours=16),
            "ticket_price": Decimal("2499.00"),
            "seats_available": 600,
            "thumbnail_url": "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80",
            "video_url": "https://www.youtube.com/watch?v=21X5lGlDOfg",
            "media_type": "event",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "District by Zomato",
        },
        {
            "event_code": "GGN-MUS-007",
            "name": "CyberHub Sundowner: Indie & Vinyl Sessions",
            "venue": "DLF CyberHub Amphitheatre, Gurugram",
            "category": "Music",
            "city": "Delhi NCR",
            "date_time": now + timedelta(days=8, hours=17),
            "ticket_price": Decimal("699.00"),
            "seats_available": 180,
            "thumbnail_url": "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "Skillbox Live",
        },
        {
            "event_code": "MUM-FEST-008",
            "name": "Lollapalooza India Preview Night",
            "venue": "Jio World Garden, BKC, Mumbai",
            "category": "Festival",
            "city": "Mumbai",
            "date_time": now + timedelta(days=22, hours=18),
            "ticket_price": Decimal("4999.00"),
            "seats_available": 0,
            "thumbnail_url": "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
            "video_url": "https://www.youtube.com/watch?v=4NRXx6U8ABQ",
            "media_type": "event",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "external",
            "external_ticket_url": "https://in.bookmyshow.com/explore/events-mumbai",
            "organizer_name": "BookMyShow Live",
        },
        {
            "event_code": "MUM-ARTS-009",
            "name": "Kala Ghoda Twilight Heritage & Gallery Walk",
            "venue": "Jehangir Art Gallery Forecourt, Fort, Mumbai",
            "category": "Arts",
            "city": "Mumbai",
            "date_time": now + timedelta(days=11, hours=17),
            "ticket_price": Decimal("599.00"),
            "seats_available": 45,
            "thumbnail_url": "https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "LBB Experiences",
        },
        {
            "event_code": "MUM-COM-010",
            "name": "Bandra Comedy Collective: Late Show",
            "venue": "Habitat Comedy & Music Cafe, Khar, Mumbai",
            "category": "Comedy",
            "city": "Mumbai",
            "date_time": now + timedelta(days=13, hours=21),
            "ticket_price": Decimal("699.00"),
            "seats_available": 65,
            "thumbnail_url": "https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "StagePass Originals",
        },
        {
            "event_code": "BLR-TECH-011",
            "name": "Bengaluru Systems & Rust Meetup",
            "venue": "Indiranagar Social, Bengaluru",
            "category": "Tech",
            "city": "Bengaluru",
            "date_time": now + timedelta(days=11, hours=18),
            "ticket_price": Decimal("599.00"),
            "seats_available": 75,
            "thumbnail_url": "https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "Skillbox Live",
        },
        {
            "event_code": "BLR-COM-012",
            "name": "Koramangala Crowd Work Special",
            "venue": "The Underground Comedy Club, Bengaluru",
            "category": "Comedy",
            "city": "Bengaluru",
            "date_time": now + timedelta(days=15, hours=20),
            "ticket_price": Decimal("649.00"),
            "seats_available": 55,
            "thumbnail_url": "https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "LBB Experiences",
        },
        {
            "event_code": "BLR-MUS-013",
            "name": "Echoes of Earth: Bengaluru Acoustic Preview",
            "venue": "Embassy International Riding School, Bengaluru",
            "category": "Music",
            "city": "Bengaluru",
            "date_time": now + timedelta(days=19, hours=17),
            "ticket_price": Decimal("1899.00"),
            "seats_available": 0,
            "thumbnail_url": "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "external",
            "external_ticket_url": "https://www.skillboxes.com/events",
            "organizer_name": "Skillbox Live",
        },
        {
            "event_code": "PUN-FEST-014",
            "name": "NH7 Weekender: Pune Indie Showcase",
            "venue": "Mahalakshmi Lawns, Kharadi, Pune",
            "category": "Festival",
            "city": "Pune",
            "date_time": now + timedelta(days=16, hours=16),
            "ticket_price": Decimal("2199.00"),
            "seats_available": 0,
            "thumbnail_url": "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1200&q=80",
            "video_url": "https://www.youtube.com/watch?v=21X5lGlDOfg",
            "media_type": "event",
            "is_featured": True,
            "external_source": "manual",
            "booking_mode": "external",
            "external_ticket_url": "https://insider.in/pune",
            "organizer_name": "District by Zomato",
        },
        {
            "event_code": "PUN-MUS-015",
            "name": "Koregaon Park Vinyl & Lo-Fi Night",
            "venue": "antiSOCIAL, Viman Nagar, Pune",
            "category": "Music",
            "city": "Pune",
            "date_time": now + timedelta(days=9, hours=21),
            "ticket_price": Decimal("799.00"),
            "seats_available": 95,
            "thumbnail_url": "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "Skillbox Live",
        },
        {
            "event_code": "PUN-TECH-016",
            "name": "Pune Cloud Native & Platform Engineering Day",
            "venue": "JW Marriott Convention Hall, Senapati Bapat Road, Pune",
            "category": "Tech",
            "city": "Pune",
            "date_time": now + timedelta(days=14, hours=9),
            "ticket_price": Decimal("1199.00"),
            "seats_available": 140,
            "thumbnail_url": "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "StagePass Originals",
        },
        {
            "event_code": "HYD-SPT-017",
            "name": "Hyderabad Night Run & Stadium Cycling",
            "venue": "Gachibowli Athletic Stadium, Hyderabad",
            "category": "Sports",
            "city": "Hyderabad",
            "date_time": now + timedelta(days=14, hours=19),
            "ticket_price": Decimal("899.00"),
            "seats_available": 240,
            "thumbnail_url": "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "LBB Experiences",
        },
        {
            "event_code": "HYD-MUS-018",
            "name": "Jubilee Hills Sufi & Electronic Fusion",
            "venue": "Heart Cup Coffee, Jubilee Hills, Hyderabad",
            "category": "Music",
            "city": "Hyderabad",
            "date_time": now + timedelta(days=17, hours=20),
            "ticket_price": Decimal("1099.00"),
            "seats_available": 110,
            "thumbnail_url": "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80",
            "video_url": None,
            "media_type": "event",
            "is_featured": False,
            "external_source": "manual",
            "booking_mode": "internal",
            "organizer_name": "StagePass Originals",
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
    db.flush()
    return created, skipped


def seed_events(db: Session) -> tuple[int, int]:
    """Clean legacy USD demo rows and upsert 24 5-city India INR listings."""
    db.execute(delete(Event).where(Event.event_code.in_(LEGACY_USD_EVENT_CODES)))

    created = 0
    updated = 0
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)

    for item in _build_demo_events(now):
        existing = db.scalar(
            select(Event).where(Event.event_code == item["event_code"])
        )
        if existing is not None:
            for field, value in item.items():
                setattr(existing, field, value)
            updated += 1
            continue

        db.add(Event(**item))
        created += 1
    db.flush()
    return created, updated


def seed_bookings(db: Session) -> tuple[int, int]:
    """Seed 3 realistic sample bookings (2 confirmed, 1 cancelled) for user@eventkata.dev."""
    demo_user = db.scalar(select(User).where(User.email == "user@eventkata.dev"))
    if demo_user is None:
        return 0, 0

    existing_count = db.scalar(
        select(Booking.id).where(Booking.user_id == demo_user.id).limit(1)
    )
    if existing_count is not None:
        return 0, 3

    sample_specs = [
        ("MOV-DEL-001", 2, "confirmed", timedelta(days=-2)),
        ("DEL-MUS-001", 2, "confirmed", timedelta(days=-1)),
        ("DEL-TECH-003", 1, "cancelled", timedelta(days=-3)),
    ]

    created = 0
    skipped = 0
    now = datetime.now(UTC)

    for event_code, tickets, status_val, offset in sample_specs:
        event = db.scalar(select(Event).where(Event.event_code == event_code))
        if event is None:
            skipped += 1
            continue

        booking = Booking(
            user_id=demo_user.id,
            event_id=event.id,
            tickets=tickets,
            total_price=event.ticket_price * tickets,
            status=status_val,
            booked_at=now + offset,
        )
        db.add(booking)
        if status_val == "confirmed" and event.seats_available >= tickets:
            event.seats_available -= tickets
        created += 1

    return created, skipped


def main() -> None:
    """Run idempotent local demo seed."""
    with SessionLocal() as db:
        users_created, users_skipped = seed_users(db)
        events_created, events_updated = seed_events(db)
        bookings_created, bookings_skipped = seed_bookings(db)
        db.commit()

    print(
        f"Seed complete: "
        f"users(created={users_created}, skipped={users_skipped}), "
        f"events(created={events_created}, updated={events_updated}), "
        f"bookings(created={bookings_created}, skipped={bookings_skipped})"
    )


if __name__ == "__main__":
    main()
