# StagePass — Event Ticket Booking System

A full-stack **StagePass** Event Ticket Booking & Discovery Platform built for the **Incubyte TDD Kata** using a FastAPI modular monolith backend, PostgreSQL with row-level locking, and a React 18 + TypeScript + Tailwind CSS frontend.

---


## Live Demo

- **Frontend (Vercel):** https://stagepass-app.vercel.app
- **API Docs (Swagger / Render):** https://stagepass-api-io3n.onrender.com/docs
- **Note:** The free-tier Render backend may take ~30–50 seconds to wake up on the first request after inactivity.

### Demo Credentials
## Screenshots

### Desktop Experience

| Event Discovery & Hero Carousel | Chronological RA List View & Filters |
| :---: | :---: |
| ![Home Discovery](docs/screenshots/01-home-discovery.jpg) | ![RA List View](docs/screenshots/02-ra-list-view.jpg) |

| Event Details & Seat Booking | My Bookings & Digital Ticket Passes |
| :---: | :---: |
| ![Event Booking](docs/screenshots/03-event-booking.jpg) | ![My Bookings](docs/screenshots/04-my-bookings.jpg) |

### Mobile Responsive View

<p align="center">
  <img src="docs/screenshots/05-mobile-view.jpg" alt="StagePass Mobile View" width="320" />
</p>

---

| Role | Email | Password |
| --- | --- | --- |
| **User** | `user@eventkata.dev` | `UserPass123!` |
| **Admin** | `admin@eventkata.dev` | `AdminPass123!` | 

---

## Architecture & Key Capabilities

- **Concurrency-Safe Booking Engine:** Atomic ticket reservations (`POST /api/events/{event_id}/book`) and cancellations (`POST /api/bookings/{booking_id}/cancel`) powered by PostgreSQL `SELECT ... FOR UPDATE` row-level locks, preventing overselling under concurrent load, enforcing past-event guards, preserving immutable price snapshots (`NUMERIC(10, 2)`), and rejecting double cancellations (`409 Conflict`).
- **Authentication & RBAC:** JWT Bearer authentication with `bcrypt` password hashing and `user` / `admin` roles (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`).
- **5-City India INR (`₹`) Catalog:** Localized discovery and pricing in Indian Rupees (`₹`) across **Delhi NCR**, **Mumbai**, **Bengaluru**, **Pune**, and **Hyderabad**.
- **Hybrid Internal Bookable vs. External Discovery Model:** Combines native StagePass bookable events (with real-time seat inventory and checkout) with external event discovery synced from **TMDB**, **SerpApi Google Events**, and **Ticketmaster** via admin sync endpoints (`/api/admin/sync`).
- **Editorial Discovery & Media UX:**
  - Auto-advancing **Hero Carousel** spotlighting featured events
  - **RA List View** and multi-filter discovery (search, city, category chips, date range, price range)
  - Strict genre-matched **Related Events** on event detail pages
  - Embedded **Media Trailers** and full **Booking History** management

  ### System Architecture

```mermaid
flowchart LR
    U[User Browser] -->|HTTPS| V[Vercel: React 18 + Vite SPA]
    V -->|REST API + JWT| R[Render: Dockerized FastAPI]
    R -->|SQLAlchemy + Row-Level Locks| DB[(PostgreSQL)]
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 (Neon / Docker), Pytest, Ruff |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Vitest, Testing Library |
| **Deployment** | Docker & Docker Compose (local), Render (backend), Vercel (frontend SPA), GitHub Actions CI |

---

## Repository Structure


```text
event-ticket-booking-kata/
├── .github/workflows/ci.yml   # Backend + Frontend CI pipeline
├── AGENTS.md                  # Engineering invariants & TDD rules
├── ARCHITECTURE.md            # System architecture & booking sequence diagram
├── DATABASE_DESIGN.md         # PostgreSQL ERD & data integrity rationale
├── docker-compose.yml         # One-command local PostgreSQL + Backend + Frontend stack
├── prompts/                   # Milestone prompts (M1–M7 Red/Green/UI audit trail)
├── backend/
│   ├── alembic/               # Database migrations (users, events, bookings)
│   ├── app/
│   │   ├── api/               # FastAPI routers & auth/DB dependencies
│   │   ├── core/              # Settings (Pydantic) & JWT/bcrypt security helpers
│   │   ├── db/                # SQLAlchemy engine, SessionLocal, Base
│   │   ├── models/            # ORM models (User, Event, Booking)
│   │   ├── schemas/           # Pydantic v2 request/response schemas
│   │   ├── services/          # Business logic (auth, events, atomic bookings, sync)
│   │   └── main.py            # FastAPI app, dynamic CORSMiddleware, /health & /api/health
│   ├── scripts/
│   │   └── seed_demo.py       # Idempotent local demo seed script
│   ├── tests/                 # Pytest integration & concurrency test suite
│   ├── Dockerfile             # Production & Compose container image
│   ├── .env.example           # Backend environment variable template
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/ & lib/        # Centralized JWT-authenticated API client & formatters
    │   ├── components/        # Navbar, HeroCarousel, EventCard, EventFormModal, ProtectedRoute
    │   ├── context/           # AuthContext
    │   ├── pages/             # HomePage, EventDetailPage, MyBookingsPage, Login, Register, AdminDashboard
    │   ├── tests/             # Vitest + React Testing Library test suite
    │   └── types/             # TypeScript API interfaces
    ├── Dockerfile             # Multi-stage Node 22 -> Nginx Alpine build
    ├── nginx.conf             # SPA fallback routing for Dockerized frontend
    ├── vercel.json            # Vercel SPA rewrite configuration
    ├── .env.example           # Frontend environment variable template
    └── package.json
```

For deeper design details, see [ARCHITECTURE.md](ARCHITECTURE.md) and [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

---

## Docker Compose (One-Command Local Stack)

Run PostgreSQL 16, the FastAPI backend (with automatic `alembic upgrade head`), and the Nginx-served React frontend together:

```bash
docker compose up --build
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:8000` (health checks: `GET /health` and `GET /api/health`)
- **PostgreSQL:** `localhost:5432` (`stagepass` / `stagepass_dev_password`, database `event_booking`)

To seed demo accounts and events inside the running backend container:

```bash
docker compose exec backend python scripts/seed_demo.py
```

---

## Local Setup (Without Docker)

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

Edit `backend/.env` with your PostgreSQL connection strings, CORS origins, and a secure `JWT_SECRET_KEY`:

```env
DATABASE_URL=postgresql+psycopg://<user>:<password>@localhost:5432/event_booking
TEST_DATABASE_URL=postgresql+psycopg://<user>:<password>@localhost:5432/event_booking_test
JWT_SECRET_KEY=replace-with-a-secure-random-secret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
TMDB_API_KEY=
TICKETMASTER_API_KEY=
SERPAPI_API_KEY=
```

Run database migrations, seed local demo data, and start the API server:

```bash
alembic upgrade head
python scripts/seed_demo.py
uvicorn app.main:app --reload
```

The backend API will be available at `http://localhost:8000` (health checks: `GET /health`, `GET /api/health`).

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

## Cloud Deployment (Render + Vercel)

1. **Backend (Render Web Service — Docker):**
   - Root Directory: `backend`
   - Health Check Path: `/health`
   - Environment Variables: `DATABASE_URL` (Neon/Render Postgres), `JWT_SECRET_KEY`, `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`, and optional `TMDB_API_KEY`, `TICKETMASTER_API_KEY`, `SERPAPI_API_KEY`.
2. **Frontend (Vercel):**
   - Root Directory: `frontend`
   - Build Command: `npm run build` / Output Directory: `dist`
   - Environment Variable: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
   - SPA routing is handled automatically by [`frontend/vercel.json`](frontend/vercel.json).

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
# Unit & component tests
npx vitest run

# Production bundle build
npm run build
```

---

## AI Engineering Audit Trail (`prompts/`)

This project was built using **strict Red-Green-Refactor TDD** guided by architectural invariants in [AGENTS.md](AGENTS.md). Every milestone prompt is archived in [`prompts/`](prompts/):

- **M1 — Scaffold & CI:** [`02-antigravity-m1-backend-scaffold.md`](prompts/02-antigravity-m1-backend-scaffold.md), [`03-antigravity-m1-frontend-ci.md`](prompts/03-antigravity-m1-frontend-ci.md)
- **M2 — Auth & Event Management (Red → Green):** [`04-antigravity-m2-auth-red.md`](prompts/04-antigravity-m2-auth-red.md), [`05-antigravity-m2-auth-green.md`](prompts/05-antigravity-m2-auth-green.md), [`06-antigravity-m2-events-red.md`](prompts/06-antigravity-m2-events-red.md), [`07-antigravity-m2-events-green.md`](prompts/07-antigravity-m2-events-green.md)
- **M3 — Atomic Bookings & Cancellations (Red → Green):** [`08-antigravity-m3-bookings-red.md`](prompts/08-antigravity-m3-bookings-red.md), [`09-antigravity-m3-bookings-green.md`](prompts/09-antigravity-m3-bookings-green.md)
- **M4 — Core UI, Discovery & Admin Dashboard:** [`11-antigravity-m4-core-auth.md`](prompts/11-antigravity-m4-core-auth.md), [`12-antigravity-m4-discovery-booking.md`](prompts/12-antigravity-m4-discovery-booking.md), [`13-antigravity-m4-admin-dashboard.md`](prompts/13-antigravity-m4-admin-dashboard.md), [`14-antigravity-final-polish.md`](prompts/14-antigravity-final-polish.md)
- **M5 — India 5-City INR Catalog & Media Enrichment:** [`15-antigravity-m5-backend-red.md`](prompts/15-antigravity-m5-backend-red.md), [`16-antigravity-m5-backend-green.md`](prompts/16-antigravity-m5-backend-green.md), [`17-antigravity-m5-frontend.md`](prompts/17-antigravity-m5-frontend.md)
- **M6 — Hybrid External Sync (TMDB, SerpApi, Ticketmaster):** [`18-antigravity-m6-sync-red.md`](prompts/18-antigravity-m6-sync-red.md), [`19-antigravity-m6-sync-green.md`](prompts/19-antigravity-m6-sync-green.md), [`20-antigravity-m6-frontend.md`](prompts/20-antigravity-m6-frontend.md), [`21-antigravity-m6-sync-fix.md`](prompts/21-antigravity-m6-sync-fix.md)
- **M7 — StagePass Editorial UI, Hero Carousel & Related Events:** [`22-antigravity-m7a-backend-red.md`](prompts/22-antigravity-m7a-backend-red.md), [`23-antigravity-m7a-backend-green.md`](prompts/23-antigravity-m7a-backend-green.md), [`24-antigravity-m7b-frontend.md`](prompts/24-antigravity-m7b-frontend.md), [`24-antigravity-m7b-frontend-polish.md`](prompts/24-antigravity-m7b-frontend-polish.md)
