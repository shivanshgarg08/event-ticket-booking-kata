---
trigger: glob
globs: "backend/**"
description: FastAPI, PostgreSQL, SQLAlchemy, and Pytest TDD rules
---

# Backend & TDD Standards
- Use `TIMESTAMPTZ` (UTC) for all date/time columns and `NUMERIC(10, 2)` (`Decimal`) for prices.
- Enforce DB-level integrity: `UNIQUE` on `events.event_code`, `CHECK (seats_available >= 0)`, `CHECK (tickets >= 1)`.
- Use `SELECT ... FOR UPDATE` inside a transaction for booking and cancellation to prevent race conditions.
- Snapshot `total_price = event.ticket_price * tickets` at booking time.
- Return clear, structured HTTP errors: `400` (business rule violation), `401` (unauthenticated), `403` (forbidden/not admin or not owner), `404` (not found), `409` (duplicate `event_code` or double cancellation), `422` (schema validation).
- Never weaken or delete failing Pytest tests to make a suite pass.