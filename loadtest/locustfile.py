"""Load tests for EventGate (Locust).

Two scenarios, pick one by class name:

  RushUser     N attendees hit "buy" at the same moment for a limited quota, then browse.
               Pass criteria: tickets created == quota exactly, with zero server errors.
  CheckInUser  Gate staff scanning QR codes; includes repeat scans and forged tokens.

Data comes from `python manage.py seed_loadtest` (loadtest/data.json).
"""
import json
import os
import random

from locust import HttpUser, between, events, task
from locust.exception import StopUser

DATA_PATH = os.environ.get("LOADTEST_DATA", os.path.join(os.path.dirname(__file__), "data.json"))
with open(DATA_PATH) as f:
    DATA = json.load(f)

RUSH = DATA["rush"]
CHECKIN = DATA["checkin"]

# Each simulated user claims one distinct account (so per-user throttling behaves like production).
_rush_accounts = iter(range(len(RUSH["tokens"])))
_staff_accounts = iter(range(len(CHECKIN["staff_tokens"])))

stats = {"created": 0, "sold_out": 0, "already": 0, "errors": 0}


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


class RushUser(HttpUser):
    """Ticket rush: everyone tries to buy immediately on spawn."""

    wait_time = between(1, 3)

    def on_start(self):
        try:
            i = next(_rush_accounts)
        except StopIteration:
            raise StopUser()  # more users requested than seeded accounts
        self.client.headers.update(bearer(RUSH["tokens"][i]))
        self.buy()

    def buy(self):
        with self.client.post(
            "/api/registrations/",
            json={"ticket_type": RUSH["ticket_type_id"]},
            name="POST /api/registrations/ (buy)",
            catch_response=True,
        ) as resp:
            if resp.status_code == 201:
                stats["created"] += 1
                resp.success()
            elif resp.status_code == 409:  # sold out / already registered are expected outcomes
                detail = resp.json().get("detail", "") if resp.content else ""
                stats["already" if "Already" in detail else "sold_out"] += 1
                resp.success()
            else:
                stats["errors"] += 1  # 5xx, 401, 429...: the purchase outcome is unknown
                resp.failure(f"unexpected status {resp.status_code}")

    @task(3)
    def browse_events(self):
        self.client.get("/api/events/", name="GET /api/events/")

    @task(2)
    def my_tickets(self):
        self.client.get("/api/registrations/", name="GET /api/registrations/")


class CheckInUser(HttpUser):
    """One gate scanner. Repeat scans of the same QR are intentional (idempotency under load)."""

    wait_time = between(0.5, 1.5)

    def on_start(self):
        try:
            i = next(_staff_accounts)
        except StopIteration:
            raise StopUser()
        self.client.headers.update(bearer(CHECKIN["staff_tokens"][i]))

    @task(20)
    def scan(self):
        token = random.choice(CHECKIN["qr_tokens"])
        with self.client.post(
            "/api/checkin/", json={"token": token}, name="POST /api/checkin/ (valid)", catch_response=True
        ) as resp:
            if resp.status_code in (200, 201):  # 201 first scan, 200 repeat scan
                resp.success()
            else:
                resp.failure(f"unexpected status {resp.status_code}")

    @task(1)
    def scan_forged(self):
        with self.client.post(
            "/api/checkin/", json={"token": f"forged-{random.random()}"}, name="POST /api/checkin/ (forged)",
            catch_response=True,
        ) as resp:
            if resp.status_code == 400:
                resp.success()
            else:
                resp.failure(f"forged ticket should be rejected with 400, got {resp.status_code}")


@events.test_stop.add_listener
def verify_rush(environment, **kwargs):
    created, sold_out, already, errors = (stats[k] for k in ("created", "sold_out", "already", "errors"))
    attempts = created + sold_out + already + errors
    if attempts == 0:
        return  # not a rush run
    quota = RUSH["quota"]
    print(
        f"\n[rush] attempts={attempts} created={created} sold_out={sold_out} "
        f"already_registered={already} errors={errors} quota={quota}"
    )
    if errors:
        print(f"[rush] INVALID: {errors} purchase(s) got an error response, so the outcome cannot be judged. "
              "Check the server log (on SQLite expect 'database is locked'; use PostgreSQL for this test).")
        environment.process_exit_code = 1
    elif created > quota:
        print(f"[rush] FAIL: oversold by {created - quota}")
        environment.process_exit_code = 1
    elif already:
        print("[rush] NOTE: some accounts were already registered; re-run seed_loadtest before each rush run.")
        environment.process_exit_code = 1
    elif attempts < quota:
        print(f"[rush] INCONCLUSIVE: only {attempts} attempts for {quota} tickets; use more users than tickets.")
        environment.process_exit_code = 1
    elif created < quota:
        print(f"[rush] FAIL: undersold ({created}/{quota}) although demand exceeded quota")
        environment.process_exit_code = 1
    else:
        print(f"[rush] PASS: exactly {quota} tickets sold, nothing more, no errors")
