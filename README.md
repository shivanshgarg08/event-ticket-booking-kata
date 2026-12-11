# Event Ticket Booking System

A full-stack Event Ticket Booking System built for the **Incubyte TDD Kata** using a FastAPI modular monolith backend, PostgreSQL with row-level locking, and a React + TypeScript + Tailwind CSS frontend.

---

## Features

- **Authentication & Role-Based Access Control (RBAC):** JWT Bearer authentication with `bcrypt` password hashing and `user` / `admin` roles (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`).
- **Multi-Filter Event Discovery:** Public event browsing (`GET /api/events`) with search by name/venue, category chips (`Music`, `Comedy`, `Tech`, `Arts`, `Sports`, `Festival`), date range, and price range filters.
- **Concurrency-Safe Bookings:** Atomic ticket reservations (`POST /api/events/{event_id}/book`) guarded by PostgreSQL `SELECT ... FOR UPDATE` row-level locks, past-event checks, seat availability checks, and immutable price snapshots (`NUMERIC(10, 2)`).
- **Atomic Cancellations:** Users can view their bookings (`GET /api/bookings/my`) and cancel confirmed bookings (`POST /api/bookings/{booking_id}/cancel`) before an event starts, atomically restoring available seats and preventing double cancellation (`409 Conflict`).
- **Admin Dashboard:** Admin-only CRUD management (`POST /api/events`, `PUT /api/events/{event_id}`, `DELETE /api/events/{event_id}`) with modal create/edit workflows and duplicate `event_code` protection.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 (Neon), Pytest, Ruff |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Vitest, Testing Library |
| **CI/CD** | GitHub Actions (PostgreSQL 16 service container, Ruff, Alembic, Pytest, `tsc --noEmit`, Vitest, Vite build) |

---

## Repository Structure

```text
event-ticket-booking-kata/
├── .github/workflows/ci.yml   # Backend + Frontend CI pipeline
├── AGENTS.md                  # Engineering invariants & TDD rules
├── ARCHITECTURE.md            # System architecture & booking sequence diagram
├── DATABASE_DESIGN.md         # PostgreSQL ERD & data integrity rationale
├── prompts/                   # Milestone prompts (M1–M4 Red/Green/UI phases)
├── backend/
│   ├── alembic/               # Database migrations (users, events, bookings)
│   ├── app/
│   │   ├── api/               # FastAPI routers & auth/DB dependencies
│   │   ├── core/              # Settings (Pydantic) & JWT/bcrypt security helpers
│   │   ├── db/                # SQLAlchemy engine, SessionLocal, Base
│   │   ├── models/            # ORM models (User, Event, Booking)
│   │   ├── schemas/           # Pydantic v2 request/response schemas
│   │   ├── services/          # Business logic (auth, events, atomic bookings)
│   │   └── main.py            # FastAPI app, CORSMiddleware, /api/health
│   ├── scripts/
│   │   └── seed_demo.py       # Idempotent local demo seed script
│   ├── tests/                 # Pytest integration & concurrency test suite
│   ├── .env.example           # Backend environment variable template
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/ & lib/        # Centralized JWT-authenticated API client & formatters
    │   ├── components/        # Navbar, EventCard, EventFormModal, ProtectedRoute
    │   ├── context/           # AuthContext
    │   ├── pages/             # HomePage, EventDetailPage, MyBookingsPage, Login, Register, AdminDashboard
    │   ├── tests/             # Vitest + React Testing Library test suite
    │   └── types/             # TypeScript API interfaces
    ├── .env.example           # Frontend environment variable template
    └── package.json
```

For deeper design details, see [ARCHITECTURE.md](ARCHITECTURE.md) and [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

---

## Local Setup & Running

### Prerequisites

- **Python 3.12+**
- **Node.js 20+** and **npm**
- **PostgreSQL 16** (local PostgreSQL instance or [Neon](https://neon.tech) database)

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies and configure environment variables:

```bash
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` with your PostgreSQL connection strings and a secure `JWT_SECRET_KEY`:

```env
DATABASE_URL=postgresql+psycopg://<user>:<password>@localhost:5432/event_booking
TEST_DATABASE_URL=postgresql+psycopg://<user>:<password>@localhost:5432/event_booking_test
JWT_SECRET_KEY=replace-with-a-secure-random-secret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
```

Run database migrations, seed local demo data, and start the API server:

```bash
alembic upgrade head
python scripts/seed_demo.py
uvicorn app.main:app --reload
```

The backend API will be available at `http://localhost:8000` (health check: `GET /api/health`).

#### Demo Accounts (Seeded by `seed_demo.py`)

`backend/scripts/seed_demo.py` is idempotent and seeds 2 demo accounts plus 6 upcoming events across all discovery categories (including 1 low-seat event and 1 sold-out event):

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@eventkata.dev` | `AdminPass123!` |
| **User** | `user@eventkata.dev` | `UserPass123!` |

### 2. Frontend Setup

In a new terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Ensure `frontend/.env` points to the running backend:

```env
VITE_API_BASE_URL=http://localhost:8000
```

The Vite dev server will run at `http://localhost:5173`.

---

## Running Tests, Linting & Builds

### Backend

Run inside `backend/` (with the virtual environment activated and `TEST_DATABASE_URL` pointing to a real PostgreSQL database):

```bash
# Lint backend source, tests, and scripts
ruff check app tests scripts

# Run full integration & concurrency test suite
pytest tests/ -v
```

> **Concurrency Test:** `tests/test_bookings.py::test_concurrent_bookings_prevent_overselling` spawns concurrent threads against PostgreSQL to verify that `SELECT ... FOR UPDATE` prevents overselling when multiple requests compete for the last available seats.

### Frontend

Run inside `frontend/`:

```bash
# TypeScript typecheck
npx tsc --noEmit

# Unit & component tests
npx vitest run

# Production bundle build
npm run build
```

---

## TDD & AI-Assisted Engineering Workflow

This project was built using **strict Red-Green-Refactor TDD** guided by explicit architectural invariants in [AGENTS.md](AGENTS.md) and milestone prompts stored in [`prompts/`](prompts/):

1. **M1 — Scaffold & CI:** FastAPI + Alembic + PostgreSQL setup ([`02-antigravity-m1-backend-scaffold.md`](prompts/02-antigravity-m1-backend-scaffold.md)) and React + Vite + Tailwind + GitHub Actions CI ([`03-antigravity-m1-frontend-ci.md`](prompts/03-antigravity-m1-frontend-ci.md)).
2. **M2 — Auth & Event Management (Red → Green):** Failing tests written first against real PostgreSQL, followed by minimal service/router implementations ([`04`](prompts/04-antigravity-m2-auth-red.md), [`05`](prompts/05-antigravity-m2-auth-green.md), [`06`](prompts/06-antigravity-m2-events-red.md), [`07`](prompts/07-antigravity-m2-events-green.md)).
3. **M3 — Atomic Bookings & Cancellations (Red → Green):** Row-locking concurrency tests and atomic booking/cancellation services ([`08`](prompts/08-antigravity-m3-bookings-red.md), [`09`](prompts/09-antigravity-m3-bookings-green.md)).
4. **M4 — Frontend UI & Admin Dashboard:** Auth flows, multi-filter discovery & booking UI, and admin CRUD dashboard ([`11`](prompts/11-antigravity-m4-core-auth.md), [`12`](prompts/12-antigravity-m4-discovery-booking.md), [`13`](prompts/13-antigravity-m4-admin-dashboard.md)).
5. **Continuous Integration:** Every push and pull request to `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml), verifying Ruff linting, Alembic migrations, Pytest with coverage against a live `postgres:16` service container, TypeScript typechecking, Vitest, and the Vite production build.
