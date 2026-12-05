from rest_framework import serializers

from .models import Registration
from .services import make_qr_token


def mask_email(email: str) -> str:
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    return f"{local[:2]}***@{domain}"


class RegistrationCreateSerializer(serializers.Serializer):
    ticket_type = serializers.IntegerField()


class RegistrationSerializer(serializers.ModelSerializer):
    """What an attendee sees about their own ticket."""

    qr_token = serializers.SerializerMethodField()
    event_name = serializers.CharField(source="event.name", read_only=True)
    ticket_name = serializers.CharField(source="ticket_type.name", read_only=True)

    class Meta:
        model = Registration
        fields = ["id", "event", "event_name", "ticket_name", "status", "qr_token", "created_at"]

    def get_qr_token(self, obj):
        return make_qr_token(obj)


class CheckInRequestSerializer(serializers.Serializer):
    token = serializers.CharField()


class CheckInResultSerializer(serializers.Serializer):
    """Staff see a masked view of the attendee: enough to verify, not enough to harvest."""

    attendee_name = serializers.SerializerMethodField()
    attendee_email = serializers.SerializerMethodField()
    ticket = serializers.CharField(source="registration.ticket_type.name")
    checked_in_at = serializers.DateTimeField()
    already_checked_in = serializers.BooleanField()

    def get_attendee_name(self, obj):
        user = obj.registration.user
        return user.get_full_name() or user.username

    def get_attendee_email(self, obj):
        return mask_email(obj.registration.user.email)
