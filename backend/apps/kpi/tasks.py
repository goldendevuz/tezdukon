"""KPI Celery tasklari."""

import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(queue="default", name="kpi.calculate_monthly_kpi")
def calculate_monthly_kpi_task(*args, **kwargs):
    """Har oyning 1-sanasida oldingi oy KPIsini hisoblaydi."""
    from datetime import date
    from apps.employees.models import Employee, EmployeeStatus
    from apps.kpi.services import calculate_teacher_kpi
    from apps.users.models import User, UserRole

    today = date.today()
    if today.month == 1:
        month, year = 12, today.year - 1
    else:
        month, year = today.month - 1, today.year

    teacher_employees = Employee.objects.filter(
        status=EmployeeStatus.ACTIVE,
        user__role__in=[UserRole.TEACHER, UserRole.ASSISTANT_TEACHER],
    ).select_related("user", "branch")

    for employee in teacher_employees:
        try:
            calculate_teacher_kpi(employee=employee, month=month, year=year)
        except Exception as exc:
            logger.error(f"KPI hisoblashda xato (employee {employee.id}): {exc}")

    logger.info(f"KPI hisoblandi: {teacher_employees.count()} ta teacher, {month}/{year}")
