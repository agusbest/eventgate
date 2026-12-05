from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import log
from apps.events.models import TicketType

from . import services
from .models import Registration
from .serializers import (CheckInRequestSerializer, CheckInResultSerializer,
                          RegistrationCreateSerializer, RegistrationSerializer)


class IsStaffOrOrganizer(permissions.BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and (u.is_staff_member or u.is_organizer))


class RegistrationListCreateView(APIView):
    @extend_schema(responses=RegistrationSerializer(many=True))
    def get(self, request):
        # Object-level scoping: a user can only ever list their own registrations.
        qs = Registration.objects.filter(user=request.user).select_related("event", "ticket_type")
        return Response(RegistrationSerializer(qs, many=True).data)

    @extend_schema(request=RegistrationCreateSerializer, responses={201: RegistrationSerializer})
    def post(self, request):
        ser = RegistrationCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            reg = services.register(request.user, ser.validated_data["ticket_type"])
        except TicketType.DoesNotExist:
            return Response({"detail": "Ticket not found."}, status=status.HTTP_404_NOT_FOUND)
        except services.AlreadyRegistered:
            return Response({"detail": "Already registered for this event."}, status=status.HTTP_409_CONFLICT)
        except services.SoldOut:
            return Response({"detail": "Sold out."}, status=status.HTTP_409_CONFLICT)
        return Response(RegistrationSerializer(reg).data, status=status.HTTP_201_CREATED)


class CheckInView(APIView):
    permission_classes = [IsStaffOrOrganizer]

    @extend_schema(request=CheckInRequestSerializer, responses=CheckInResultSerializer)
    def post(self, request):
        ser = CheckInRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            checkin, created = services.check_in(request.user, ser.validated_data["token"])
        except services.InvalidToken:
            return Response({"detail": "Invalid ticket."}, status=status.HTTP_400_BAD_REQUEST)
        except services.NotAssigned:
            return Response({"detail": "You are not assigned to this event."}, status=status.HTTP_403_FORBIDDEN)

        log(request.user, "check_in" if created else "check_in_repeat", target=f"registration:{checkin.registration_id}")
        checkin.already_checked_in = not created
        return Response(
            CheckInResultSerializer(checkin).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
