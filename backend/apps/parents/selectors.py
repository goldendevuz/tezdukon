"""
Ota-ona kabineti uchun read-only selektorlar.

`ParentDashboardView` shu yerdan o'qiydi. Frontend (`ParentDashboard.tsx`)
`children`, `total_debt` va `has_telegram` kalitlarini kutadi.
"""

from decimal import Decimal

from django.utils import timezone


def get_parent_dashboard(parent) -> dict:
    """Ota-onaning barcha farzandlari bo'yicha qisqacha ma'lumot."""
    from apps.attendance.models import Attendance
    from apps.payments.services import calculate_student_debt
    from apps.students.models import ATTENDING_STATUSES

    today = timezone.localdate()

    # Ketgan/bitirgan farzand kabinetda ko'rsatilmaydi
    children = (
        parent.children.filter(status__in=ATTENDING_STATUSES)
        .select_related("group", "group__teacher", "branch")
        .order_by("last_name", "first_name")
    )

    # Bugungi davomat — bitta so'rovda
    today_attendance = {
        a.student_id: a
        for a in Attendance.objects.filter(student__in=children, lesson_date=today)
    }

    rows = []
    total_debt = Decimal("0")

    for child in children:
        debt_info = calculate_student_debt(child)
        total_debt += debt_info["debt"]

        group = child.group
        att = today_attendance.get(child.id)

        rows.append({
            "id": child.id,
            "full_name": child.full_name,
            "status": child.status,
            "group": {
                "id": child.group_id,
                "name": group.name if group else None,
                "teacher": group.teacher.full_name if group and group.teacher else None,
                "monthly_fee": float(group.monthly_fee) if group else 0.0,
            },
            "branch": child.branch.name if child.branch else None,
            "debt": float(debt_info["debt"]),
            "total_paid": float(debt_info["total_paid"]),
            "overpayment": float(debt_info["overpayment"]),
            "today_attendance": (
                {"status": att.status, "status_display": att.get_status_display()}
                if att
                else None
            ),
        })

    return {
        "children": rows,
        "total_debt": float(total_debt),
        "has_telegram": parent.has_telegram,
    }
