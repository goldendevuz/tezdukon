"""
KPI hisoblash servislari.
Har bir rol uchun alohida metrikalar.

Teacher KPI metrikalari:
  ATTENDANCE_SUBMISSION_RATE: kiritilgan/kerak bo'lgan * 100
  STUDENT_ATTENDANCE_RATE: kelgan/jami * 100
  GROUP_RETENTION: aktiv talabalar/boshlang'ich * 100
  PARENT_FEEDBACK: o'rtacha baho (1-5)
  LESSON_COMPLETION: o'tilgan/rejalashtirilgan * 100
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import Avg, Count, Q

from apps.audit.services import log_action
from apps.kpi.models import KPIRecord

logger = logging.getLogger(__name__)

TEACHER_KPI_METRICS = [
    {
        "code": "ATTENDANCE_SUBMISSION_RATE",
        "name": "Davomat kiritish intizomi",
        "weight": Decimal("2.0"),
        "target": Decimal("95"),
        "bonus_per_point": Decimal("10000"),
    },
    {
        "code": "STUDENT_ATTENDANCE_RATE",
        "name": "O'quvchilar davomati",
        "weight": Decimal("2.0"),
        "target": Decimal("85"),
        "bonus_per_point": Decimal("8000"),
    },
    {
        "code": "GROUP_RETENTION",
        "name": "Guruh o'quvchilarini ushlab turish",
        "weight": Decimal("3.0"),
        "target": Decimal("90"),
        "bonus_per_point": Decimal("15000"),
    },
    {
        "code": "LESSON_COMPLETION",
        "name": "Darslarni o'tish darajasi",
        "weight": Decimal("1.5"),
        "target": Decimal("95"),
        "bonus_per_point": Decimal("5000"),
    },
    {
        "code": "PARENT_FEEDBACK",
        "name": "Ota-ona bahosi",
        "weight": Decimal("1.5"),
        "target": Decimal("4.5"),
        "bonus_per_point": Decimal("20000"),
    },
]


@transaction.atomic
def calculate_teacher_kpi(employee, month: int, year: int, calculated_by=None) -> list[KPIRecord]:
    """
    Teacher KPI ni hisoblaydi va KPIRecord larni yaratadi.
    """
    records = []

    for metric_def in TEACHER_KPI_METRICS:
        actual = _get_teacher_metric_value(
            employee=employee,
            metric_code=metric_def["code"],
            month=month,
            year=year,
        )

        # Score: actual/target * 100 (100 dan oshmasin)
        if metric_def["target"] > 0:
            score = min(Decimal("100"), (actual / metric_def["target"]) * Decimal("100"))
        else:
            score = Decimal("0")

        # Bonus: score * weight * bonus_per_point / 100
        bonus = (score * metric_def["weight"] * metric_def["bonus_per_point"]) / Decimal("100")

        record, _ = KPIRecord.objects.update_or_create(
            employee=employee,
            period_month=month,
            period_year=year,
            metric_code=metric_def["code"],
            defaults={
                "metric_name": metric_def["name"],
                "target_value": metric_def["target"],
                "actual_value": actual,
                "score": score,
                "weight": metric_def["weight"],
                "calculated_amount": bonus,
            },
        )
        records.append(record)

    if calculated_by:
        log_action(
            user=calculated_by,
            action="kpi_calculated",
            obj=employee,
            after_data={"month": f"{month}/{year}", "metrics_count": len(records)},
        )

    return records


def _get_teacher_metric_value(employee, metric_code: str, month: int, year: int) -> Decimal:
    """Har bir metrika uchun haqiqiy qiymatni hisoblaydi."""

    if metric_code == "ATTENDANCE_SUBMISSION_RATE":
        return _calc_attendance_submission_rate(employee, month, year)

    elif metric_code == "STUDENT_ATTENDANCE_RATE":
        return _calc_student_attendance_rate(employee, month, year)

    elif metric_code == "GROUP_RETENTION":
        return _calc_group_retention(employee, month, year)

    elif metric_code == "LESSON_COMPLETION":
        return _calc_lesson_completion(employee, month, year)

    elif metric_code == "PARENT_FEEDBACK":
        return _calc_parent_feedback(employee, month, year)

    return Decimal("0")


def _calc_attendance_submission_rate(employee, month: int, year: int) -> Decimal:
    """Davomat kiritilishi kerak bo'lgan kunlar vs kiritilgan kunlar foizi."""
    import calendar
    from datetime import date
    from apps.groups.models import Group, GroupStatus
    from apps.attendance.models import Attendance

    _, days = calendar.monthrange(year, month)
    groups = Group.objects.filter(teacher=employee.user, status=GroupStatus.ACTIVE)

    required = 0
    submitted = 0

    for group in groups.prefetch_related("schedules"):
        for sched in group.schedules.all():
            for d in range(1, days + 1):
                day = date(year, month, d)
                if day.isoweekday() == sched.weekday:
                    required += 1
                    if Attendance.objects.filter(group=group, lesson_date=day).exists():
                        submitted += 1

    return Decimal(submitted) / Decimal(required) * Decimal("100") if required > 0 else Decimal("100")


def _calc_student_attendance_rate(employee, month: int, year: int) -> Decimal:
    from apps.attendance.models import Attendance, AttendanceStatus

    total = Attendance.objects.filter(
        teacher=employee.user,
        lesson_date__year=year,
        lesson_date__month=month,
    ).count()

    present = Attendance.objects.filter(
        teacher=employee.user,
        lesson_date__year=year,
        lesson_date__month=month,
        status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE],
    ).count()

    return Decimal(present) / Decimal(total) * Decimal("100") if total > 0 else Decimal("0")


def _calc_group_retention(employee, month: int, year: int) -> Decimal:
    """Guruh boshlanishidagi o'quvchilar vs hozir aktiv o'quvchilar."""
    from apps.groups.models import Group, GroupStatus
    from apps.students.models import Student, StudentStatus

    groups = Group.objects.filter(teacher=employee.user, status=GroupStatus.ACTIVE)
    if not groups.exists():
        return Decimal("100")

    total_initial = 0
    total_active = 0
    for group in groups:
        active = Student.objects.filter(group=group, status=StudentStatus.ACTIVE).count()
        all_enrolled = Student.objects.filter(
            group=group,
            enrollment_date__year__lte=year,
            enrollment_date__month__lte=month,
        ).count()
        total_initial += all_enrolled
        total_active += active

    return (
        Decimal(total_active) / Decimal(total_initial) * Decimal("100")
        if total_initial > 0
        else Decimal("100")
    )


def _calc_lesson_completion(employee, month: int, year: int) -> Decimal:
    from apps.schedules.models import LessonInstance, LessonStatus

    total = LessonInstance.objects.filter(
        teacher=employee.user,
        lesson_date__year=year,
        lesson_date__month=month,
    ).count()

    completed = LessonInstance.objects.filter(
        teacher=employee.user,
        lesson_date__year=year,
        lesson_date__month=month,
        status=LessonStatus.COMPLETED,
    ).count()

    return Decimal(completed) / Decimal(total) * Decimal("100") if total > 0 else Decimal("100")


def _calc_parent_feedback(employee, month: int, year: int) -> Decimal:
    # Bu feature keyinchalik qo'shiladi — hozir default qaytaradi
    return Decimal("4.0")
