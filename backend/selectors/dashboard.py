"""
Dashboard selector — owner va admin uchun asosiy ko'rsatkichlar.
Barcha querylar optimallashtirilgan: annotate, aggregate, select_related.
Redis cache ishlatiladi (300 soniya).
"""

import logging
from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

from django.core.cache import cache
from django.db.models import Count, Q, Sum
from django.utils import timezone

logger = logging.getLogger(__name__)

CACHE_TIMEOUT = 300  # 5 daqiqa


def get_owner_dashboard(branch_id: Optional[int] = None) -> dict:
    """
    Owner asosiy dashboard ma'lumotlari.
    branch_id=None bo'lsa barcha filiallar, bo'lsa faqat shu filial.
    """
    cache_key = f"owner_dashboard:{branch_id or 'all'}:{date.today()}"
    cached = cache.get(cache_key)
    if cached:
        return cached

    result = {
        "overview": _get_overview(branch_id),
        "financial": _get_financial_summary(branch_id),
        "debt": _get_debt_summary(branch_id),
        "attendance": _get_attendance_summary(branch_id),
        "generated_at": timezone.now().isoformat(),
    }

    cache.set(cache_key, result, CACHE_TIMEOUT)
    return result


def _get_overview(branch_id: Optional[int]) -> dict:
    from apps.branches.models import Branch, BranchStatus
    from apps.groups.models import Group, GroupStatus
    from apps.students.models import Student, StudentStatus
    from apps.users.models import User, UserRole
    from apps.parents.models import Parent

    branch_filter = {"branch_id": branch_id} if branch_id else {}
    student_filter = {**branch_filter}

    branches_count = Branch.objects.filter(status=BranchStatus.ACTIVE).count()

    students = Student.objects.filter(**student_filter)
    groups = Group.objects.filter(**branch_filter)

    today = date.today()
    month_ago = today - timedelta(days=30)

    return {
        "branches": branches_count,
        "groups": {
            "total": groups.count(),
            "active": groups.filter(status=GroupStatus.ACTIVE).count(),
        },
        "students": {
            "total": students.count(),
            "active": students.filter(status=StudentStatus.ACTIVE).count(),
            "inactive": students.filter(
                status__in=["PAUSED", "LEFT", "ARCHIVED"]
            ).count(),
            "new_this_month": students.filter(
                enrollment_date__gte=month_ago
            ).count(),
            "left_this_month": students.filter(
                left_date__gte=month_ago
            ).count(),
        },
        "teachers": User.objects.filter(
            role__in=["TEACHER", "ASSISTANT_TEACHER"],
            is_active=True,
        ).count(),
        "employees": User.objects.filter(
            role__in=["ACCOUNTANT", "RECEPTIONIST", "ADMIN", "BRANCH_ADMIN", "HR_MANAGER"],
            is_active=True,
        ).count(),
        "parents": Parent.objects.filter(is_active=True).count(),
    }


def _get_financial_summary(branch_id: Optional[int]) -> dict:
    from apps.payments.models import Payment, PaymentStatus, PaymentMethod
    from apps.expenses.models import Expense, ExpenseStatus

    today = date.today()

    payment_filter = {"status": PaymentStatus.CONFIRMED}
    if branch_id:
        payment_filter["branch_id"] = branch_id

    expense_filter = {"status": ExpenseStatus.PAID}
    if branch_id:
        expense_filter["branch_id"] = branch_id

    # Jami tushum
    total_income = (
        Payment.objects.filter(**payment_filter).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    # Bugungi tushum
    today_income = (
        Payment.objects.filter(**payment_filter, payment_date=today).aggregate(
            total=Sum("amount")
        )["total"]
        or Decimal("0")
    )

    # Oylik tushum
    monthly_income = (
        Payment.objects.filter(
            **payment_filter,
            payment_year=today.year,
            payment_month=today.month,
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    # Jami xarajat
    total_expense = (
        Expense.objects.filter(**expense_filter).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    # Oylik xarajat
    monthly_expense = (
        Expense.objects.filter(
            **expense_filter,
            date__year=today.year,
            date__month=today.month,
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    # Method bo'yicha tushum (bugun)
    income_by_method = {}
    for method_value, label in PaymentMethod.choices:
        amount = (
            Payment.objects.filter(
                **payment_filter,
                payment_year=today.year,
                payment_month=today.month,
                method=method_value,
            ).aggregate(total=Sum("amount"))["total"]
            or Decimal("0")
        )
        income_by_method[method_value] = {"label": label, "amount": float(amount)}

    return {
        "total_income": float(total_income),
        "total_expense": float(total_expense),
        "net_profit": float(total_income - total_expense),
        "today_income": float(today_income),
        "monthly_income": float(monthly_income),
        "monthly_expense": float(monthly_expense),
        "monthly_net_profit": float(monthly_income - monthly_expense),
        "income_by_method": income_by_method,
    }


def _get_debt_summary(branch_id: Optional[int]) -> dict:
    """
    Qarzdorlik xulosasi.
    Performance: barcha o'quvchilar bo'yicha Python loop emas,
    bu yerda aggregate hisoblash qiyin bo'lgani uchun batch bo'lib hisoblanadi.
    Production'da materialized view yoki periodic task bilan keshlanadi.
    """
    from apps.students.models import Student, StudentStatus
    from apps.payments.services import calculate_student_debt

    student_filter = {"status": StudentStatus.ACTIVE, "group__isnull": False}
    if branch_id:
        student_filter["branch_id"] = branch_id

    students = Student.objects.filter(**student_filter).select_related(
        "parent", "group", "branch"
    )

    total_debt = Decimal("0")
    debtor_count = 0
    high_risk = 0  # 3+ oy qarz

    for student in students[:500]:  # Limit for performance
        debt_info = calculate_student_debt(student)
        debt = debt_info["debt"]
        if debt > 0:
            total_debt += debt
            debtor_count += 1
            if debt_info["months_calculated"] >= 3:
                high_risk += 1

    return {
        "total_debt": float(total_debt),
        "debtor_count": debtor_count,
        "high_risk_count": high_risk,
    }


def _get_attendance_summary(branch_id: Optional[int]) -> dict:
    from apps.attendance.models import Attendance, AttendanceStatus

    today = date.today()

    att_filter = {"lesson_date": today}
    if branch_id:
        att_filter["branch_id"] = branch_id

    counts = Attendance.objects.filter(**att_filter).aggregate(
        total=Count("id"),
        present=Count("id", filter=Q(status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE])),
        absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
    )

    total = counts["total"] or 0
    present = counts["present"] or 0

    return {
        "today_total": total,
        "today_present": present,
        "today_absent": counts["absent"] or 0,
        "today_rate": round(present / total * 100, 1) if total > 0 else 0,
    }


def get_branch_dashboard(branch_id: int) -> dict:
    """Branch Admin dashboard — faqat o'z filiali."""
    cache_key = f"branch_dashboard:{branch_id}:{date.today()}"
    cached = cache.get(cache_key)
    if cached:
        return cached

    result = {
        "overview": _get_overview(branch_id),
        "financial": _get_financial_summary(branch_id),
        "debt": _get_debt_summary(branch_id),
        "attendance": _get_attendance_summary(branch_id),
        "generated_at": timezone.now().isoformat(),
    }

    cache.set(cache_key, result, CACHE_TIMEOUT)
    return result


def get_teacher_dashboard(teacher_user) -> dict:
    """Teacher dashboard — faqat o'z guruhlari."""
    from apps.groups.models import Group, GroupStatus
    from apps.students.models import Student, StudentStatus
    from apps.attendance.models import Attendance, AttendanceStatus

    today = date.today()
    today_weekday = today.isoweekday()

    groups = Group.objects.filter(
        teacher=teacher_user,
        status=GroupStatus.ACTIVE,
    ).select_related("branch", "course").prefetch_related("schedules")

    today_groups = [
        g for g in groups
        if g.schedules.filter(weekday=today_weekday).exists()
    ]

    # Bugungi davomat kiritilgan guruhlar
    submitted_today = set(
        Attendance.objects.filter(
            teacher=teacher_user,
            lesson_date=today,
        ).values_list("group_id", flat=True)
    )

    return {
        "today_groups": [
            {
                "id": g.id,
                "name": g.name,
                "branch": g.branch.name,
                "student_count": g.students.filter(status=StudentStatus.ACTIVE).count(),
                "attendance_submitted": g.id in submitted_today,
                "schedule": [
                    {
                        "start": s.start_time.strftime("%H:%M"),
                        "end": s.end_time.strftime("%H:%M"),
                        "room": s.room,
                    }
                    for s in g.schedules.filter(weekday=today_weekday)
                ],
            }
            for g in today_groups
        ],
        "total_groups": len(list(groups)),
        "total_students": Student.objects.filter(
            group__teacher=teacher_user,
            status=StudentStatus.ACTIVE,
        ).count(),
        "attendance_pending_count": len(today_groups) - len(submitted_today),
    }


def get_parent_dashboard(parent) -> dict:
    """Parent dashboard — faqat o'z farzandlari."""
    from apps.payments.services import calculate_student_debt
    from apps.attendance.models import Attendance

    today = date.today()
    children = parent.children.filter(
        status__in=["ACTIVE", "TRIAL"]
    ).select_related("group__teacher", "branch")

    children_data = []
    for child in children:
        debt_info = calculate_student_debt(child)

        today_att = Attendance.objects.filter(
            student=child, lesson_date=today
        ).first()

        children_data.append(
            {
                "id": child.id,
                "full_name": child.full_name,
                "status": child.status,
                "group": {
                    "id": child.group_id,
                    "name": child.group.name if child.group else None,
                    "teacher": child.group.teacher.full_name if child.group and child.group.teacher else None,
                    "monthly_fee": float(child.group.monthly_fee) if child.group else 0,
                },
                "branch": child.branch.name if child.branch else None,
                "debt": float(debt_info["debt"]),
                "total_paid": float(debt_info["total_paid"]),
                "overpayment": float(debt_info["overpayment"]),
                "today_attendance": {
                    "status": today_att.status if today_att else None,
                    "status_display": today_att.get_status_display() if today_att else "Ma'lumot yo'q",
                } if today_att else None,
            }
        )

    return {
        "children": children_data,
        "has_telegram": parent.has_telegram,
        "total_debt": sum(c["debt"] for c in children_data),
    }
