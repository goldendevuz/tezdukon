"""Payroll Celery tasklari."""

import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(queue="default", name="payroll.calculate_monthly_salary")
def calculate_monthly_salary_task(*args, **kwargs):
    """Har oyning 1-sanasida oldingi oy uchun maosh hisoblaydi."""
    from datetime import date
    from apps.employees.models import Employee, EmployeeStatus
    from apps.payroll.services import calculate_salary
    from apps.users.models import User

    today = date.today()
    # Oldingi oy
    if today.month == 1:
        month, year = 12, today.year - 1
    else:
        month, year = today.month - 1, today.year

    system_user = User.objects.filter(is_superuser=True).first()

    employees = Employee.objects.filter(
        status=EmployeeStatus.ACTIVE
    ).select_related("user", "branch")

    calculated = 0
    for employee in employees:
        try:
            calculate_salary(
                employee=employee,
                month=month,
                year=year,
                calculated_by=system_user,
            )
            calculated += 1
        except Exception as exc:
            logger.error(f"Employee {employee.id} maosh hisoblashda xato: {exc}")

    logger.info(f"Maosh hisoblandi: {calculated} ta xodim, {month}/{year}")
