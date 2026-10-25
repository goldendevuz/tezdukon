from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.html import format_html

from apps.users.models import User, UserRole


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ["phone", "full_name", "role_badge", "branch", "is_active", "is_staff", "date_joined"]
    list_filter = ["role", "is_active", "is_staff", "branch"]
    search_fields = ["phone", "first_name", "last_name", "email"]
    ordering = ["last_name", "first_name"]
    readonly_fields = ["date_joined", "last_login"]

    fieldsets = (
        ("Asosiy", {"fields": ("phone", "password")}),
        ("Shaxsiy ma'lumot", {"fields": ("first_name", "last_name", "middle_name", "email", "avatar")}),
        ("Rol va filial", {"fields": ("role", "branch")}),
        ("Ruxsatlar", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Vaqt", {"fields": ("date_joined", "last_login"), "classes": ("collapse",)}),
    )
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": ("phone", "first_name", "last_name", "role", "branch", "password1", "password2"),
        }),
    )

    def role_badge(self, obj):
        colors = {
            UserRole.OWNER: "#8b5cf6",
            UserRole.SUPER_ADMIN: "#7c3aed",
            UserRole.BRANCH_ADMIN: "#2563eb",
            UserRole.ADMIN: "#0891b2",
            UserRole.ACCOUNTANT: "#059669",
            UserRole.TEACHER: "#16a34a",
            UserRole.ASSISTANT_TEACHER: "#65a30d",
            UserRole.RECEPTIONIST: "#d97706",
            UserRole.HR_MANAGER: "#dc2626",
            UserRole.PARENT: "#c026d3",
            UserRole.STUDENT: "#db2777",
            UserRole.STAFF: "#6b7280",
            UserRole.AUDITOR: "#92400e",
        }
        color = colors.get(obj.role, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px; font-size:11px;">{}</span>',
            color,
            obj.get_role_display(),
        )
    role_badge.short_description = "Rol"
