from django.conf import settings
from django.db import models
from django.db.models import CheckConstraint, Q


class Event(models.Model):
    name = models.CharField(max_length=200)
    venue = models.CharField(max_length=200, blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_published = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["starts_at"]
        constraints = [CheckConstraint(condition=Q(ends_at__gt=models.F("starts_at")), name="event_ends_after_start")]

    def __str__(self):
        return self.name


class TicketType(models.Model):
    event = models.ForeignKey(Event, related_name="ticket_types", on_delete=models.CASCADE)
    name = models.CharField(max_length=100)
    price_idr = models.PositiveIntegerField(default=0)
    quota = models.PositiveIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["event", "name"], name="uniq_ticket_name_per_event")]

    def __str__(self):
        return f"{self.event} - {self.name}"


class StaffAssignment(models.Model):
    """Which staff member may check people in for which event."""

    event = models.ForeignKey(Event, related_name="staff_assignments", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="assignments", on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["event", "user"], name="uniq_staff_per_event")]
