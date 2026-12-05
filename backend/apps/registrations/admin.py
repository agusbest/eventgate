from django.contrib import admin

from .models import CheckIn, Registration


@admin.register(Registration)
class RegistrationAdmin(admin.ModelAdmin):
    list_display = ("id", "event", "ticket_type", "user", "status", "created_at")
    list_filter = ("event", "status")
    search_fields = ("user__username",)


admin.site.register(CheckIn)
