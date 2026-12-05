import threading
from datetime import timedelta

import pytest
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.events.models import Event, StaffAssignment, TicketType
from apps.registrations import services
from apps.registrations.models import Registration


@pytest.fixture
def event(db):
    now = timezone.now()
    return Event.objects.create(name="Expo", starts_at=now, ends_at=now + timedelta(days=1), is_published=True)


@pytest.fixture
def ticket(event):
    return TicketType.objects.create(event=event, name="Regular", quota=2)


def make_user(name, role=User.Role.ATTENDEE):
    return User.objects.create_user(username=name, email=f"{name}@example.com", password="pw-12345-xyz", role=role)


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def test_cannot_register_twice(ticket):
    u = make_user("a")
    services.register(u, ticket.id)
    with pytest.raises(services.AlreadyRegistered):
        services.register(u, ticket.id)


def test_sold_out(ticket):
    services.register(make_user("a"), ticket.id)
    services.register(make_user("b"), ticket.id)
    with pytest.raises(services.SoldOut):
        services.register(make_user("c"), ticket.id)


@pytest.mark.skipif(
    connection.vendor != "postgresql",
    reason="needs real row locking (SELECT ... FOR UPDATE); SQLite does not support it",
)
@pytest.mark.django_db(transaction=True)
def test_no_overselling_under_concurrency(event):
    ticket = TicketType.objects.create(event=event, name="Rush", quota=5)
    users = [make_user(f"u{i}") for i in range(20)]
    results = []

    def worker(user):
        try:
            services.register(user, ticket.id)
            results.append("ok")
        except services.SoldOut:
            results.append("sold_out")
        finally:
            connection.close()

    threads = [threading.Thread(target=worker, args=(u,)) for u in users]
    [t.start() for t in threads]
    [t.join() for t in threads]

    assert results.count("ok") == 5
    assert Registration.objects.filter(ticket_type=ticket, status="registered").count() == 5


def test_checkin_is_idempotent_and_masks_pii(ticket):
    attendee = make_user("alice")
    staff = make_user("gate", User.Role.STAFF)
    StaffAssignment.objects.create(event=ticket.event, user=staff)
    reg = services.register(attendee, ticket.id)
    token = services.make_qr_token(reg)
    c = client_for(staff)

    first = c.post("/api/checkin/", {"token": token}, format="json")
    second = c.post("/api/checkin/", {"token": token}, format="json")

    assert first.status_code == 201 and second.status_code == 200
    assert second.data["already_checked_in"] is True
    assert "alice@example.com" not in str(first.data)  # staff never see the full email
    assert first.data["attendee_email"] == "al***@example.com"


def test_staff_not_assigned_is_forbidden(ticket):
    reg = services.register(make_user("alice"), ticket.id)
    outsider = make_user("other", User.Role.STAFF)
    res = client_for(outsider).post("/api/checkin/", {"token": services.make_qr_token(reg)}, format="json")
    assert res.status_code == 403


def test_forged_token_rejected(ticket):
    staff = make_user("gate", User.Role.STAFF)
    res = client_for(staff).post("/api/checkin/", {"token": "forged"}, format="json")
    assert res.status_code == 400


def test_attendee_cannot_checkin_or_export(ticket):
    attendee = make_user("alice")
    c = client_for(attendee)
    assert c.post("/api/checkin/", {"token": "x"}, format="json").status_code == 403
    assert c.get(f"/api/events/{ticket.event_id}/export/").status_code == 403


def test_attendee_only_sees_own_registrations(ticket):
    a, b = make_user("a"), make_user("b")
    services.register(a, ticket.id)
    res = client_for(b).get("/api/registrations/")
    assert res.status_code == 200 and res.data == []


def test_organizer_export_is_audited(ticket):
    from apps.audit.models import AuditLog

    services.register(make_user("a"), ticket.id)
    org = make_user("boss", User.Role.ORGANIZER)
    res = client_for(org).get(f"/api/events/{ticket.event_id}/export/")
    assert res.status_code == 200
    b"".join(res.streaming_content)
    assert AuditLog.objects.filter(action="export_registrations", user=org).exists()
