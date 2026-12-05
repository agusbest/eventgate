from django.urls import path

from .views import CheckInView, RegistrationListCreateView

urlpatterns = [
    path("registrations/", RegistrationListCreateView.as_view()),
    path("checkin/", CheckInView.as_view()),
]
