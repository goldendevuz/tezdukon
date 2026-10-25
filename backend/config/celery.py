"""Celery configuration for Bogcha CRM."""

import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("bogcha")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# ─── Celery Beat Schedules ────────────────────────────────────
app.conf.beat_schedule = {
    # Teacher har kuni ertalab 08:00 da bugungi darslar eslatmasi
    "teacher-daily-lessons-reminder": {
        "task": "apps.notifications.tasks.send_teacher_daily_lessons_task",
        "schedule": crontab(hour=8, minute=0),
        "options": {"queue": "notifications"},
    },
    # Ota-onalarga 09:00 da to'lov eslatmasi
    "parent-payment-reminders": {
        "task": "apps.notifications.tasks.send_payment_reminder_task",
        "schedule": crontab(hour=9, minute=0),
        "options": {"queue": "notifications"},
    },
    # 10:00 da admin kutilayotgan to'lovlar eslatmasi
    "admin-expected-payments": {
        "task": "apps.notifications.tasks.send_admin_expected_payments_task",
        "schedule": crontab(hour=10, minute=0),
        "options": {"queue": "notifications"},
    },
    # Har 30 daqiqada davomat kiritilmagan teacherlarga reminder
    "missing-attendance-check": {
        "task": "apps.notifications.tasks.notify_missing_attendance_task",
        "schedule": crontab(minute="*/30"),
        "options": {"queue": "notifications"},
    },
    # 18:00 da kunlik filial hisoboti
    "daily-branch-report": {
        "task": "apps.reports.tasks.send_daily_branch_report_task",
        "schedule": crontab(hour=18, minute=0),
        "options": {"queue": "reports"},
    },
    # 19:00 da ota-onalarga davomat xulosasi
    "parent-attendance-summary": {
        "task": "apps.notifications.tasks.send_parent_attendance_summary_task",
        "schedule": crontab(hour=19, minute=0),
        "options": {"queue": "notifications"},
    },
    # Har kuni qarzdorlik eslatmasi
    "daily-debt-reminders": {
        "task": "apps.notifications.tasks.send_debt_reminder_task",
        "schedule": crontab(hour=11, minute=0),
        "options": {"queue": "notifications"},
    },
    # Har oyning 1-sanasida to'lov eslatmasi
    "monthly-payment-reminder-1st": {
        "task": "apps.notifications.tasks.send_monthly_payment_reminder_task",
        "schedule": crontab(day_of_month=1, hour=9, minute=0),
        "options": {"queue": "notifications"},
    },
    # Har oyning 5-sanasida qarzkorlar uchun reminder
    "monthly-debt-reminder-5th": {
        "task": "apps.notifications.tasks.send_monthly_debt_reminder_task",
        "schedule": crontab(day_of_month=5, hour=9, minute=0),
        "options": {"queue": "notifications"},
    },
    # Yakshanba kuni haftalik branch hisoboti
    "weekly-branch-report": {
        "task": "apps.reports.tasks.send_weekly_branch_report_task",
        "schedule": crontab(day_of_week=0, hour=18, minute=0),
        "options": {"queue": "reports"},
    },
    # Har oyning so'nggi kuni oylik hisobot
    "monthly-report-last-day": {
        "task": "apps.reports.tasks.send_monthly_report_task",
        "schedule": crontab(day_of_month=28, hour=20, minute=0),
        "options": {"queue": "reports"},
    },
    # Har oyning 1-sanasida oylik maosh hisoblash
    "monthly-salary-calculation": {
        "task": "apps.payroll.tasks.calculate_monthly_salary_task",
        "schedule": crontab(day_of_month=1, hour=2, minute=0),
        "options": {"queue": "default"},
    },
    # Har oyning 1-sanasida KPI hisoblash
    "monthly-kpi-calculation": {
        "task": "apps.kpi.tasks.calculate_monthly_kpi_task",
        "schedule": crontab(day_of_month=1, hour=3, minute=0),
        "options": {"queue": "default"},
    },
    # Har kecha eski notificationlarni tozalash
    "clean-old-notifications": {
        "task": "apps.notifications.tasks.clean_old_notifications_task",
        "schedule": crontab(hour=2, minute=30),
        "options": {"queue": "default"},
    },
}


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    print(f"Request: {self.request!r}")
