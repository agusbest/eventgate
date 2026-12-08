"""Create demo accounts and one demo event so the app can be tried right away.

    python manage.py seed_demo                      # local dev
    python manage.py seed_demo --force --reset ...  # deployed demo (see build.sh, SEED_DEMO=1)

Safe to run repeatedly. It refuses to run when DEBUG is off unless --force is given, because the
demo passwords are public.

All three demo accounts use the public password. To keep the organizer private on a deployment, set
DEMO_ORGANIZER_PASSWORD to a secret value (and hide its button with VITE_HIDE_DEMO_ORGANIZER=true).
"""
import os
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounts.models import User
from apps.events.models import Event, StaffAssignment, TicketType
from apps.registrations.models import Registration

PASSWORD = "Demo-Pass-123"
EVENT_NAME = "EventGate Demo Expo"

ACCOUNTS = [
    ("demo_organizer", User.Role.ORGANIZER, "Dewi", "Organizer"),
    ("demo_staff", User.Role.STAFF, "Budi", "Gate"),
    ("demo_attendee", User.Role.ATTENDEE, "Sari", "Attendee"),
]


class Command(BaseCommand):
    help = "Create demo users (organizer, staff, attendee) and a published demo event."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="allow when DEBUG is off (throwaway databases only)")
        parser.add_argument("--reset", action="store_true", help="delete the demo event's registrations and move it to tomorrow")
        parser.add_argument("--regular-quota", type=int, default=5)
        parser.add_argument("--vip-quota", type=int, default=2)

    def handle(self, *args, **options):
        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "Refusing to create accounts with a public password while DEBUG=0. "
                "Use --force only on a throwaway database."
            )

        organizer_password = os.environ.get("DEMO_ORGANIZER_PASSWORD") or PASSWORD

        users = {}
        for username, role, first, last in ACCOUNTS:
            user, _ = User.objects.get_or_create(username=username)
            user.role = role
            user.first_name, user.last_name = first, last
            user.email = f"{username}@example.com"
            user.set_password(organizer_password if role == User.Role.ORGANIZER else PASSWORD)
            user.save()
            users[username] = user

        now = timezone.now()
        event = Event.objects.filter(name=EVENT_NAME).first()
        if event is None:
            event = Event(name=EVENT_NAME, venue="Jakarta Convention Center")
            options["reset"] = True  # a new event always gets fresh dates
        event.is_published = True
        if options["reset"]:
            event.starts_at = now + timedelta(days=1)
            event.ends_at = now + timedelta(days=2)
        event.save()

        if options["reset"]:
            Registration.objects.filter(event=event).delete()  # check-ins are removed by cascade

        TicketType.objects.update_or_create(
            event=event, name="Regular", defaults={"price_idr": 0, "quota": options["regular_quota"]}
        )
        TicketType.objects.update_or_create(
            event=event, name="VIP", defaults={"price_idr": 250000, "quota": options["vip_quota"]}
        )
        StaffAssignment.objects.get_or_create(event=event, user=users["demo_staff"])

        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        self.stdout.write(
            f"  Event: {event.name} (id {event.id}), tickets: Regular x{options['regular_quota']}, VIP x{options['vip_quota']}"
        )
        private = "DEMO_ORGANIZER_PASSWORD" if os.environ.get("DEMO_ORGANIZER_PASSWORD") else None
        self.stdout.write(f"  Public password: {PASSWORD}" + (f" (organizer uses {private})" if private else ""))
        for username, role, *_ in ACCOUNTS:
            self.stdout.write(f"  {role.label:<15} {username}")
