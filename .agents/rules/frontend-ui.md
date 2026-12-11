**Objective:** Scaffold the React 18 + TypeScript + Vite + Tailwind CSS + Vitest frontend and create the GitHub Actions CI pipeline for both backend and frontend.

**Context:** Read `@AGENTS.md` and `@.agents/rules/frontend-ui.md` before planning.

**Files to Create:**
- `frontend/` scaffolded with Vite (`react-ts`), Tailwind CSS configured, Vitest + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom` configured.
- `frontend/src/api/client.ts` (base fetch/axios wrapper reading `VITE_API_BASE_URL` with Bearer JWT header support)
- `frontend/src/App.tsx` (minimal landing placeholder rendering "Event Ticket Booking System" styled with Tailwind)
- `frontend/src/App.test.tsx` (Vitest test verifying the heading renders)
- `frontend/.env.example` (`VITE_API_BASE_URL=http://localhost:8000`)
- `.github/workflows/ci.yml`:
  - Triggers on `push` and `pull_request` to `main`.
  - Job `backend-ci`: Python 3.12 + PostgreSQL 16 service container (`POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres`, `POSTGRES_DB=event_booking_test`), installs `backend/requirements.txt`, runs `ruff check`, `alembic upgrade head`, and `pytest --cov=app`.
  - Job `frontend-ci`: Node 20, runs `npm ci`, `npx tsc --noEmit`, `npm run test -- --run`, and `npm run build` in `frontend/`.

**Technical Constraints:**
- Use Tailwind CSS only (no Material UI or Bootstrap).
- Do NOT implement auth, event, or booking UI pages yet.
- Do NOT run `git commit` or `git push`.

**Verification Commands:**
1. Inside `frontend/`, run `npm run test -- --run`.
2. Inside `frontend/`, run `npx tsc --noEmit && npm run build`.
3. Report exact terminal outputs.