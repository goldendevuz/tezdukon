"""
Mavjud xodimlarni kpi_enabled=True bilan ko'chirish.

Ilgari KPI bonusi HAR DOIM maoshga qo'shilardi. Endi u ixtiyoriy (kpi_enabled).
Mavjud xodimlarга True qo'yamiz — xatti-harakat o'zgarmaydi.
"""

from django.db import migrations


def enable_kpi(apps, schema_editor):
    Employee = apps.get_model("employees", "Employee")
    Employee.objects.update(kpi_enabled=True)


def reverse(apps, schema_editor):
    Employee = apps.get_model("employees", "Employee")
    Employee.objects.update(kpi_enabled=False)


class Migration(migrations.Migration):
    dependencies = [
        ("employees", "0004_employee_kpi_enabled_employee_per_child_rate_and_more"),
    ]

    operations = [
        migrations.RunPython(enable_kpi, reverse),
    ]
