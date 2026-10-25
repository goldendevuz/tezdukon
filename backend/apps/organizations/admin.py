from django.contrib import admin

from apps.organizations.models import Organization


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "plan", "is_active", "max_branches", "max_students", "created_at")
    list_filter = ("plan", "is_active")
    search_fields = ("name", "slug", "owner_phone")
    prepopulated_fields = {"slug": ("name",)}
