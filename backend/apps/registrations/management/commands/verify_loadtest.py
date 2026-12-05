"""Server-side integrity check after a load test, independent of what the client saw."""
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Count

from apps.events.models import TicketType
from apps.registrations.models import CheckIn, Registration

from .seed_loadtest import CHECKIN_EVENT, RUSH_EVENT


class Command(BaseCommand):
    help = "Verify no overselling / duplicates after a load test."

    def handle(self, *args, **options):
        ticket = TicketType.objects.filter(event__name=RUSH_EVENT).first()
        if ticket is None:
            raise CommandError("No load-test data found. Run seed_loadtest first.")

        active = Registration.objects.filter(ticket_type=ticket, status=Registration.Status.REGISTERED)
        sold = active.count()
        duplicates = active.values("user").annotate(c=Count("id")).filter(c__gt=1).count()
        ci_regs = Registration.objects.filter(event__name=CHECKIN_EVENT).count()
        ci_done = CheckIn.objects.filter(registration__event__name=CHECKIN_EVENT).count()

        self.stdout.write(f"Rush: {sold}/{ticket.quota} tickets sold, {duplicates} users with duplicate registrations")
        self.stdout.write(f"Check-in: {ci_done}/{ci_regs} attendees checked in (each at most once by DB constraint)")

        problems = []
        if sold > ticket.quota:
            problems.append(f"OVERSOLD by {sold - ticket.quota}")
        if duplicates:
            problems.append(f"{duplicates} duplicate registrations")
        if problems:
            raise CommandError("; ".join(problems))
        self.stdout.write(self.style.SUCCESS("OK: no overselling, no duplicates."))
