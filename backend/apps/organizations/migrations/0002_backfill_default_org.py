"""
§2.2 Backfill — mavjud ma'lumotni standart tashkilotga biriktirish.

Reversible: orqaga qaytarilsa organization FK'lar NULL bo'ladi, tashkilot
o'chiriladi (ma'lumot yo'qolmaydi).
"""

from django.db import migrations


DEFAULT_NAME = "BogchaCRM"
DEFAULT_SLUG = "bogchacrm"


def create_default_org(apps, schema_editor):
    Organization = apps.get_model("organizations", "Organization")
    Branch = apps.get_model("branches", "Branch")
    User = apps.get_model("users", "User")

    org, _ = Organization.objects.get_or_create(
        slug=DEFAULT_SLUG,
        defaults={
            "name": DEFAULT_NAME,
            "plan": "ENTERPRISE",
            "is_active": True,
            "max_branches": 1000,
            "max_students": 100000,
            "max_file_mb": 50,
        },
    )

    Branch.objects.filter(organization__isnull=True).update(organization=org)
    User.objects.filter(organization__isnull=True).update(organization=org)


def reverse(apps, schema_editor):
    Organization = apps.get_model("organizations", "Organization")
    Branch = apps.get_model("branches", "Branch")
    User = apps.get_model("users", "User")

    Branch.objects.filter(organization__slug=DEFAULT_SLUG).update(organization=None)
    User.objects.filter(organization__slug=DEFAULT_SLUG).update(organization=None)
    Organization.objects.filter(slug=DEFAULT_SLUG).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("organizations", "0001_initial"),
        ("branches", "0003_branch_organization"),
        ("users", "0003_user_organization"),
    ]

    operations = [
        migrations.RunPython(create_default_org, reverse),
    ]
