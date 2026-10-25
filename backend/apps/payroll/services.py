"""
Salary/Payroll hisoblash servislari.

Teacher salary formula:
  base = employee.base_salary
  lesson_bonus = completed_lessons * per_lesson_rate
  kpi_bonus = kpi_calculated_amount (KPI servisidan)
  penalty = missed_attendance_submissions * penalty_per_miss
  final = base + lesson_bonus + kpi_bonus + other_bonus - penalty

Salary paid bo'lganda Expense yaratiladi.
"""

import logging
from datetime import date
from decimal import Decimal

from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from apps.audit.services import log_action
from apps.employees.models import Employee, SalaryType
from apps.payroll.models import Salary, SalaryStatus

logger = logging.getLogger(__name__)

MISSED_ATTENDANCE_PENALTY = Decimal("50000")  # Har bir kiritilmagan davomat uchun jarima


@transaction.atomic
def calculate_salary(
    employee: Employee,
    month: int,
    year: int,
    calculated_by,
) -> Salary:
    """
    Xodim maoshini hisoblaydi.
    Agar mavjud bo'lsa yangilaydi, bo'lmasa yaratadi.
    """
    salary, _ = Salary.objects.get_or_create(
        employee=employee,
        period_month=month,
        period_year=year,
        defaults={
            "branch": employee.branch,
            "status": SalaryStatus.DRAFT,
        },
    )

    if salary.status in (SalaryStatus.APPROVED, SalaryStatus.PAID):
        raise ValueError(f"Tasdiqlangan yoki to'langan maoshni qayta hisoblash mumkin emas.")

    details = {}

    base = employee.base_salary
    lesson_bonus = Decimal("0")
    kpi_bonus = Decimal("0")
    penalty = Decimal("0")

    # §14.6 (B/C) Sxema o'rnatilgan bo'lsa — komponentlarni yig'amiz (A o'chadi)
    if employee.salary_scheme_id:
        base, lesson_bonus, kpi_bonus = _compute_from_scheme(employee, month, year, details)

    elif employee.salary_type == SalaryType.FIXED:
        base = employee.base_salary

    elif employee.salary_type == SalaryType.PER_CHILD:
        # Bola soni asosida — o'qituvchi guruhlaridagi qatnashuvchi bolalar
        base = Decimal("0")
        children = _count_group_children(employee)
        lesson_bonus = children * employee.per_child_rate
        details["group_children"] = children
        details["per_child_rate"] = str(employee.per_child_rate)

    elif employee.salary_type == SalaryType.PER_LESSON:
        lessons_count = _count_completed_lessons(employee, month, year)
        lesson_bonus = lessons_count * employee.per_lesson_rate
        details["completed_lessons"] = lessons_count
        details["per_lesson_rate"] = str(employee.per_lesson_rate)

    elif employee.salary_type == SalaryType.PERCENTAGE:
        group_revenue = _get_group_revenue(employee, month, year)
        lesson_bonus = group_revenue * (employee.revenue_percent / Decimal("100"))
        details["group_revenue"] = str(group_revenue)
        details["revenue_percent"] = str(employee.revenue_percent)

    elif employee.salary_type == SalaryType.HOURLY:
        # §14.6 Soatbay — xodim davomatidagi ishlangan soatlar
        hours = _count_worked_hours(employee, month, year)
        lesson_bonus = hours * employee.hourly_rate
        base = Decimal("0")
        details["worked_hours"] = str(hours)
        details["hourly_rate"] = str(employee.hourly_rate)

    elif employee.salary_type == SalaryType.KPI_BASED:
        # KPI'ning o'zi asosiy komponent — baza yo'q, KPI quyida qo'shiladi
        base = Decimal("0")

    elif employee.salary_type == SalaryType.MIXED:
        base = employee.base_salary
        lessons_count = _count_completed_lessons(employee, month, year)
        lesson_bonus = lessons_count * employee.per_lesson_rate
        details["completed_lessons"] = lessons_count

    # §14.6 Ishlangan kun (ma'lumot uchun)
    details["worked_days"] = _count_worked_days(employee, month, year)

    # KPI bonusi — sxema bo'lsa yuqorida hisoblangan; aks holda kpi_enabled bilan
    if not employee.salary_scheme_id:
        kpi_enabled = employee.kpi_enabled or employee.salary_type == SalaryType.KPI_BASED
        kpi_bonus = _get_kpi_bonus(employee, month, year) if kpi_enabled else Decimal("0")
        details["kpi_enabled"] = kpi_enabled
    details["kpi_bonus"] = str(kpi_bonus)

    # Penalty: davomat kiritilmagan darslar uchun
    missed = _count_missed_attendance_submissions(employee, month, year)
    penalty = missed * MISSED_ATTENDANCE_PENALTY
    details["missed_attendance_count"] = missed
    details["penalty_per_miss"] = str(MISSED_ATTENDANCE_PENALTY)

    # Jami (soliq va avansdan oldin)
    gross = base + lesson_bonus + kpi_bonus + salary.other_bonus - penalty
    gross = max(Decimal("0"), gross)

    # §14.6 Soliq — brutto summadan foiz
    tax = (gross * employee.tax_percent / Decimal("100")).quantize(Decimal("0.01"))
    details["tax_percent"] = str(employee.tax_percent)

    # §14.6 Avans ushlanmasi — shu davr uchun berilgan, hali ushlanmagan avanslar
    advance = _pending_advances_total(employee, month, year)
    details["advance_deduction"] = str(advance)

    final = max(Decimal("0"), gross - tax - advance)

    salary.base_amount = base
    salary.lesson_bonus = lesson_bonus
    salary.kpi_bonus = kpi_bonus
    salary.penalty = penalty
    salary.tax_amount = tax
    salary.advance_deduction = advance
    salary.final_amount = final
    salary.calculation_details = details
    salary.status = SalaryStatus.CALCULATED
    salary.calculated_by = calculated_by
    salary.calculated_at = timezone.now()
    salary.save()

    log_action(
        user=calculated_by,
        action="salary_calculated",
        obj=salary,
        after_data={"final": str(final), "month": f"{month}/{year}"},
    )

    # Telegram orqali xabar yuborish
    transaction.on_commit(lambda: _notify_employee_salary_calculated(salary.id))

    return salary


@transaction.atomic
def approve_salary(salary: Salary, approved_by) -> Salary:
    if salary.status != SalaryStatus.CALCULATED:
        raise ValueError("Faqat CALCULATED holatdagi maoshni tasdiqlash mumkin")

    salary.status = SalaryStatus.APPROVED
    salary.approved_by = approved_by
    salary.approved_at = timezone.now()
    salary.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])

    log_action(user=approved_by, action="salary_approved", obj=salary)
    return salary


@transaction.atomic
def pay_salary(salary: Salary, paid_by) -> Salary:
    """Maoshni to'lash — va Expense yaratish."""
    if salary.status != SalaryStatus.APPROVED:
        raise ValueError("Faqat APPROVED holatdagi maoshni to'lash mumkin")

    salary.status = SalaryStatus.PAID
    salary.paid_by = paid_by
    salary.paid_at = timezone.now()
    salary.save(update_fields=["status", "paid_by", "paid_at", "updated_at"])

    # §14.6 Ushlab qolingan avanslarni DEDUCTED deb belgilaymiz (qayta ushlanmasin)
    from apps.payroll.models import AdvanceStatus, SalaryAdvance

    SalaryAdvance.objects.filter(
        employee=salary.employee, period_month=salary.period_month,
        period_year=salary.period_year, status=AdvanceStatus.PENDING,
    ).update(status=AdvanceStatus.DEDUCTED, deducted_from=salary)

    # Expense yaratish — kassa xarajatiga tushadi
    _create_salary_expense(salary, paid_by)

    log_action(user=paid_by, action="salary_paid", obj=salary)
    transaction.on_commit(lambda: _notify_employee_salary_paid(salary.id))

    return salary


def _create_salary_expense(salary: Salary, paid_by):
    """Salary to'langanida Expense yozuvi yaratiladi."""
    from apps.expenses.models import Expense, ExpenseCategory, ExpenseStatus

    Expense.objects.create(
        branch=salary.branch,
        category=ExpenseCategory.SALARY,
        amount=salary.final_amount,
        date=date.today(),
        description=f"Oylik maosh: {salary.employee.user.full_name} — {salary.period_month}/{salary.period_year}",
        status=ExpenseStatus.PAID,
        salary=salary,
        created_by=paid_by,
        approved_by=paid_by,
        approved_at=timezone.now(),
        paid_by=paid_by,
        paid_at=timezone.now(),
    )


def _count_completed_lessons(employee: Employee, month: int, year: int) -> int:
    """Teacher o'tkazgan darslar soni."""
    from apps.schedules.models import LessonInstance, LessonStatus

    return LessonInstance.objects.filter(
        teacher=employee.user,
        lesson_date__year=year,
        lesson_date__month=month,
        status=LessonStatus.COMPLETED,
    ).count()


def _compute_from_scheme(employee, month, year, details):
    """
    §14.6 (B/C) Maosh sxemasi komponentlarini yig'adi.
    -> (base, variable, kpi) — Salary.base_amount / lesson_bonus / kpi_bonus ga mos.
    Bir sxemada istalgan komponentlar birga bo'lishi mumkin (masalan fixed + bola soni + KPI).
    """
    from apps.payroll.models import ComponentKind

    scheme = employee.salary_scheme
    base = Decimal("0")
    variable = Decimal("0")
    kpi = Decimal("0")
    lines = []

    for comp in scheme.components.all():
        k = comp.kind
        if k == ComponentKind.FIXED:
            base += comp.rate
            lines.append({"kind": k, "label": comp.label or "Belgilangan", "amount": str(comp.rate)})
        elif k == ComponentKind.PER_CHILD:
            n = _count_group_children(employee)
            amt = n * comp.rate
            variable += amt
            lines.append({"kind": k, "label": f"Bola soni ({n} × {comp.rate})", "amount": str(amt)})
        elif k == ComponentKind.PER_LESSON:
            n = _count_completed_lessons(employee, month, year)
            amt = n * comp.rate
            variable += amt
            lines.append({"kind": k, "label": f"Darslar ({n} × {comp.rate})", "amount": str(amt)})
        elif k == ComponentKind.HOURLY:
            n = _count_worked_hours(employee, month, year)
            amt = n * comp.rate
            variable += amt
            lines.append({"kind": k, "label": f"Soatbay ({n} × {comp.rate})", "amount": str(amt)})
        elif k == ComponentKind.PERCENTAGE:
            rev = _get_group_revenue(employee, month, year)
            amt = (rev * comp.rate / Decimal("100")).quantize(Decimal("0.01"))
            variable += amt
            lines.append({"kind": k, "label": f"Tushumdan {comp.rate}%", "amount": str(amt)})
        elif k == ComponentKind.KPI:
            kpi += _get_kpi_bonus(employee, month, year)
            lines.append({"kind": k, "label": "KPI bonusi", "amount": str(kpi)})

    details["scheme"] = scheme.name
    details["scheme_components"] = lines
    return base, variable, kpi


def _count_group_children(employee: Employee) -> int:
    """Bola soni asosidagi maosh uchun — o'qituvchi guruhlaridagi qatnashuvchi bolalar."""
    from apps.students.models import ATTENDING_STATUSES, Student

    return Student.objects.filter(
        group__teacher=employee.user, status__in=ATTENDING_STATUSES,
    ).count()


def _count_worked_hours(employee: Employee, month: int, year: int) -> Decimal:
    """§14.6 Xodim davomatidagi jami ishlangan soatlar."""
    from django.db.models import Sum

    from apps.payroll.models import StaffAttendance, WORKED_STATUSES

    total = (
        StaffAttendance.objects.filter(
            employee=employee, work_date__year=year, work_date__month=month,
            status__in=WORKED_STATUSES,
        ).aggregate(t=Sum("hours_worked"))["t"]
        or Decimal("0")
    )
    return total


def _count_worked_days(employee: Employee, month: int, year: int) -> int:
    """§14.6 Ishlangan kunlar soni."""
    from apps.payroll.models import StaffAttendance, WORKED_STATUSES

    return StaffAttendance.objects.filter(
        employee=employee, work_date__year=year, work_date__month=month,
        status__in=WORKED_STATUSES,
    ).count()


def _pending_advances_total(employee: Employee, month: int, year: int) -> Decimal:
    """§14.6 Shu davr uchun ushlanmagan avanslar jami."""
    from django.db.models import Sum

    from apps.payroll.models import AdvanceStatus, SalaryAdvance

    total = (
        SalaryAdvance.objects.filter(
            employee=employee, period_month=month, period_year=year,
            status=AdvanceStatus.PENDING,
        ).aggregate(t=Sum("amount"))["t"]
        or Decimal("0")
    )
    return total


def _get_group_revenue(employee: Employee, month: int, year: int) -> Decimal:
    """Teacher guruhlari bo'yicha tushum."""
    from apps.payments.models import Payment, PaymentStatus
    from django.db.models import Sum

    revenue = (
        Payment.objects.filter(
            group__teacher=employee.user,
            payment_month=month,
            payment_year=year,
            status=PaymentStatus.CONFIRMED,
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )
    return revenue


def _get_kpi_bonus(employee: Employee, month: int, year: int) -> Decimal:
    """KPI bonusini olish."""
    from apps.kpi.models import KPIRecord
    from django.db.models import Sum

    bonus = (
        KPIRecord.objects.filter(
            employee=employee,
            period_month=month,
            period_year=year,
        ).aggregate(total=Sum("calculated_amount"))["total"]
        or Decimal("0")
    )
    return bonus


def _count_missed_attendance_submissions(employee: Employee, month: int, year: int) -> int:
    """Teacher kiritishi kerak bo'lgan, lekin kiritilmagan davomatlar soni."""
    from apps.groups.models import Group, GroupStatus
    from apps.attendance.models import Attendance
    from apps.groups.models import GroupSchedule

    import calendar
    from datetime import date

    groups = Group.objects.filter(
        teacher=employee.user,
        status=GroupStatus.ACTIVE,
    ).prefetch_related("schedules")

    _, days_in_month = calendar.monthrange(year, month)
    missed_count = 0

    for group in groups:
        for sched in group.schedules.all():
            for day in range(1, days_in_month + 1):
                d = date(year, month, day)
                if d.isoweekday() == sched.weekday:
                    exists = Attendance.objects.filter(
                        group=group, lesson_date=d
                    ).exists()
                    if not exists:
                        missed_count += 1

    return missed_count


def _notify_employee_salary_calculated(salary_id: int):
    from apps.notifications.tasks import send_salary_notification_task
    send_salary_notification_task.delay(salary_id, "CALCULATED")


def _notify_employee_salary_paid(salary_id: int):
    from apps.notifications.tasks import send_salary_notification_task
    send_salary_notification_task.delay(salary_id, "PAID")


def build_payslip(salary: Salary) -> dict:
    """§14.6 Payslip — maoshning to'liq tafsiloti."""
    emp = salary.employee
    d = salary.calculation_details or {}
    earnings = []

    # §14.6 (B/C) Sxema bo'yicha — komponentlarni to'g'ridan-to'g'ri ko'rsatamiz
    if d.get("scheme_components"):
        for c in d["scheme_components"]:
            amt = float(c["amount"])
            if amt:
                earnings.append({"label": c["label"], "amount": amt})
        return _payslip_finish(salary, emp, d, earnings)

    if salary.base_amount:
        earnings.append({"label": "Asosiy oylik", "amount": float(salary.base_amount)})
    if salary.lesson_bonus:
        label = "Dars/soat/foiz to'lovi"
        if emp.salary_type == "HOURLY":
            label = f"Soatbay ({d.get('worked_hours','?')} soat × {d.get('hourly_rate','?')})"
        elif emp.salary_type == "PER_CHILD":
            label = f"Bola soni ({d.get('group_children','?')} bola × {d.get('per_child_rate','?')})"
        elif emp.salary_type == "PER_LESSON":
            label = f"Darslar ({d.get('completed_lessons','?')} × {d.get('per_lesson_rate','?')})"
        earnings.append({"label": label, "amount": float(salary.lesson_bonus)})
    if salary.kpi_bonus:
        earnings.append({"label": "KPI bonus", "amount": float(salary.kpi_bonus)})
    if salary.other_bonus:
        earnings.append({"label": "Boshqa bonus", "amount": float(salary.other_bonus)})

    return _payslip_finish(salary, emp, d, earnings)


def _payslip_finish(salary, emp, d, earnings):
    """Payslip ushlanmalari va jamlar — daromad ro'yxati tuzilgach chaqiriladi."""
    deductions = []
    if salary.penalty:
        deductions.append({"label": f"Jarima ({d.get('missed_attendance_count',0)} ta davomat)", "amount": float(salary.penalty)})
    if salary.tax_amount:
        deductions.append({"label": f"Soliq ({d.get('tax_percent','0')}%)", "amount": float(salary.tax_amount)})
    if salary.advance_deduction:
        deductions.append({"label": "Avans ushlanmasi", "amount": float(salary.advance_deduction)})

    gross = sum(e["amount"] for e in earnings)
    total_deductions = sum(x["amount"] for x in deductions)

    return {
        "employee": emp.user.full_name,
        "position": emp.position,
        "branch": salary.branch.name if salary.branch else None,
        "period": f"{salary.period_month:02d}.{salary.period_year}",
        "salary_type": (d.get("scheme") or emp.get_salary_type_display()),
        "worked_days": d.get("worked_days", 0),
        "worked_hours": d.get("worked_hours"),
        "earnings": earnings,
        "deductions": deductions,
        "gross": gross,
        "total_deductions": total_deductions,
        "net": float(salary.final_amount),
        "status": salary.get_status_display(),
        "paid_at": salary.paid_at.isoformat() if salary.paid_at else None,
    }
