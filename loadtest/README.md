# Load tests (Locust)

Two scenarios against the real API:

| Scenario | Class | What it proves |
|---|---|---|
| Ticket rush | `RushUser` | 500 users buy at once for 100 tickets, exactly 100 sold, never more |
| Check-in burst | `CheckInUser` | 50 scanners, 2,000 attendees, repeat/forged scans, no errors, stable latency |

> **Use PostgreSQL.** SQLite has no `SELECT ... FOR UPDATE` and locks the whole file on writes,
> so results on SQLite say nothing about production behaviour.

## 0. Install Locust (separate from the app requirements)

```bash
pip install -r loadtest/requirements.txt
```

## A. Against Docker + PostgreSQL (local)

```bash
docker compose up --build -d
docker compose exec web python manage.py makemigrations accounts events registrations audit   # first time only
docker compose exec web python manage.py migrate
docker compose exec web python manage.py seed_loadtest --out /loadtest/data.json
```

## B. Against your Render deployment

Seed the remote database from your machine. Tokens are signed with `SECRET_KEY`, so use the **same** value as
the Render service (Environment tab), and Render's **External** database URL:

```bash
cd backend
export DATABASE_URL="<External Database URL from Render>"
export SECRET_KEY="<SECRET_KEY from the Render service>"
python manage.py seed_loadtest --out ../loadtest/data.json
cd ..
```

(PowerShell: `$env:DATABASE_URL="..."`; `$env:SECRET_KEY="..."`.)

## Run

```bash
# Scenario 1: ticket rush (all 500 users spawn at once)
locust -f loadtest/locustfile.py RushUser --headless -u 500 -r 500 -t 60s \
  --host http://localhost:8000 \
  --csv loadtest/results/rush --html loadtest/results/rush.html

# Re-seed before running it again (accounts that already bought are skipped otherwise)

# Scenario 2: check-in burst
locust -f loadtest/locustfile.py CheckInUser --headless -u 50 -r 10 -t 60s \
  --host http://localhost:8000 \
  --csv loadtest/results/checkin --html loadtest/results/checkin.html
```

For Render, replace `--host` with your service URL. Without `--headless` Locust serves a web UI on http://localhost:8089.

The rush run prints a **PASS/FAIL** line and sets a non-zero exit code on overselling or underselling.

## Verify on the server side

```bash
docker compose exec web python manage.py verify_loadtest      # Docker
cd backend && python manage.py verify_loadtest                # Render (env vars exported as above)
```

Reads the database directly: tickets sold <= quota, no duplicate registrations per user, check-in counts.

## Clean up

```bash
python manage.py seed_loadtest --cleanup
```

Removes every seeded user and event, which also invalidates the generated tokens. Do this after testing a deployed database.

## Tuning notes

- Per-user throttling (`THROTTLE_USER`, default 600/min) stays enabled, each simulated user has its own account.
- Seeded accounts have **unusable passwords**: tokens are minted directly, so you measure the API rather than password hashing.
- Free hosting tiers are small; the numbers reflect that hardware, so always record the environment next to the results.

## Results

Fill this in from `loadtest/results/*.html` after your own runs (environment, users, RPS, p50/p95, failures):

| Scenario | Environment | Users | Req/s | p50 | p95 | Failures | Result |
|---|---|---|---|---|---|---|---|
| Rush (100 tickets) | | | | | | | |
| Check-in | | | | | | | |
