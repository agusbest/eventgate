from django.contrib import admin

from .models import Event, StaffAssignment, TicketType


class TicketTypeInline(admin.TabularInline):
    model = TicketType
    extra = 0


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("name", "starts_at", "venue", "is_published")
    list_filter = ("is_published",)
    inlines = [TicketTypeInline]


admin.site.register(StaffAssignment)
