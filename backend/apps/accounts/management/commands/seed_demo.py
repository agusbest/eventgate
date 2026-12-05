"""Create demo accounts and one demo event so the app can be tried right away.

    python manage.py seed_demo

Safe to run repeatedly (it resets the demo passwords). It refuses to run when DEBUG is off, because the
passwords are public: never create these accounts on a deployed database.
"""
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounts.models import User
from apps.events.models import Event, StaffAssignment, TicketType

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

    def handle(self, *args, **options):
        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "Refusing to create accounts with a public password while DEBUG=0. "
                "Use --force only on a throwaway database."
            )

        users = {}
        for username, role, first, last in ACCOUNTS:
            user, _ = User.objects.get_or_create(username=username)
            user.role = role
            user.first_name, user.last_name = first, last
            user.email = f"{username}@example.com"
            user.set_password(PASSWORD)
            user.save()
            users[username] = user

        event = Event.objects.filter(name=EVENT_NAME).first()
        if event is None:
            now = timezone.now()
            event = Event.objects.create(
                name=EVENT_NAME,
                venue="Jakarta Convention Center",
                starts_at=now + timedelta(days=1),
                ends_at=now + timedelta(days=2),
                is_published=True,
            )
        elif not event.is_published:
            event.is_published = True
            event.save(update_fields=["is_published"])

        TicketType.objects.get_or_create(event=event, name="Regular", defaults={"price_idr": 0, "quota": 5})
        TicketType.objects.get_or_create(event=event, name="VIP", defaults={"price_idr": 250000, "quota": 2})
        StaffAssignment.objects.get_or_create(event=event, user=users["demo_staff"])

        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        self.stdout.write(f"  Event: {event.name} (id {event.id}), tickets: Regular x5, VIP x2")
        self.stdout.write(f"  Password for all demo users: {PASSWORD}")
        for username, role, *_ in ACCOUNTS:
            self.stdout.write(f"  {role.label:<15} {username}")
