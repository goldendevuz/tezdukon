from django.contrib import admin

from apps.scheduling.models import Room


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = ("name", "branch", "capacity", "floor", "is_active")
    list_filter = ("branch", "is_active")
    search_fields = ("name", "floor")
