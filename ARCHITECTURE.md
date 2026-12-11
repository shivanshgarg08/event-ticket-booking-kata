# System Architecture — Event Ticket Booking System

## 1. Architectural Style
This application follows a **Modular Monolith** architecture with strict separation of concerns:
- **Routers (`backend/app/api/`)**: HTTP transport, request parsing, status codes, and dependency injection only. No business rules or raw DB queries.
- **Services (`backend/app/services/`)**: Core domain logic (ticket availability checks, past-event guards, price snapshotting, atomic booking/cancellation, RBAC enforcement).
- **Models & Persistence (`backend/app/models/`, `backend/app/db/`)**: SQLAlchemy 2.0 ORM definitions, PostgreSQL transactions, and Alembic migrations.
- **Frontend (`frontend/src/`)**: React 18 + TypeScript + Tailwind CSS SPA communicating with the backend via a centralized JWT-authenticated API client.

## 2. System & CI/CD Topology

```mermaid
flowchart TD
    Dev[Developer + Antigravity] -->|Git Push| GH[GitHub Repo]
    GH -->|Triggers| CI[GitHub Actions CI<br/>Postgres 16 + Pytest + Vitest + Build]
    CI -->|CD on main| Vercel[Vercel: React + Tailwind SPA]
    CI -->|CD on main| Railway[Railway: FastAPI Modular Monolith]
    User[Browser: User / Admin] -->|HTTPS| Vercel
    Vercel -->|REST JSON + Bearer JWT| Railway
    Railway -->|SQLAlchemy + Row Locks| Neon[(Neon PostgreSQL)]
```

## 3. Atomic Booking & Concurrency Lifecycle
To prevent race-condition overselling when multiple users book the final seats simultaneously, booking and cancellation execute inside a PostgreSQL transaction using row-level locking (`SELECT ... FOR UPDATE`).

```mermaid
sequenceDiagram
    participant C as React Client
    participant R as FastAPI Router
    participant S as BookingService
    participant DB as PostgreSQL

    C->>R: POST /api/events/{id}/book {tickets: 2} + JWT
    R->>S: book_tickets(user_id, event_id, tickets=2)
    S->>DB: BEGIN TRANSACTION
    S->>DB: SELECT * FROM events WHERE id = ? FOR UPDATE
    DB-->>S: Event Row (Locked)
    alt Event not found
        S-->>R: 404 Not Found
    else Event date_time <= NOW()
        S-->>R: 400 Event has already started
    else tickets > seats_available
        S-->>R: 400 Insufficient seats available
    else Valid Booking
        S->>DB: UPDATE events SET seats_available = seats_available - 2
        S->>DB: INSERT INTO bookings (total_price = ticket_price * 2, status = 'confirmed')
        S->>DB: COMMIT
        DB-->>S: Booking Record
        S-->>R: 201 Created (BookingResponse)
    end
    R-->>C: JSON Response
```

## 4. Key Architectural Decisions
- **Modular Monolith over Microservices:** Keeps transactional booking atomic, testing deterministic, and operations simple without sacrificing clean module boundaries.
- **PostgreSQL Row Locking over Redis:** Solves concurrent seat-booking integrity natively via ACID transactions without introducing unnecessary infrastructure overhead.
- **Strict API Error Semantics:** `400` (business rule violation), `401` (unauthenticated), `403` (unauthorized role/ownership), `404` (resource not found), `409` (duplicate `event_code` or double cancellation), `422` (Pydantic validation failure).