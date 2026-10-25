from django.contrib import admin

from apps.health.models import (
    HealthProfile,
    MedicationAdministration,
    MedicationOrder,
    Vaccination,
)


@admin.register(HealthProfile)
class HealthProfileAdmin(admin.ModelAdmin):
    list_display = ("student", "blood_group", "has_medical_certificate", "certificate_valid_until")
    list_filter = ("blood_group", "has_medical_certificate")
    search_fields = ("student__first_name", "student__last_name")
    autocomplete_fields = ("student",)


@admin.register(Vaccination)
class VaccinationAdmin(admin.ModelAdmin):
    list_display = ("student", "name", "dose_number", "given_date", "next_due_date")
    list_filter = ("name",)
    search_fields = ("student__first_name", "student__last_name", "name")
    date_hierarchy = "given_date"


class MedicationAdministrationInline(admin.TabularInline):
    model = MedicationAdministration
    extra = 0
    readonly_fields = ("given_at", "dose_given", "given_by", "note", "created_at")
    can_delete = False


@admin.register(MedicationOrder)
class MedicationOrderAdmin(admin.ModelAdmin):
    list_display = (
        "student", "medication_name", "dosage", "status",
        "parent_consent", "start_date", "end_date", "responsible",
    )
    list_filter = ("status", "parent_consent")
    search_fields = ("student__first_name", "student__last_name", "medication_name")
    inlines = [MedicationAdministrationInline]

    def has_delete_permission(self, request, obj=None):
        # Tibbiy yozuv o'chirilmaydi — bekor qilinadi.
        return False


@admin.register(MedicationAdministration)
class MedicationAdministrationAdmin(admin.ModelAdmin):
    list_display = ("order", "given_at", "dose_given", "given_by")
    date_hierarchy = "given_at"

    def has_delete_permission(self, request, obj=None):
        return False
