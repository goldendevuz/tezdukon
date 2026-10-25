"""
Celery beat davriy vazifalarini ro'yxatdan o'tkazadi.

CELERY_BEAT_SCHEDULER = DatabaseScheduler bo'lgani uchun jadval bazadan o'qiladi.
Buyruq idempotent: qayta ishga tushirilsa dublikat yaratmaydi.

    python manage.py seed_periodic_tasks [--dry-run]
"""

from django.core.management.base import BaseCommand
from django_celery_beat.models import CrontabSchedule, PeriodicTask

#: (nom, task yo'li, soat, daqiqa, tavsif)
SCHEDULES = [
    (
        "Muddati o'tgan hisob-fakturalarni belgilash",
        "apps.billing.tasks.mark_overdue_invoices_task",
        1, 0,
        "Har kuni 01:00 da to'lov muddati o'tganlarni OVERDUE qiladi",
        "*",
    ),
    (
        "Kechikish jarimalarini qo'llash",
        "apps.billing.tasks.apply_late_penalties_task",
        1, 30,
        "Har kuni 01:30 da OVERDUE hisob-fakturalarga jarima qo'shadi",
        "*",
    ),
    (
        "Egaga oylik analitik xulosa (Telegram)",
        "reports.send_owner_analytics_summary",
        9, 0,
        "Har oyning 1-kuni 09:00 da biznes egasiga analitik xulosa yuboradi",
        "1",
    ),
]


class Command(BaseCommand):
    help = "Celery beat davriy vazifalarini yaratadi (idempotent)"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Faqat ko'rsatadi, yozmaydi")

    def handle(self, *args, **options):
        dry = options["dry_run"]

        for name, task, hour, minute, description, dom in SCHEDULES:
            existing = PeriodicTask.objects.filter(name=name).first()
            if existing:
                self.stdout.write(f"  = mavjud: {name}")
                continue

            if dry:
                self.stdout.write(f"  + yaratiladi: {name} ({hour:02d}:{minute:02d}) → {task}")
                continue

            schedule, _ = CrontabSchedule.objects.get_or_create(
                minute=str(minute), hour=str(hour),
                day_of_week="*", day_of_month=dom, month_of_year="*",
            )
            PeriodicTask.objects.create(
                name=name, task=task, crontab=schedule, description=description,
            )
            self.stdout.write(self.style.SUCCESS(f"  + yaratildi: {name} ({hour:02d}:{minute:02d})"))

        if dry:
            self.stdout.write(self.style.WARNING("\nDry-run — hech narsa yozilmadi."))
