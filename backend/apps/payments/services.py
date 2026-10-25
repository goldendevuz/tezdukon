"""
Payment va Debt hisoblash servislari.

QARZ MODELI — FAQAT JORIY OY (davr = oy boshi..oy oxiri):
  expected = oylik_net * (davrdagi rejalashtirilgan darslar / oydagi jami darslar)
  total_paid = shu oyga tegishli (confirmed − refunded) to'lovlar
  debt = max(0, expected - total_paid)

QOIDALAR:
  - Kelajakdagi oylar va kursning qolgan to'liq davri qarz sifatida chiqarilmaydi.
  - Oy o'rtasida qo'shilsa/ketsa — faqat shu davrdagi darslar bo'yicha pro-rata.
  - "Kelgan darslar uchun hisoblash" (DebtAdjustment) faqat joriy davrga ta'sir qiladi,
    oldingi oylar va to'lov tarixini o'zgartirmaydi.
  - Bekor qilingan / ko'chirilgan darslar (CANCELED, MOVED) hisob-kitobga kirmaydi.
"""

import logging
import calendar
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from apps.audit.services import log_action
from apps.payments.models import Payment, PaymentMethod, PaymentStatus, DebtAdjustment
from apps.students.models import Student, StudentStatus

logger = logging.getLogger(__name__)


#: Qarz FAQAT joriy oy uchun hisoblanadi (kelajak/to'liq kurs emas).
#: Oy o'rtasida qo'shilsa — o'sha oyda rejalashtirilgan darslar bo'yicha pro-rata.

_UZ_MONTHS = ["", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
              "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"]


def _month_bounds(d: date):
    """Sananing joriy oyi chegaralari (birinchi va oxirgi kun)."""
    return date(d.year, d.month, 1), date(d.year, d.month, calendar.monthrange(d.year, d.month)[1])


def _planned_lessons(weekdays, start: date, end: date) -> int:
    """[start, end] oralig'ida jadval kunlariga (isoweekday) to'g'ri keladigan darslar soni."""
    if not weekdays or end < start:
        return 0
    cnt, d, one = 0, start, timedelta(days=1)
    while d <= end:
        if d.isoweekday() in weekdays:
            cnt += 1
        d += one
    return cnt


def _q(v: Decimal) -> Decimal:
    return Decimal(v).quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def _current_month_expected(*, fee, discount_pct, scholarship, enrollment, left, weekdays, month_start, month_end):
    """
    Joriy oy uchun kutilgan summa (chegirmali), pro-rata bilan.
    -> dict: net_month, gross_month, expected_net, expected_gross, total_planned, period_planned,
             lesson_price, factor
    """
    fee = Decimal(fee or 0)
    net_month = max(Decimal("0"), fee * (Decimal("1") - Decimal(discount_pct) / Decimal("100")) - Decimal(scholarship or 0))
    gross_month = max(Decimal("0"), fee * (Decimal("1") - Decimal(discount_pct) / Decimal("100")))
    zero = {"net_month": net_month, "gross_month": gross_month, "expected_net": Decimal("0"),
            "expected_gross": Decimal("0"), "total_planned": 0, "period_planned": 0,
            "lesson_price": Decimal("0"), "factor": Decimal("0")}

    if not enrollment or enrollment > month_end:            # hali qo'shilmagan / kelajak
        return zero
    if left and left < month_start:                        # oy boshidan oldin ketgan
        return zero

    period_start = max(month_start, enrollment)
    period_end = min(month_end, left or month_end)
    total_planned = _planned_lessons(weekdays, month_start, month_end)
    period_planned = _planned_lessons(weekdays, period_start, period_end)

    if total_planned > 0:
        factor = Decimal(period_planned) / Decimal(total_planned)
        lesson_price = _q(net_month / Decimal(total_planned))
    else:
        # Jadval yo'q — kunlar bo'yicha pro-rata
        total_days = (month_end - month_start).days + 1
        period_days = max(0, (period_end - period_start).days + 1)
        factor = Decimal(period_days) / Decimal(total_days) if total_days else Decimal("1")
        lesson_price = Decimal("0")

    return {
        "net_month": net_month, "gross_month": gross_month,
        "expected_net": _q(net_month * factor), "expected_gross": _q(gross_month * factor),
        "total_planned": total_planned, "period_planned": period_planned,
        "lesson_price": lesson_price, "factor": factor,
    }


def _current_period_paid(student_id, year, month) -> Decimal:
    """Joriy oyga tegishli tasdiqlangan to'lovlar (confirmed − refunded)."""
    agg = (
        Payment.objects.filter(student_id=student_id, payment_year=year, payment_month=month)
        .aggregate(
            confirmed=Sum("amount", filter=Q(status=PaymentStatus.CONFIRMED)),
            refunded=Sum("amount", filter=Q(status=PaymentStatus.REFUNDED)),
        )
    )
    return (agg["confirmed"] or Decimal("0")) - (agg["refunded"] or Decimal("0"))


def calculate_student_debt(student: Student, as_of_date: Optional[date] = None) -> dict:
    """
    O'quvchining FAQAT JORIY OY qarzdorligini hisoblaydi.
    Oy o'rtasida qo'shilsa — o'sha oyda rejalashtirilgan darslar bo'yicha pro-rata.
    Kelajakdagi oylar va kursning qolgan davri qarz sifatida chiqarilmaydi.
    """
    if as_of_date is None:
        as_of_date = date.today()
    month_start, month_end = _month_bounds(as_of_date)

    base = {
        "expected": Decimal("0"), "gross_expected": Decimal("0"),
        "monthly_fee": Decimal("0"), "monthly_net_fee": Decimal("0"),
        "discount_percent": student.discount_percent, "scholarship_amount": student.scholarship_amount,
        "discount_savings": Decimal("0"), "total_paid": Decimal("0"),
        "debt": Decimal("0"), "overpayment": Decimal("0"), "months_calculated": 0,
        "period_label": f"{_UZ_MONTHS[as_of_date.month]} {as_of_date.year}",
        "period_start": month_start.isoformat(), "period_end": month_end.isoformat(),
        "enrollment_date": student.enrollment_date.isoformat() if student.enrollment_date else None,
        "planned_lessons": 0, "period_lessons": 0, "lesson_price": Decimal("0"),
    }
    if not student.group or not student.enrollment_date:
        return base

    weekdays = {s.weekday for s in student.group.schedules.all()}
    e = _current_month_expected(
        fee=student.group.monthly_fee, discount_pct=student.discount_percent,
        scholarship=student.scholarship_amount, enrollment=student.enrollment_date,
        left=student.left_date, weekdays=weekdays, month_start=month_start, month_end=month_end,
    )
    total_paid = _current_period_paid(student.id, as_of_date.year, as_of_date.month)
    expected = e["expected_net"]

    # "Kelgan darslar" tuzatishi — agar joriy davr uchun faol tuzatish bo'lsa, kutilgan summa o'shanga o'zgaradi
    adj = (
        DebtAdjustment.objects.filter(
            student=student, period_year=as_of_date.year, period_month=as_of_date.month, is_active=True
        ).order_by("-created_at").first()
    )
    if adj:
        expected = adj.adjusted_expected

    debt = max(Decimal("0"), expected - total_paid)
    overpayment = max(Decimal("0"), total_paid - expected)

    base.update({
        "expected": expected,
        "gross_expected": e["expected_gross"],
        "monthly_fee": student.group.monthly_fee,
        "monthly_net_fee": e["net_month"],
        "discount_savings": max(Decimal("0"), e["expected_gross"] - expected),
        "total_paid": total_paid,
        "debt": debt,
        "overpayment": overpayment,
        "months_calculated": round(float(e["factor"]), 2),
        "planned_lessons": e["total_planned"],
        "period_lessons": e["period_planned"],
        "lesson_price": e["lesson_price"],
        "is_adjusted": bool(adj),
        "adjustment": ({
            "attended_lessons": adj.attended_lessons, "held_lessons": adj.held_lessons,
            "lesson_price": float(adj.lesson_price), "original_expected": float(adj.original_expected),
            "adjusted_expected": float(adj.adjusted_expected), "reason": adj.reason,
            "created_at": adj.created_at.isoformat(),
        } if adj else None),
    })
    return base


def get_branch_debts(as_of_date: Optional[date] = None) -> dict:
    """
    Har bir filial bo'yicha o'quvchilarning jami qarzdorligini hisoblaydi.
    Samarali — 2 ta so'rov (o'quvchilar + to'lovlar), qolgani Python'da.
    -> {branch_id: Decimal(total_debt)}
    """
    debts: dict = {}
    for _sid, branch_id, debt in _compute_debts(as_of_date):
        if debt and branch_id:
            debts[branch_id] = debts.get(branch_id, Decimal("0")) + debt
    return debts


def get_student_debts(as_of_date: Optional[date] = None) -> dict:
    """
    Har bir bola bo'yicha qarzdorlik.
    -> {student_id: Decimal(debt)} — faqat qarzi borlar.
    """
    return {sid: debt for sid, _bid, debt in _compute_debts(as_of_date) if debt}


def _bulk_current_balances(as_of_date: Optional[date] = None):
    """
    Barcha faol/to'xtatilgan bolalar uchun JORIY OY balansini samarali hisoblaydi (3 so'rov).
    -> [(student_id, branch_id, Decimal(balance)), ...]  balance>0 = qarz, <0 = haqdor.
    """
    from apps.groups.models import GroupSchedule

    if as_of_date is None:
        as_of_date = date.today()
    month_start, month_end = _month_bounds(as_of_date)

    students = Student.objects.filter(
        status__in=[StudentStatus.ACTIVE, StudentStatus.PAUSED],
        group__isnull=False,
        enrollment_date__isnull=False,
    ).values(
        "id", "branch_id", "group_id", "enrollment_date", "left_date",
        "discount_percent", "scholarship_amount", "group__monthly_fee",
    )

    # Guruh jadval kunlari (pro-rata uchun)
    gwd: dict = {}
    for gs in GroupSchedule.objects.values("group_id", "weekday"):
        gwd.setdefault(gs["group_id"], set()).add(gs["weekday"])

    # Faqat JORIY OY to'lovlari (confirmed − refunded) — bola bo'yicha
    paid_by_student: dict = {}
    for r in (
        Payment.objects.filter(payment_year=as_of_date.year, payment_month=as_of_date.month)
        .values("student_id")
        .annotate(
            confirmed=Sum("amount", filter=Q(status=PaymentStatus.CONFIRMED)),
            refunded=Sum("amount", filter=Q(status=PaymentStatus.REFUNDED)),
        )
    ):
        paid_by_student[r["student_id"]] = (r["confirmed"] or Decimal("0")) - (r["refunded"] or Decimal("0"))

    # Joriy davr uchun faol "kelgan darslar" tuzatishlari
    adj_by_student = {
        a["student_id"]: a["adjusted_expected"]
        for a in DebtAdjustment.objects.filter(
            period_year=as_of_date.year, period_month=as_of_date.month, is_active=True
        ).values("student_id", "adjusted_expected")
    }

    out = []
    for s in students:
        if s["id"] in adj_by_student:
            expected = adj_by_student[s["id"]]
        else:
            e = _current_month_expected(
                fee=s["group__monthly_fee"], discount_pct=s["discount_percent"],
                scholarship=s["scholarship_amount"], enrollment=s["enrollment_date"],
                left=s["left_date"], weekdays=gwd.get(s["group_id"], set()),
                month_start=month_start, month_end=month_end,
            )
            expected = e["expected_net"]
        bal = expected - paid_by_student.get(s["id"], Decimal("0"))
        out.append((s["id"], s["branch_id"], bal))
    return out


def get_student_balances(as_of_date: Optional[date] = None) -> dict:
    """Har bir bola uchun JORIY OY balansi. musbat = qarz, manfiy = haqdor (ortiqcha to'lov)."""
    return {sid: bal for sid, _bid, bal in _bulk_current_balances(as_of_date)}


def _compute_debts(as_of_date: Optional[date] = None):
    """Faol/to'xtatilgan bolalarning JORIY OY qarzi. -> [(student_id, branch_id, Decimal(debt)), ...]."""
    return [(sid, bid, max(Decimal("0"), bal)) for sid, bid, bal in _bulk_current_balances(as_of_date)]


def _count_active_months(enrollment: date, end: date) -> Decimal:
    """
    Enrollment dan end gacha necha oy aktiv ekanini hisoblaydi.
    Qoida: enrollment oyi to'liq hisoblanadi (partial month = full month).
    """
    if end < enrollment:
        return Decimal("0")

    # Yillar va oylar farqi
    months = (end.year - enrollment.year) * 12 + (end.month - enrollment.month)

    # So'nggi oy yakunlanmagan bo'lsa ham hisoblaydi
    if end.day >= 1:
        months += 1

    return max(Decimal("0"), Decimal(months))


def get_debtors_queryset(branch_id: Optional[int] = None):
    """
    Barcha qarzdor o'quvchilarni qaytaradi.
    Annotate ishlatiladi — Python loop yo'q.
    """
    from django.db.models import OuterRef, Subquery
    from apps.students.models import Student

    qs = Student.objects.filter(
        status=StudentStatus.ACTIVE,
        group__isnull=False,
        enrollment_date__isnull=False,
    ).select_related("parent", "group", "branch")

    if branch_id:
        qs = qs.filter(branch_id=branch_id)

    return qs


@transaction.atomic
def create_payment(
    *,
    student: Student,
    amount: Decimal,
    payment_month: int,
    payment_year: int,
    method: str,
    created_by,
    payment_date: Optional[date] = None,
    comment: str = "",
    auto_confirm: bool = True,
) -> Payment:
    """
    To'lov yaratish.
    - Receipt number avtomatik generatsiya qilinadi
    - Audit log yoziladi
    - Celery orqali receipt yuboriladi (transaction.on_commit)
    """
    if payment_date is None:
        payment_date = date.today()

    receipt_number = _generate_receipt_number(student.branch_id)

    status = PaymentStatus.CONFIRMED if auto_confirm else PaymentStatus.PENDING

    payment = Payment.objects.create(
        student=student,
        branch=student.branch,
        group=student.group,
        amount=amount,
        payment_month=payment_month,
        payment_year=payment_year,
        payment_date=payment_date,
        method=method,
        status=status,
        receipt_number=receipt_number,
        comment=comment,
        created_by=created_by,
        confirmed_by=created_by if auto_confirm else None,
    )

    log_action(
        user=created_by,
        action="payment_created",
        obj=payment,
        after_data={
            "amount": str(amount),
            "student": str(student),
            "month": f"{payment_month}/{payment_year}",
            "method": method,
        },
    )

    # §14.2 — tasdiqlangan to'lov ochiq hisob-fakturalarga taqsimlanadi
    if payment.status == PaymentStatus.CONFIRMED:
        _allocate_to_invoices(payment)

    # Receipt yuborish — transaction commit bo'lgandan keyin
    transaction.on_commit(lambda: _send_receipt_async(payment.id))

    return payment


def _allocate_to_invoices(payment: Payment):
    """Hisob-faktura moduliga bog'lash — taqsimot xatosi to'lovni buzmasligi kerak."""
    try:
        from apps.billing.services import allocate_payment

        allocate_payment(payment)
    except Exception:  # noqa: BLE001
        logger.warning("To'lovni hisob-fakturaga taqsimlab bo'lmadi", exc_info=True)


def _deallocate_from_invoices(payment: Payment):
    try:
        from apps.billing.services import deallocate_payment

        deallocate_payment(payment)
    except Exception:  # noqa: BLE001
        logger.warning("To'lov taqsimotini qaytarib bo'lmadi", exc_info=True)


def _generate_receipt_number(branch_id: int) -> str:
    """Unique receipt number: YYYY-MM-BRANCH-XXXXX."""
    from django.utils.timezone import now
    import random

    now_dt = now()
    rand = random.randint(10000, 99999)
    return f"{now_dt.year}{now_dt.month:02d}-B{branch_id}-{rand}"


def _send_receipt_async(payment_id: int):
    from apps.notifications.tasks import send_payment_receipt_task
    send_payment_receipt_task.delay(payment_id)


@transaction.atomic
def cancel_payment(payment: Payment, canceled_by, reason: str) -> Payment:
    """To'lovni bekor qilish — o'chirish emas."""
    if payment.status == PaymentStatus.CANCELED:
        raise ValueError("Bu to'lov allaqachon bekor qilingan")

    before_status = payment.status

    payment.status = PaymentStatus.CANCELED
    payment.canceled_by = canceled_by
    payment.canceled_reason = reason
    payment.canceled_at = timezone.now()
    payment.save(update_fields=["status", "canceled_by", "canceled_reason", "canceled_at", "updated_at"])

    # §14.2 — bekor qilingan to'lov hisob-fakturalardan yechiladi
    if before_status == PaymentStatus.CONFIRMED:
        _deallocate_from_invoices(payment)

    log_action(
        user=canceled_by,
        action="payment_canceled",
        obj=payment,
        before_data={"status": before_status},
        after_data={"status": PaymentStatus.CANCELED, "reason": reason},
    )

    return payment


def get_branch_cashbox(branch_id: int, year: int, month: int) -> dict:
    """
    Filial kassasi: tushum - xarajat = sof foyda.
    Aggregate ishlatiladi — loop yo'q.
    """
    from apps.expenses.models import Expense, ExpenseStatus

    total_income = (
        Payment.objects.filter(
            branch_id=branch_id,
            payment_year=year,
            payment_month=month,
            status=PaymentStatus.CONFIRMED,
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    income_by_method = {}
    for method_value, _ in PaymentMethod.choices:
        amount = (
            Payment.objects.filter(
                branch_id=branch_id,
                payment_year=year,
                payment_month=month,
                status=PaymentStatus.CONFIRMED,
                method=method_value,
            ).aggregate(total=Sum("amount"))["total"]
            or Decimal("0")
        )
        income_by_method[method_value] = amount

    total_expense = (
        Expense.objects.filter(
            branch_id=branch_id,
            date__year=year,
            date__month=month,
            status=ExpenseStatus.PAID,
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0")
    )

    return {
        "total_income": total_income,
        "total_expense": total_expense,
        "net_profit": total_income - total_expense,
        "income_by_method": income_by_method,
    }


# ═══════════════════════════════════════════════════════════════════
# "Kelgan darslar uchun hisoblash" — faqat JORIY davrga ta'sir qiladi
# ═══════════════════════════════════════════════════════════════════

def _attended_stats(student, weekdays, month_start, month_end):
    """
    Joriy davr darslari statistikasi.
    -> (planned, held, attended, not_held)
       held  = rejalashtirilgan − (bekor qilingan / ko'chirilgan)  [haqiqatan o'tkazilgan]
       attended = bola qatnashgan darslar
    """
    from apps.attendance.models import Attendance, PRESENT_STATUSES, NOT_HELD_STATUSES

    planned = _planned_lessons(weekdays, month_start, month_end)
    recs = Attendance.objects.filter(
        student=student, lesson_date__gte=month_start, lesson_date__lte=month_end
    )
    attended = recs.filter(status__in=PRESENT_STATUSES).count()
    not_held = recs.filter(status__in=NOT_HELD_STATUSES).count()
    held = max(0, planned - not_held) if planned else recs.exclude(status__in=NOT_HELD_STATUSES).count()
    return planned, held, min(attended, held or attended), not_held


def preview_attended_debt(student: Student, as_of_date: Optional[date] = None) -> dict:
    """
    "Kelgan darslar uchun hisoblash" — oldindan ko'rish (hech nima saqlanmaydi).
    Faqat joriy davr: avvalgi qarz → kelmagan darslar chegirmasi → yangi qarz.
    """
    if as_of_date is None:
        as_of_date = date.today()
    month_start, month_end = _month_bounds(as_of_date)
    weekdays = {s.weekday for s in student.group.schedules.all()} if student.group else set()

    e = _current_month_expected(
        fee=student.group.monthly_fee if student.group else 0,
        discount_pct=student.discount_percent, scholarship=student.scholarship_amount,
        enrollment=student.enrollment_date, left=student.left_date,
        weekdays=weekdays, month_start=month_start, month_end=month_end,
    )
    planned, held, attended, not_held = _attended_stats(student, weekdays, month_start, month_end)

    base_count = held or planned
    lesson_price = _q(e["net_month"] / Decimal(base_count)) if base_count else Decimal("0")
    attended_expected = _q(lesson_price * Decimal(attended))

    paid = _current_period_paid(student.id, as_of_date.year, as_of_date.month)
    current = calculate_student_debt(student, as_of_date)
    current_expected = current["expected"]
    current_debt = current["debt"]
    new_debt = max(Decimal("0"), attended_expected - paid)

    return {
        "period_label": f"{_UZ_MONTHS[as_of_date.month]} {as_of_date.year}",
        "period_start": month_start.isoformat(), "period_end": month_end.isoformat(),
        "enrollment_date": student.enrollment_date.isoformat() if student.enrollment_date else None,
        "planned_lessons": planned,
        "held_lessons": held,
        "not_held_lessons": not_held,       # bekor qilingan / ko'chirilgan (hisobga olinmaydi)
        "attended_lessons": attended,
        "missed_lessons": max(0, held - attended),
        "lesson_price": lesson_price,
        "monthly_net_fee": e["net_month"],
        "total_paid": paid,
        "current_expected": current_expected,
        "current_debt": current_debt,
        "attended_expected": attended_expected,
        "new_debt": new_debt,
        "discount": max(Decimal("0"), current_debt - new_debt),
        "is_adjusted": current.get("is_adjusted", False),
    }


@transaction.atomic
def apply_attended_adjustment(student: Student, user, reason: str = "", as_of_date: Optional[date] = None) -> dict:
    """Qatnashilgan darslar bo'yicha qayta hisoblashni JORIY davr uchun saqlaydi (alohida tuzatish)."""
    if as_of_date is None:
        as_of_date = date.today()
    y, m = as_of_date.year, as_of_date.month
    p = preview_attended_debt(student, as_of_date)

    # Avvalgi faol tuzatishni yopamiz (bir davrda bitta faol tuzatish)
    DebtAdjustment.objects.filter(
        student=student, period_year=y, period_month=m, is_active=True
    ).update(is_active=False, reverted_at=timezone.now(), reverted_by=user)

    adj = DebtAdjustment.objects.create(
        student=student, period_year=y, period_month=m, kind=DebtAdjustment.KIND_ATTENDED,
        original_expected=p["current_expected"], adjusted_expected=p["attended_expected"],
        held_lessons=p["held_lessons"], attended_lessons=p["attended_lessons"],
        lesson_price=p["lesson_price"],
        reason=reason or f"{p['period_label']} qarzdorligi qatnashilgan darslar asosida qayta hisoblandi",
        created_by=user, is_active=True,
    )
    log_action(
        user=user, action="DEBT_ADJUST_ATTENDED", obj=student,
        before_data={"expected": str(p["current_expected"]), "debt": str(p["current_debt"])},
        after_data={"expected": str(p["attended_expected"]), "debt": str(p["new_debt"]),
                    "attended": p["attended_lessons"], "held": p["held_lessons"],
                    "period": p["period_label"], "adjustment_id": adj.id},
    )
    return calculate_student_debt(student, as_of_date)


@transaction.atomic
def revert_current_adjustment(student: Student, user, as_of_date: Optional[date] = None) -> dict:
    """"Dastlabki hisob-kitobni tiklash" — faqat joriy davr tuzatishini bekor qiladi."""
    if as_of_date is None:
        as_of_date = date.today()
    y, m = as_of_date.year, as_of_date.month
    qs = DebtAdjustment.objects.filter(student=student, period_year=y, period_month=m, is_active=True)
    existing = list(qs)
    qs.update(is_active=False, reverted_at=timezone.now(), reverted_by=user)
    if existing:
        log_action(
            user=user, action="DEBT_ADJUST_REVERT", obj=student,
            before_data={"expected": str(existing[0].adjusted_expected)},
            after_data={"expected": str(existing[0].original_expected),
                        "period": f"{_UZ_MONTHS[m]} {y}", "adjustment_id": existing[0].id},
        )
    return calculate_student_debt(student, as_of_date)


def get_adjustment_history(student: Student, limit: int = 20) -> list:
    """O'zgarishlar tarixi — kim, qachon, eski/yangi summa, sabab, qaysi davr."""
    out = []
    for a in student.debt_adjustments.select_related("created_by", "reverted_by")[:limit]:
        out.append({
            "id": a.id,
            "period": f"{_UZ_MONTHS[a.period_month]} {a.period_year}",
            "original_expected": float(a.original_expected),
            "adjusted_expected": float(a.adjusted_expected),
            "attended_lessons": a.attended_lessons, "held_lessons": a.held_lessons,
            "lesson_price": float(a.lesson_price),
            "reason": a.reason,
            "is_active": a.is_active,
            "created_by": a.created_by.full_name if a.created_by else "—",
            "created_at": a.created_at.isoformat(),
            "reverted_at": a.reverted_at.isoformat() if a.reverted_at else None,
            "reverted_by": a.reverted_by.full_name if a.reverted_by else None,
        })
    return out
