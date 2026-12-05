from django.db.models import Count, Q
from rest_framework import serializers

from .models import Event, TicketType


class TicketTypeSerializer(serializers.ModelSerializer):
    remaining = serializers.SerializerMethodField()

    class Meta:
        model = TicketType
        fields = ["id", "name", "price_idr", "quota", "remaining"]

    def get_remaining(self, obj):
        taken = getattr(obj, "taken", None)
        if taken is None:
            taken = obj.registrations.filter(status="registered").count()
        return max(obj.quota - taken, 0)


class EventSerializer(serializers.ModelSerializer):
    ticket_types = TicketTypeSerializer(many=True, read_only=True)

    class Meta:
        model = Event
        fields = ["id", "name", "venue", "starts_at", "ends_at", "is_published", "ticket_types"]

    def validate(self, attrs):
        starts = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends <= starts:
            raise serializers.ValidationError("ends_at must be after starts_at")
        return attrs


def annotate_taken(ticket_qs):
    return ticket_qs.annotate(taken=Count("registrations", filter=Q(registrations__status="registered")))
