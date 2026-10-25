"""§2.2 Mavjud kurslarni standart tashkilotga biriktirish."""

from django.db import migrations


def backfill(apps, schema_editor):
    Course = apps.get_model("courses", "Course")
    Organization = apps.get_model("organizations", "Organization")

    org = Organization.objects.filter(slug="bogchacrm").first()
    if org:
        Course.objects.filter(organization__isnull=True).update(organization=org)


def reverse(apps, schema_editor):
    Course = apps.get_model("courses", "Course")
    Organization = apps.get_model("organizations", "Organization")

    org = Organization.objects.filter(slug="bogchacrm").first()
    if org:
        Course.objects.filter(organization=org).update(organization=None)


class Migration(migrations.Migration):
    dependencies = [
        ("courses", "0003_course_organization"),
        ("organizations", "0002_backfill_default_org"),
    ]

    operations = [
        migrations.RunPython(backfill, reverse),
    ]
