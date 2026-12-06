"""Create demo accounts and one demo event so the app can be tried right away.

    python manage.py seed_demo                      # local dev
    python manage.py seed_demo --force --reset ...  # deployed demo (see build.sh, SEED_DEMO=1)

Safe to run repeatedly. It refuses to run when DEBUG is off unless --force is given, because the
attendee/staff passwords are public.

The organizer can export every registrant's personal data, so on a deployed database its password is
NOT the public one: it is read from DEMO_ORGANIZER_PASSWORD, and the account is skipped if that is unset.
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

        # Local: everything uses the public password. Deployed: the organizer needs its own secret.
        organizer_password = os.environ.get("DEMO_ORGANIZER_PASSWORD") or (PASSWORD if settings.DEBUG else None)

        users, skipped = {}, []
        for username, role, first, last in ACCOUNTS:
            if role == User.Role.ORGANIZER and organizer_password is None:
                skipped.append(username)
                continue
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
        self.stdout.write(f"  Password for demo_staff and demo_attendee: {PASSWORD}")
        for username, role, *_ in ACCOUNTS:
            if username in users:
                self.stdout.write(f"  {role.label:<15} {username}")
        for username in skipped:
            self.stdout.write(self.style.WARNING(f"  Skipped {username}: set DEMO_ORGANIZER_PASSWORD to create it."))
