# Load tests (Locust)

Two scenarios against the real API:

| Scenario       | Class         | What it proves                                                                                      |
| -------------- | ------------- | --------------------------------------------------------------------------------------------------- |
| Ticket rush    | `RushUser`    | N users buy at the same moment for a limited quota: exactly `quota` tickets are sold, never more    |
| Check-in burst | `CheckInUser` | Gate scanners with repeat and forged scans: no server errors, each attendee checked in at most once |

> **Use PostgreSQL.** SQLite has no `SELECT ... FOR UPDATE` and locks the whole file on writes, so results on
> SQLite say nothing about production behaviour.

## 0. Install Locust (separate from the app requirements)

```bash
pip install -r loadtest/requirements.txt
```

## A. Against Docker + PostgreSQL (local)

```bash
docker compose up --build -d
docker compose exec web python manage.py seed_loadtest --out /loadtest/data.json
```

## B. Against your Render deployment

Seed the remote database from your machine. Tokens are signed with `SECRET_KEY`, so use the **same** value as
the API service (Environment tab), and the **External** URL of the database that service uses:

```bash
export DATABASE_URL="<External Database URL from Render>"
export SECRET_KEY="<SECRET_KEY of the API service>"
cd backend
python manage.py seed_loadtest --rush-users 100 --quota 30 --checkin-users 500 --staff 20 --out ../loadtest/data.json
cd ..
```

(PowerShell: `$env:DATABASE_URL="..."`.) Open `https://<api>/api/docs/` in a browser first: free web services sleep when idle.

## Run

`--host` is the API origin only: `https://`, no trailing slash, no `/api`.

```bash
# Scenario 1: ticket rush (100 users spawn at once, 30 tickets)
locust -f loadtest/locustfile.py RushUser --headless -u 100 -r 100 -t 30s \
  --host https://<api> --csv loadtest/results/rush --html loadtest/results/rush.html

# Seed again before re-running a rush: accounts that already bought are skipped otherwise

# Scenario 2: check-in burst (20 scanners, 500 pre-registered attendees)
locust -f loadtest/locustfile.py CheckInUser --headless -u 20 -r 5 -t 60s \
  --host https://<api> --csv loadtest/results/checkin --html loadtest/results/checkin.html
```

The rush run prints one verdict line:

| Verdict        | Meaning                                                                             |
| -------------- | ----------------------------------------------------------------------------------- |
| `PASS`         | exactly `quota` tickets sold, no errors                                             |
| `FAIL`         | oversold or undersold                                                               |
| `INVALID`      | some purchases got an error response (5xx, 404...), so the outcome cannot be judged |
| `INCONCLUSIVE` | fewer attempts than tickets: use more users than tickets                            |

## Verify on the server side

```bash
cd backend && python manage.py verify_loadtest
```

Reads the database directly: tickets sold <= quota, no duplicate registrations per user, check-in counts.

## Clean up

```bash
cd backend
python manage.py seed_loadtest --cleanup
cd ..
rm -f loadtest/data.json
unset DATABASE_URL SECRET_KEY
```

Removes every seeded user and event, which also invalidates the generated tokens. Run `unset` too: while
`DATABASE_URL` is exported, `runserver` and `seed_demo` in that terminal write to the Render database.

## Tuning notes

- Per-user throttling (`THROTTLE_USER`, default 600/min) stays enabled; each simulated user has its own account.
- Seeded accounts have **unusable passwords**: tokens are minted directly, so you measure the API, not password hashing.
- `backend/gunicorn.conf.py` sets the number of workers and threads (default 2 x 4). With a single sync worker,
  requests never overlap and the row lock would not really be exercised.

## Results

Run on 2026-12-08.

**Environment:** Render free plan (web service + free PostgreSQL), Singapore region. Locust ran on a Windows PC over
the public internet, so latencies include network round trips. App server: gunicorn, configured in
`backend/gunicorn.conf.py` (default 2 workers x 4 threads).

### Correctness

| Scenario       | Setup                                                                                         | Outcome                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Ticket rush    | 100 users buying at once for 30 tickets                                                       | 30 created, 70 sold out, 0 errors. Database check: 30/30 sold, 0 duplicate registrations   |
| Check-in burst | 20 scanners for 60 s over 500 pre-registered attendees, with repeat and forged scans mixed in | Database check: 401/500 attendees checked in (scans are random), none twice, no duplicates |

### Performance

Generated by `python loadtest/summarize_results.py` from the Locust CSV files.

<!-- RESULTS:START -->

**Ticket rush** (from `results/rush_stats.csv`)

| Endpoint                       | Requests | Failures | Req/s | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| ------------------------------ | -------- | -------- | ----- | -------- | -------- | -------- | -------- |
| GET /api/events/               | 295      | 0        | 10.1  | 2800     | 4500     | 4997     | 4998     |
| GET /api/registrations/        | 201      | 0        | 6.9   | 2800     | 4600     | 4900     | 4987     |
| POST /api/registrations/ (buy) | 100      | 0        | 3.4   | 3400     | 5300     | 5691     | 5692     |
| **All requests**               | 596      | 0        | 20.3  | 2800     | 4800     | 5300     | 5692     |

**Check-in burst** (from `results/checkin_stats.csv`)

| Endpoint                    | Requests | Failures | Req/s | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| --------------------------- | -------- | -------- | ----- | -------- | -------- | -------- | -------- |
| POST /api/checkin/ (forged) | 38       | 0        | 0.6   | 220      | 530      | 530      | 532      |
| POST /api/checkin/ (valid)  | 790      | 0        | 13.3  | 410      | 720      | 820      | 856      |
| **All requests**            | 828      | 0        | 14.0  | 410      | 720      | 820      | 856      |

<!-- RESULTS:END -->

**Reading the numbers.** Correctness is the point of these runs: no errors in either scenario, exactly 30 of
30 tickets sold, and each check-in recorded once. Latency is dominated by the environment. When 100 users
arrived at once the free instance handled roughly 20 requests per second (p50 2.8 s, p95 4.8 s for all
requests, including plain list endpoints), which is consistent with requests queueing on a small instance; this
was not profiled. The steady check-in load (20 scanners, about 14 requests per second) stayed under 1 s at p95.
Locust ran remotely, so every request also includes network round-trip time.

### Limits of this test

- One run per scenario on a small free-tier instance; the numbers describe this environment only.
- The rush was tested with 100 concurrent buyers. Higher load and multiple server instances were not tested.
