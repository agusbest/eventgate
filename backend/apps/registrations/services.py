"""Business rules live here, not in views, so they are easy to test."""
from django.core import signing
from django.db import transaction

from apps.events.models import StaffAssignment, TicketType

from .models import CheckIn, Registration

QR_SALT = "eventgate.qr"


class SoldOut(Exception):
    pass


class AlreadyRegistered(Exception):
    pass


class InvalidToken(Exception):
    pass


class NotAssigned(Exception):
    pass


@transaction.atomic
def register(user, ticket_type_id):
    """Create a registration without ever overselling.

    SELECT ... FOR UPDATE on the ticket type row serialises concurrent buyers of the
    same ticket type; the count below is therefore race-free.
    Raises TicketType.DoesNotExist, AlreadyRegistered or SoldOut.
    """
    ticket = (
        TicketType.objects.select_for_update()
        .select_related("event")
        .get(pk=ticket_type_id, event__is_published=True)
    )
    active = Registration.objects.filter(status=Registration.Status.REGISTERED)
    if active.filter(event=ticket.event, user=user).exists():
        raise AlreadyRegistered
    if active.filter(ticket_type=ticket).count() >= ticket.quota:
        raise SoldOut
    return Registration.objects.create(event=ticket.event, ticket_type=ticket, user=user)


def make_qr_token(registration):
    return signing.dumps({"r": str(registration.id)}, salt=QR_SALT)


@transaction.atomic
def check_in(staff, token):
    """Idempotent check-in. Returns (checkin, created)."""
    try:
        data = signing.loads(token, salt=QR_SALT)
    except signing.BadSignature:
        raise InvalidToken
    try:
        reg = (
            Registration.objects.select_for_update(of=("self",))
            .select_related("event", "user")
            .get(pk=data["r"], status=Registration.Status.REGISTERED)
        )
    except Registration.DoesNotExist:
        raise InvalidToken
    if not staff.is_organizer and not StaffAssignment.objects.filter(event=reg.event, user=staff).exists():
        raise NotAssigned
    checkin, created = CheckIn.objects.get_or_create(registration=reg, defaults={"staff": staff})
    return checkin, created
