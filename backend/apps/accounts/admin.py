from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class EventGateUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("EventGate", {"fields": ("role", "phone")}),)
    list_display = ("username", "email", "role", "is_active")
    list_filter = ("role", "is_active")
