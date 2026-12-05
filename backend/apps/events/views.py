import csv

from django.db.models import Count, Prefetch, Q
from django.http import StreamingHttpResponse
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.audit.models import log
from apps.registrations.models import Registration

from .models import Event, TicketType
from .permissions import IsOrganizer, IsOrganizerOrReadOnly
from .serializers import EventSerializer, annotate_taken


class EchoBuffer:
    def write(self, value):
        return value


class EventViewSet(viewsets.ModelViewSet):
    serializer_class = EventSerializer
    permission_classes = [IsOrganizerOrReadOnly]

    def get_queryset(self):
        qs = Event.objects.prefetch_related(
            Prefetch("ticket_types", queryset=annotate_taken(TicketType.objects.all()))
        )
        # Attendees and staff only ever see published events.
        if not self.request.user.is_organizer:
            qs = qs.filter(is_published=True)
        return qs

    @extend_schema(responses={200: dict})
    @action(detail=True, methods=["get"], permission_classes=[IsOrganizer])
    def report(self, request, pk=None):
        event = self.get_object()
        rows = (
            TicketType.objects.filter(event=event)
            .annotate(
                registered=Count("registrations", filter=Q(registrations__status="registered"), distinct=True),
                checked_in=Count(
                    "registrations",
                    filter=Q(registrations__status="registered", registrations__checkin__isnull=False),
                    distinct=True,
                ),
            )
            .values("id", "name", "quota", "registered", "checked_in")
        )
        return Response({"event": event.id, "ticket_types": list(rows)})

    @extend_schema(responses={200: bytes})
    @action(detail=True, methods=["get"], url_path="export", permission_classes=[IsOrganizer])
    def export(self, request, pk=None):
        """Streaming CSV export. Contains PII, so every export is audit-logged."""
        event = self.get_object()
        log(request.user, "export_registrations", target=f"event:{event.id}")

        qs = (
            Registration.objects.filter(event=event, status=Registration.Status.REGISTERED)
            .select_related("user", "ticket_type", "checkin")
            .order_by("created_at")
        )
        writer = csv.writer(EchoBuffer())

        def rows():
            yield writer.writerow(["registration_id", "name", "email", "phone", "ticket", "checked_in_at"])
            for r in qs.iterator(chunk_size=500):
                ci = getattr(r, "checkin", None)
                yield writer.writerow([
                    r.id, r.user.get_full_name(), r.user.email, r.user.phone,
                    r.ticket_type.name, ci.checked_in_at.isoformat() if ci else "",
                ])

        resp = StreamingHttpResponse(rows(), content_type="text/csv")
        resp["Content-Disposition"] = f'attachment; filename="event-{event.id}-registrations.csv"'
        return resp
