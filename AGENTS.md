# Project Rules: Event Ticket Booking System (Incubyte TDD Kata)

## Tech Stack
- Backend: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL (Neon), Pytest.
- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Vitest.

## Core Engineering Invariants
1. Strict TDD: Never write production code before a failing test exists unless explicitly instructed.
2. Separation of Concerns: FastAPI routers handle HTTP only. All business rules live in `services/`. All DB queries live in `models/` or `repositories/`.
3. Real Database Only: Never use SQLite `:memory:` or mock databases for integration/API tests.
4. No Unrequested Scope: Only modify files explicitly listed in the prompt. Never install new dependencies without asking.
5. No Auto-Commits: Never run `git commit` or `git push`. The developer handles all Git commits manually.
6. Verification Required: Always run the specified test/build command after editing and report exact output.
7. Security: Never hardcode secrets or commit `.env` files.