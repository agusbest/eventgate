"""Create (or remove) data for the Locust load test.

Users get an *unusable* password and the command mints JWTs directly, so:
  * seeding thousands of users is fast (no password hashing),
  * the load test measures the API, not PBKDF2 on the login endpoint,
  * the seeded accounts cannot be logged into with a password.

Tokens are signed with SECRET_KEY, so when seeding a remote database
(e.g. Render) use the same SECRET_KEY as the deployed service.
"""
import json
from datetime import timedelta
from pathlib import Path

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User
from apps.events.models import Event, StaffAssignment, TicketType
from apps.registrations import services
from apps.registrations.models import Registration

USER_PREFIX = "lt_"
EVENT_PREFIX = "[loadtest]"
RUSH_EVENT = f"{EVENT_PREFIX} Ticket Rush"
CHECKIN_EVENT = f"{EVENT_PREFIX} Check-in Burst"


def cleanup():
    events = Event.objects.filter(name__startswith=EVENT_PREFIX)
    Registration.objects.filter(event__in=events).delete()
    events.delete()
    User.objects.filter(username__startswith=USER_PREFIX).delete()


def make_users(kind, count, role, password_hash):
    User.objects.bulk_create(
        [
            User(
                username=f"{USER_PREFIX}{kind}_{i}",
                email=f"{USER_PREFIX}{kind}_{i}@loadtest.invalid",
                first_name="Load",
                last_name=f"{kind.title()} {i}",
                role=role,
                password=password_hash,
            )
            for i in range(count)
        ],
        batch_size=500,
    )
    return list(User.objects.filter(username__startswith=f"{USER_PREFIX}{kind}_").order_by("id"))


def access_token(user):
    token = AccessToken.for_user(user)
    token.set_exp(lifetime=timedelta(hours=2))
    return str(token)


class Command(BaseCommand):
    help = "Seed load-test data and write tokens to a JSON file (or --cleanup to remove it)."

    def add_arguments(self, parser):
        parser.add_argument("--out", default="../loadtest/data.json")
        parser.add_argument("--rush-users", type=int, default=500, help="attendees competing for tickets")
        parser.add_argument("--quota", type=int, default=100, help="tickets available in the rush")
        parser.add_argument("--checkin-users", type=int, default=2000, help="pre-registered attendees")
        parser.add_argument("--staff", type=int, default=50, help="gate staff accounts")
        parser.add_argument("--cleanup", action="store_true", help="delete all load-test data and exit")

    def handle(self, *args, **o):
        cleanup()
        if o["cleanup"]:
            self.stdout.write(self.style.SUCCESS("Load-test data removed."))
            return

        unusable = make_password(None)
        now = timezone.now()

        # --- Scenario 1: ticket rush -------------------------------------------
        rush_event = Event.objects.create(
            name=RUSH_EVENT, venue="Load Arena", starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=2), is_published=True,
        )
        rush_ticket = TicketType.objects.create(event=rush_event, name="Rush", quota=o["quota"])
        rush_users = make_users("rush", o["rush_users"], User.Role.ATTENDEE, unusable)

        # --- Scenario 2: check-in burst ----------------------------------------
        ci_event = Event.objects.create(
            name=CHECKIN_EVENT, venue="Load Arena", starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=2), is_published=True,
        )
        ci_ticket = TicketType.objects.create(event=ci_event, name="General", quota=o["checkin_users"])
        ci_users = make_users("ci", o["checkin_users"], User.Role.ATTENDEE, unusable)
        staff = make_users("staff", o["staff"], User.Role.STAFF, unusable)

        regs = [Registration(event=ci_event, ticket_type=ci_ticket, user=u) for u in ci_users]
        Registration.objects.bulk_create(regs, batch_size=500)  # uuid pks are set client-side
        StaffAssignment.objects.bulk_create([StaffAssignment(event=ci_event, user=u) for u in staff])

        data = {
            "rush": {
                "event_id": rush_event.id,
                "ticket_type_id": rush_ticket.id,
                "quota": rush_ticket.quota,
                "tokens": [access_token(u) for u in rush_users],
            },
            "checkin": {
                "event_id": ci_event.id,
                "staff_tokens": [access_token(u) for u in staff],
                "qr_tokens": [services.make_qr_token(r) for r in regs],
            },
        }
        out = Path(o["out"])
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(data))

        self.stdout.write(self.style.SUCCESS(
            f"Seeded: {len(rush_users)} rush users competing for {o['quota']} tickets; "
            f"{len(regs)} pre-registered attendees, {len(staff)} staff. Wrote {out}"
        ))
        self.stdout.write("Tokens expire in 2 hours. Remove everything afterwards with --cleanup.")
