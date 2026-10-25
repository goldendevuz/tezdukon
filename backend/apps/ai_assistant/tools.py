"""
§21.4 & §21.7 AI tool registri.

Har bir tool — serverdagi ruxsat etilgan action (§21.7). Tool foydalanuvchining
ko'rish huquqidan tashqaridagi ma'lumotni oshkor qilmaydi: barcha so'rovlar
foydalanuvchi filiali doirasida bajariladi (branch scope).

Har tool javobi §21.6 explainability uchun `sources`, `period`, `method`,
`is_estimate` qaytaradi.
"""

from datetime import date
from decimal import Decimal

from django.utils import timezone

from apps.users.models import UserRole


def _user_branch_scope(user):
    """Foydalanuvchi ko'ra oladigan filial (None = tashkilot doirasi)."""
    if user.has_full_access:
        return None
    return user.branch_id


def _org_branches(user):
    """§2.2 Foydalanuvchi tashkiloti filiallari (None = Django superuser)."""
    from apps.common.tenancy import org_branch_ids

    return org_branch_ids(user)


# ─────────────────────────────────────────────────────────────
# Tool'lar
# ─────────────────────────────────────────────────────────────


def debt_by_branch(user, **kw) -> dict:
    """§21.2 'Qaysi filialda qarzdorlik eng ko'p?'"""
    from apps.billing.models import Invoice, OPEN_STATUSES
    from apps.branches.models import Branch

    scope = _user_branch_scope(user)
    qs = Invoice.objects.filter(status__in=OPEN_STATUSES)
    if scope:
        qs = qs.filter(branch_id=scope)
    else:
        obr = _org_branches(user)
        if obr is not None:
            qs = qs.filter(branch_id__in=obr)

    by_branch: dict[int, Decimal] = {}
    for inv in qs.select_related("branch"):
        bal = inv.balance
        if bal > 0:
            by_branch[inv.branch_id] = by_branch.get(inv.branch_id, Decimal("0")) + bal

    names = {b.id: b.name for b in Branch.objects.all()}
    ranked = sorted(by_branch.items(), key=lambda x: x[1], reverse=True)
    rows = [{"branch": names.get(bid, str(bid)), "debt": float(v)} for bid, v in ranked]

    if not rows:
        answer = "Hozircha qarzdorlik yo'q."
    elif scope:
        answer = f"Sizning filialingizda umumiy qarzdorlik: {rows[0]['debt']:,.0f} so'm."
    else:
        top = rows[0]
        answer = f"Eng ko'p qarzdorlik **{top['branch']}** filialida: {top['debt']:,.0f} so'm."

    return {
        "answer": answer,
        "data": rows,
        "sources": ["Hisob-fakturalar (ochiq)"],
        "period": "Joriy holat",
        "method": "Ochiq hisob-fakturalar qoldig'i filial bo'yicha jamlandi.",
        "is_estimate": False,
    }


def student_count_trend(user, months: int = 3, **kw) -> dict:
    """§21.2 'Oxirgi uch oyda bolalar soni qanday o'zgardi?'"""
    from apps.students.models import Student, StudentStatus

    scope = _user_branch_scope(user)
    obr = _org_branches(user)
    today = timezone.localdate()

    rows = []
    for i in range(months - 1, -1, -1):
        # i oy oldingi oy oxiri
        y = today.year
        m = today.month - i
        while m <= 0:
            m += 12
            y -= 1
        # Shu oy oxirigacha qabul qilingan va ketmagan bolalar
        import calendar

        month_end = date(y, m, calendar.monthrange(y, m)[1])
        qs = Student.objects.filter(enrollment_date__lte=month_end)
        qs = qs.exclude(status=StudentStatus.LEFT, left_date__lte=month_end)
        if scope:
            qs = qs.filter(branch_id=scope)
        elif obr is not None:
            qs = qs.filter(branch_id__in=obr)
        rows.append({"month": f"{m:02d}.{y}", "count": qs.count()})

    delta = rows[-1]["count"] - rows[0]["count"] if len(rows) >= 2 else 0
    trend = "o'sdi" if delta > 0 else ("kamaydi" if delta < 0 else "o'zgarmadi")
    answer = (
        f"Oxirgi {months} oyda bolalar soni {rows[0]['count']} dan {rows[-1]['count']} gacha — "
        f"{abs(delta)} taga {trend}."
    )
    return {
        "answer": answer,
        "data": rows,
        "sources": ["Bolalar (qabul/ketish sanalari)"],
        "period": f"Oxirgi {months} oy",
        "method": "Har oy oxirига faol (ketmagan) bolalar soni hisoblandi.",
        "is_estimate": False,
    }


def absentees_draft(user, **kw) -> dict:
    """§21.2 'Bugun kelmagan bolalarning ota-onalariga xabar qoralamasi tayyorla.' (daraja 2)"""
    from apps.attendance.models import ABSENT_STATUSES, Attendance

    scope = _user_branch_scope(user)
    today = timezone.localdate()
    qs = Attendance.objects.filter(
        lesson_date=today, status__in=ABSENT_STATUSES
    ).select_related("student", "student__parent")
    if scope:
        qs = qs.filter(student__branch_id=scope)
    else:
        obr = _org_branches(user)
        if obr is not None:
            qs = qs.filter(student__branch_id__in=obr)

    recipients = []
    for a in qs:
        parent = a.student.parent
        if parent and parent.user_id:
            recipients.append({
                "student": a.student.full_name,
                "parent_user_id": parent.user_id,
                "parent_name": parent.full_name,
            })

    draft = (
        "Assalomu alaykum! Farzandingiz bugun bog'chaga kelmadi. "
        "Sabab bo'lsa, iltimos, tarbiyachi bilan bog'laning. Rahmat."
    )
    return {
        "answer": (
            f"Bugun {len(recipients)} ta bola kelmagan. Ularning ota-onalariga yuborish uchun "
            f"xabar qoralamasi tayyor. Yuborishdan oldin tasdiqlang."
        ),
        "data": {"draft": draft, "recipient_count": len(recipients)},
        "sources": ["Bugungi davomat"],
        "period": today.isoformat(),
        "method": "Bugungi 'kelmadi' statusидagi bolalarning ota-onalari tanlandi.",
        "is_estimate": False,
        # §21.5 daraja 2 — tasdiq talab qiladi
        "pending_action": {
            "action_type": "notify_absentee_parents",
            "level": 2,
            "description": f"{len(recipients)} ta ota-onaga davomat xabarnomasini yuborish",
            "preview": {"message": draft, "recipients": [r["student"] for r in recipients[:20]], "count": len(recipients)},
            "payload": {"recipient_user_ids": [r["parent_user_id"] for r in recipients], "message": draft},
        } if recipients else None,
    }


def revenue_forecast(user, **kw) -> dict:
    """§21.2 'Keyingi oy tushum prognozini tuz.' (taxmin)"""
    from apps.payments.models import Payment, PaymentStatus

    scope = _user_branch_scope(user)
    obr = _org_branches(user)
    today = timezone.localdate()

    # Oxirgi 3 oy tushumi o'rtachasi
    totals = []
    for i in range(3):
        y = today.year
        m = today.month - i
        while m <= 0:
            m += 12
            y -= 1
        qs = Payment.objects.filter(status=PaymentStatus.CONFIRMED, payment_year=y, payment_month=m)
        if scope:
            qs = qs.filter(branch_id=scope)
        elif obr is not None:
            qs = qs.filter(branch_id__in=obr)
        from django.db.models import Sum

        totals.append(float(qs.aggregate(t=Sum("amount"))["t"] or 0))

    avg = sum(totals) / len(totals) if totals else 0
    return {
        "answer": f"Keyingi oy uchun taxminiy tushum: **{avg:,.0f} so'm** (oxirgi 3 oy o'rtachasi).",
        "data": {"last_3_months": totals, "forecast": avg},
        "sources": ["Tasdiqlangan to'lovlar (oxirgi 3 oy)"],
        "period": "Keyingi oy (prognoz)",
        "method": "Oxirgi 3 oy tushumining oddiy o'rtachasi. Bu — taxmin, aniq kafolat emas.",
        "is_estimate": True,
    }


def lead_conversion(user, **kw) -> dict:
    """§21.4 Lead konversiyasi va voronka."""
    from apps.leads.services import get_funnel_stats

    scope = _user_branch_scope(user)
    stats = get_funnel_stats(branch_id=scope, org_branch_ids=_org_branches(user))
    return {
        "answer": (
            f"Oxirgi {stats['period_days']} kunda {stats['total']} ta lead, "
            f"{stats['converted']} tasi qabul qilindi — konversiya {stats['conversion_rate']}%."
        ),
        "data": stats,
        "sources": ["Leadlar (voronka)"],
        "period": f"Oxirgi {stats['period_days']} kun",
        "method": "Qabul qilingan leadlar / jami leadlar.",
        "is_estimate": False,
    }


def weekly_director_report(user, **kw) -> dict:
    """§21.2 'Haftalik direktor hisobotini tayyorla.'"""
    debt = debt_by_branch(user)
    trend = student_count_trend(user, months=2)
    conv = lead_conversion(user)
    forecast = revenue_forecast(user)

    answer = (
        "**Haftalik direktor hisoboti**\n\n"
        f"• Bolalar: {trend['answer']}\n"
        f"• Qarzdorlik: {debt['answer']}\n"
        f"• Leadlar: {conv['answer']}\n"
        f"• Tushum prognozi: {forecast['answer']}"
    )
    return {
        "answer": answer,
        "data": {"debt": debt["data"], "trend": trend["data"], "conversion": conv["data"]},
        "sources": ["Bolalar", "Hisob-fakturalar", "Leadlar", "To'lovlar"],
        "period": "Haftalik xulosa",
        "method": "Bir nechta hisobot birlashtirildi.",
        "is_estimate": True,
    }


# ─────────────────────────────────────────────────────────────
# Registr
# ─────────────────────────────────────────────────────────────

TOOLS = {
    "debt_by_branch": debt_by_branch,
    "student_count_trend": student_count_trend,
    "absentees_draft": absentees_draft,
    "revenue_forecast": revenue_forecast,
    "lead_conversion": lead_conversion,
    "weekly_director_report": weekly_director_report,
}
