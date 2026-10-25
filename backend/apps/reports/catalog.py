"""
§20 Hisobotlar katalogi.

Har bir hisobot generatori {title, columns, rows} qaytaradi — bir xil shakl
JSON ko'rinishi va CSV/eksport uchun ishlatiladi. Mavjud servislar
(aging, funnel, cashbox, debt) qayta ishlatiladi — dublikatsiya yo'q.

Ruxsat: barcha hisobotlar moliyaviy/boshqaruv rollariga; filial xodimi
faqat o'z filiali doirasida (view darajasida branch cheklovi qo'llanadi).
"""

from datetime import date
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.utils import timezone


def _month_bounds(year: int, month: int):
    import calendar

    return date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1])


def _scope(qs, branch_id, org_branch_ids, path="branch_id"):
    """§2.2 Filial yoki tashkilot doirasi bilan cheklaydi."""
    if branch_id:
        return qs.filter(**{path: branch_id})
    if org_branch_ids is not None:
        return qs.filter(**{f"{path}__in": org_branch_ids})
    return qs


# ─────────────────────────────────────────────────────────────
# §20.1 Operatsion hisobotlar
# ─────────────────────────────────────────────────────────────


def children_list(branch_id=None, **kw) -> dict:
    from apps.students.models import Student

    qs = Student.objects.select_related("group", "branch", "parent").order_by("last_name", "first_name")
    qs = _scope(qs, branch_id, kw.get("org_branch_ids"))

    rows = [
        {
            "F.I.Sh.": s.full_name,
            "Filial": s.branch.name if s.branch else "",
            "Guruh": s.group.name if s.group else "",
            "Holat": s.get_status_display(),
            "Ota-ona": s.parent.full_name if s.parent else "",
            "Telefon": s.parent.phone if s.parent else "",
            "Qabul sanasi": s.enrollment_date.isoformat() if s.enrollment_date else "",
        }
        for s in qs
    ]
    return {
        "title": "Bolalar ro'yxati",
        "columns": ["F.I.Sh.", "Filial", "Guruh", "Holat", "Ota-ona", "Telefon", "Qabul sanasi"],
        "rows": rows,
    }


def group_occupancy(branch_id=None, **kw) -> dict:
    from apps.groups.models import Group, GroupStatus
    from apps.students.models import ATTENDING_STATUSES

    qs = Group.objects.select_related("branch", "teacher").filter(status=GroupStatus.ACTIVE)
    qs = _scope(qs, branch_id, kw.get("org_branch_ids"))
    qs = qs.annotate(
        n=Count("students", filter=Q(students__status__in=ATTENDING_STATUSES))
    ).order_by("branch__name", "name")

    rows = []
    for g in qs:
        cap = g.capacity or 0
        pct = round(g.n / cap * 100, 1) if cap else 0
        rows.append({
            "Guruh": g.name,
            "Filial": g.branch.name if g.branch else "",
            "Tarbiyachi": g.teacher.full_name if g.teacher else "",
            "Bolalar": g.n,
            "Sig'im": cap,
            "Bandlik %": pct,
        })
    return {
        "title": "Guruh bandligi",
        "columns": ["Guruh", "Filial", "Tarbiyachi", "Bolalar", "Sig'im", "Bandlik %"],
        "rows": rows,
    }


def absentees(branch_id=None, day=None, **kw) -> dict:
    from apps.attendance.models import ABSENT_STATUSES, Attendance

    day = day or timezone.localdate()
    qs = Attendance.objects.filter(
        lesson_date=day, status__in=ABSENT_STATUSES
    ).select_related("student", "student__parent", "group")
    qs = _scope(qs, branch_id, kw.get("org_branch_ids"), path="student__branch_id")

    rows = [
        {
            "Bola": a.student.full_name,
            "Guruh": a.group.name if a.group else "",
            "Holat": a.get_status_display(),
            "Sabab": a.reason or "",
            "Ota-ona": a.student.parent.full_name if a.student.parent else "",
            "Telefon": a.student.parent.phone if a.student.parent else "",
        }
        for a in qs
    ]
    return {
        "title": f"Kelmaganlar ({day.isoformat()})",
        "columns": ["Bola", "Guruh", "Holat", "Sabab", "Ota-ona", "Telefon"],
        "rows": rows,
    }


def new_and_left(branch_id=None, year=None, month=None, **kw) -> dict:
    from apps.students.models import Student, StudentStatus

    today = timezone.localdate()
    year = year or today.year
    month = month or today.month
    start, end = _month_bounds(year, month)

    new_qs = Student.objects.filter(enrollment_date__gte=start, enrollment_date__lte=end)
    left_qs = Student.objects.filter(
        left_date__gte=start, left_date__lte=end, status=StudentStatus.LEFT
    )
    new_qs = _scope(new_qs, branch_id, kw.get("org_branch_ids"))
    left_qs = _scope(left_qs, branch_id, kw.get("org_branch_ids"))

    rows = []
    for s in new_qs.select_related("group"):
        rows.append({"Bola": s.full_name, "Guruh": s.group.name if s.group else "", "Turi": "Yangi qabul", "Sana": s.enrollment_date.isoformat() if s.enrollment_date else ""})
    for s in left_qs.select_related("group"):
        rows.append({"Bola": s.full_name, "Guruh": s.group.name if s.group else "", "Turi": "Tark etdi", "Sana": s.left_date.isoformat() if s.left_date else ""})

    return {
        "title": f"Yangi qabul va tark etganlar ({month:02d}.{year})",
        "columns": ["Bola", "Guruh", "Turi", "Sana"],
        "rows": rows,
    }


def lead_funnel_report(branch_id=None, **kw) -> dict:
    from apps.leads.services import get_funnel_stats

    stats = get_funnel_stats(branch_id=branch_id, org_branch_ids=kw.get("org_branch_ids"))
    rows = [{"Bosqich": s["label"], "Soni": s["count"]} for s in stats["stages"]]
    rows += [{"Bosqich": f"[Yo'qotish] {s['label']}", "Soni": s["count"]} for s in stats["lost_breakdown"]]
    rows.append({"Bosqich": "Konversiya %", "Soni": stats["conversion_rate"]})
    return {"title": "Lead voronkasi", "columns": ["Bosqich", "Soni"], "rows": rows}


# ─────────────────────────────────────────────────────────────
# §20.2 Moliyaviy hisobotlar
# ─────────────────────────────────────────────────────────────


def payment_methods(branch_id=None, year=None, month=None, **kw) -> dict:
    from apps.payments.models import Payment, PaymentMethod, PaymentStatus

    today = timezone.localdate()
    year = year or today.year
    month = month or today.month

    qs = Payment.objects.filter(
        status=PaymentStatus.CONFIRMED, payment_year=year, payment_month=month
    )
    qs = _scope(qs, branch_id, kw.get("org_branch_ids"))

    agg = qs.values("method").annotate(total=Sum("amount"), n=Count("id"))
    by_method = {a["method"]: a for a in agg}
    labels = dict(PaymentMethod.choices)

    rows = []
    grand = Decimal("0")
    for method in PaymentMethod.values:
        a = by_method.get(method)
        total = a["total"] if a else Decimal("0")
        grand += total
        rows.append({"To'lov usuli": labels[method], "Soni": a["n"] if a else 0, "Summa": float(total)})
    return {
        "title": f"To'lov usullari ({month:02d}.{year})",
        "columns": ["To'lov usuli", "Soni", "Summa"],
        "rows": [r for r in rows if r["Soni"] > 0] or rows,
        "summary": {"Jami": float(grand)},
    }


def debt_aging_report(branch_id=None, **kw) -> dict:
    from apps.billing.services import get_debt_aging

    data = get_debt_aging(branch_id=branch_id, org_branch_ids=kw.get("org_branch_ids"))
    rows = [
        {
            "Bola": d["student_name"],
            "Guruh": d["group"] or "",
            "Ota-ona": d["parent_name"] or "",
            "Telefon": d["parent_phone"] or "",
            "Qarz": d["total_debt"],
            "Eng yomon guruh": d["worst_bucket_label"],
            "Kechikkan kun": d["max_days_overdue"],
        }
        for d in data["debtors"]
    ]
    return {
        "title": "Qarzdorlik (aging)",
        "columns": ["Bola", "Guruh", "Ota-ona", "Telefon", "Qarz", "Eng yomon guruh", "Kechikkan kun"],
        "rows": rows,
        "summary": {"Jami qarz": data["total_debt"], "Qarzdorlar": data["debtor_count"]},
    }


def financial_summary(branch_id=None, year=None, month=None, **kw) -> dict:
    """Tushum − xarajat = sof foyda (filial yoki umumiy)."""
    from apps.expenses.models import Expense
    from apps.payments.models import Payment, PaymentStatus

    today = timezone.localdate()
    year = year or today.year
    month = month or today.month

    pay_qs = Payment.objects.filter(status=PaymentStatus.CONFIRMED, payment_year=year, payment_month=month)
    start, end = _month_bounds(year, month)
    exp_qs = Expense.objects.filter(date__gte=start, date__lte=end)
    pay_qs = _scope(pay_qs, branch_id, kw.get("org_branch_ids"))
    exp_qs = _scope(exp_qs, branch_id, kw.get("org_branch_ids"))

    income = pay_qs.aggregate(t=Sum("amount"))["t"] or Decimal("0")
    expense = exp_qs.aggregate(t=Sum("amount"))["t"] or Decimal("0")
    profit = income - expense

    rows = [
        {"Ko'rsatkich": "Tushum", "Summa": float(income)},
        {"Ko'rsatkich": "Xarajat", "Summa": float(expense)},
        {"Ko'rsatkich": "Sof foyda", "Summa": float(profit)},
    ]
    return {
        "title": f"Foyda va zarar ({month:02d}.{year})",
        "columns": ["Ko'rsatkich", "Summa"],
        "rows": rows,
    }


# ─────────────────────────────────────────────────────────────
# Katalog
# ─────────────────────────────────────────────────────────────

REPORTS = {
    # §20.1
    "children_list": {"label": "Bolalar ro'yxati", "group": "Operatsion", "fn": children_list},
    "group_occupancy": {"label": "Guruh bandligi", "group": "Operatsion", "fn": group_occupancy},
    "absentees": {"label": "Kelmaganlar", "group": "Operatsion", "fn": absentees, "params": ["day"]},
    "new_and_left": {"label": "Yangi qabul va tark etganlar", "group": "Operatsion", "fn": new_and_left, "params": ["year", "month"]},
    "lead_funnel": {"label": "Lead voronkasi", "group": "Operatsion", "fn": lead_funnel_report},
    # §20.2
    "payment_methods": {"label": "To'lov usullari", "group": "Moliyaviy", "fn": payment_methods, "params": ["year", "month"]},
    "debt_aging": {"label": "Qarzdorlik (aging)", "group": "Moliyaviy", "fn": debt_aging_report},
    "financial_summary": {"label": "Foyda va zarar", "group": "Moliyaviy", "fn": financial_summary, "params": ["year", "month"]},
}


def get_catalog() -> list[dict]:
    return [
        {"type": key, "label": r["label"], "group": r["group"], "params": r.get("params", [])}
        for key, r in REPORTS.items()
    ]


def generate_report(report_type: str, branch_id=None, org_branch_ids=None, **params) -> dict:
    from rest_framework.exceptions import ValidationError

    entry = REPORTS.get(report_type)
    if not entry:
        raise ValidationError(f"Noma'lum hisobot turi: {report_type}")

    # Sana/int parametrlarni tozalash
    clean = {}
    for k in ("year", "month"):
        if params.get(k):
            clean[k] = int(params[k])
    if params.get("day"):
        clean["day"] = date.fromisoformat(params["day"])

    return entry["fn"](branch_id=branch_id, org_branch_ids=org_branch_ids, **clean)
