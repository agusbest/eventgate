import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.events.models import Event, TicketType


class Registration(models.Model):
    class Status(models.TextChoices):
        REGISTERED = "registered", "Registered"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.ForeignKey(Event, related_name="registrations", on_delete=models.CASCADE)
    ticket_type = models.ForeignKey(TicketType, related_name="registrations", on_delete=models.PROTECT)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="registrations", on_delete=models.CASCADE)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.REGISTERED)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # One active registration per user per event, enforced by the database.
            models.UniqueConstraint(
                fields=["event", "user"],
                condition=Q(status="registered"),
                name="uniq_active_registration_per_event_user",
            ),
        ]
        indexes = [models.Index(fields=["ticket_type", "status"])]


class CheckIn(models.Model):
    registration = models.OneToOneField(Registration, related_name="checkin", on_delete=models.CASCADE)
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    checked_in_at = models.DateTimeField(auto_now_add=True)
