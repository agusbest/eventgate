# EventGate

Event registration, ticketing and on-site check-in API. Built as a demo for a
Django/DRF + PostgreSQL + React contract role.

**Stack:** Django 5, DRF, PostgreSQL (SQLite for local dev), SimpleJWT, drf-spectacular. React + TypeScript frontend comes next.

## Run locally (SQLite, no Postgres needed)

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cd backend
python manage.py makemigrations accounts events registrations audit
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
pytest
```

With no `DATABASE_URL` set, the app uses `backend/db.sqlite3`.
Commit the generated `migrations/` folders.

- API docs (OpenAPI/Swagger): http://localhost:8000/api/docs/
- Admin: http://localhost:8000/admin/

## Run with PostgreSQL (optional)

```bash
docker compose up --build
```

(runs gunicorn with 4 workers, DEBUG off; first time run `makemigrations` inside the container, the files appear in `backend/`)

or set `DATABASE_URL=postgres://user:pw@host:5432/db` in your environment.

> The 20-thread overselling test is skipped on SQLite (no `SELECT ... FOR UPDATE`).
> Run `pytest` against PostgreSQL (Docker or CI) to execute it.

## Deploy to Render

1. Push the repo to GitHub, with `migrations/` committed.
2. In Render: **New > Blueprint**, pick the repo. `render.yaml` creates the web service and the PostgreSQL database and wires `DATABASE_URL`.
3. Optionally set `CORS_ALLOWED_ORIGINS` to your frontend URL.
4. Create an admin user from the Render shell: `cd backend && python manage.py createsuperuser`.

`build.sh` installs dependencies, collects static files and runs migrations on every deploy.

## Load testing

Locust scenarios (ticket rush and check-in burst) with automatic PASS/FAIL on overselling live in
[`loadtest/`](loadtest/README.md). Results table: see that README.

## Roles & permissions

| Role | Can do |
|---|---|
| attendee | sign up, register for tickets, see **only own** registrations + QR token |
| staff | check in attendees **only for events they are assigned to**; sees masked PII |
| organizer | manage events/tickets, reports, CSV export (audit-logged) |

Public signup always creates an attendee; staff/organizer are assigned in the admin.

## Design decisions

- **No overselling:** `register()` locks the `TicketType` row (`SELECT ... FOR UPDATE`) inside a transaction. Covered by a 20-thread concurrency test.
- **One active registration per user per event:** partial unique constraint in the DB, not just app code.
- **Idempotent check-in:** signed QR token (`django.core.signing`) + `get_or_create` on a OneToOne; scanning twice returns 200 with `already_checked_in=true`.
- **Privacy:** staff responses mask email; exports contain PII so they are organizer-only and written to an append-only `AuditLog`.
- **Business logic in `services.py`**, views stay thin, tests target the services and the permission matrix.
- **Streaming CSV export** with `.iterator()` so large events don't load into memory.

## Endpoints

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/signup/`, `/api/auth/token/`, `/api/auth/refresh/` | public |
| GET | `/api/events/` | any logged-in user (published only, unless organizer) |
| POST/PUT/DELETE | `/api/events/` | organizer |
| GET | `/api/events/{id}/report/`, `/api/events/{id}/export/` | organizer |
| GET/POST | `/api/registrations/` | attendee (own data) |
| POST | `/api/checkin/` | staff (assigned) / organizer |

## Roadmap

- [ ] React + TypeScript app (route per role, TanStack Query, offline scan queue)
- [x] Locust load test: ticket rush + check-in burst (record your results in `loadtest/README.md`)
- [ ] CI (GitHub Actions: pytest + schema check)
