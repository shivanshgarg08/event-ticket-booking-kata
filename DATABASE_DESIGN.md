# Database Design — Event Ticket Booking System

## 1. Engine & Migration Strategy
- **Database:** PostgreSQL 16 (Neon in production, PostgreSQL 16 service container in CI, real PostgreSQL locally—no in-memory database).
- **ORM & Migrations:** SQLAlchemy 2.0 + Alembic. Every schema change is versioned via Alembic migrations.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : makes
    EVENTS ||--o{ BOOKINGS : receives

    USERS {
        uuid id PK
        varchar email UK "NOT NULL"
        varchar full_name "NOT NULL"
        varchar password_hash "NOT NULL"
        varchar role "user | admin, DEFAULT user"
        timestamptz created_at "DEFAULT NOW()"
    }

    EVENTS {
        uuid id PK
        varchar event_code UK "NOT NULL, INDEXED"
        varchar name "NOT NULL"
        varchar venue "NOT NULL"
        varchar category "NOT NULL"
        timestamptz date_time "NOT NULL, INDEXED"
        numeric ticket_price "NUMERIC(10,2), CHECK >= 0"
        int seats_available "CHECK >= 0"
        timestamptz created_at "DEFAULT NOW()"
        timestamptz updated_at "DEFAULT NOW()"
    }

    BOOKINGS {
        uuid id PK
        uuid user_id FK "NOT NULL, INDEXED"
        uuid event_id FK "NOT NULL, INDEXED"
        int tickets "CHECK >= 1"
        numeric total_price "NUMERIC(10,2), snapshot"
        varchar status "confirmed | cancelled"
        timestamptz booked_at "DEFAULT NOW()"
    }
```

## 3. Data Integrity & Design Rationale
1. **UTC Timestamps (`TIMESTAMPTZ`):** All event schedules and booking timestamps are stored in UTC to prevent timezone drift when enforcing "no past event bookings" and "cancel only before event starts."
2. **Exact Monetary Arithmetic (`NUMERIC(10, 2)`):** Ticket prices and totals use PostgreSQL `NUMERIC` (Python `Decimal`) rather than `FLOAT` to avoid floating-point rounding inaccuracies.
3. **Immutable Price Snapshots:** `bookings.total_price` stores `ticket_price * tickets` at booking time so subsequent Admin price updates never alter historical booking records.
4. **Database-Level Guardrails:**
   - `UNIQUE` constraint on `users.email` and `events.event_code`.
   - `CHECK (ticket_price >= 0)`, `CHECK (seats_available >= 0)`, and `CHECK (tickets >= 1)` enforce invariants even at the storage layer.
   - Indexes on `events.event_code`, `events.date_time`, `bookings.user_id`, and `bookings.event_id` optimize upcoming-event queries, searches, and user booking lookups.