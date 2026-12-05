from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ATTENDEE = "attendee", "Attendee"
        STAFF = "staff", "On-site staff"
        ORGANIZER = "organizer", "Organizer"

    role = models.CharField(max_length=12, choices=Role.choices, default=Role.ATTENDEE)
    phone = models.CharField(max_length=32, blank=True)  # PII

    @property
    def is_organizer(self):
        return self.role == self.Role.ORGANIZER

    @property
    def is_staff_member(self):
        return self.role == self.Role.STAFF
