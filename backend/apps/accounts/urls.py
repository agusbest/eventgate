from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import MeView, SignupView

urlpatterns = [
    path("auth/signup/", SignupView.as_view()),
    path("auth/me/", MeView.as_view()),
    path("auth/token/", TokenObtainPairView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
]
