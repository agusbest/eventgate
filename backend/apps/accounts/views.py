from rest_framework import generics, permissions
from rest_framework.throttling import AnonRateThrottle

from .serializers import MeSerializer, SignupSerializer


class SignupThrottle(AnonRateThrottle):
    rate = "10/min"


class SignupView(generics.CreateAPIView):
    serializer_class = SignupSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [SignupThrottle]


class MeView(generics.RetrieveAPIView):
    """Who am I? The frontend uses the role to pick the right screens."""

    serializer_class = MeSerializer

    def get_object(self):
        return self.request.user
