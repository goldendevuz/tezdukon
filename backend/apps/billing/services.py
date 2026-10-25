"""
§14.2 Hisob-faktura servislari.

Tamoyillar (§14.7):
  - Hisob-faktura o'chirilmaydi — bekor qilinadi (sabab + audit).
  - Chegirma, jarima va qayta hisoblash alohida satr sifatida yoziladi,
    hech qachon asosiy summani "jimgina" o'zgartirmaydi.
  - To'lov eng eski ochiq hisob-fakturadan boshlab taqsimlanadi.
"""

import calendar
import logging
from datetime import date
from decimal import Decimal

from django.db import transaction
from django.db.models import Max, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.billing.models import (
    CLOSED_STATUSES,
    OPEN_STATUSES,
    Invoice,
    InvoiceLine,
    InvoiceStatus,
    LineKind,
    StudentService,
    StudentTariff,
)

logger = logging.getLogger(__name__)

#: To'lov muddati — oy boshidan necha kun
DEFAULT_DUE_DAY = 10


# ─────────────────────────────────────────────────────────────
# Tarif tanlash
# ─────────────────────────────────────────────────────────────


def _still_running(on_date: date):
    """ended_on bo'sh yoki hali tugamagan."""
    return Q(ended_on__isnull=True) | Q(ended_on__gte=on_date)


def get_active_tariff(student, on_date: date):
    """Bolaning shu sanadagi amaldagi tarifi (yo'q bo'lsa None)."""
    assignment = (
        StudentTariff.objects.filter(student=student, started_on__lte=on_date)
        .filter(_still_running(on_date))
        .select_related("tariff")
        .order_by("-started_on")
        .first()
    )
    if assignment and assignment.tariff.is_effective_on(on_date):
        return assignment.tariff
    return None


def get_active_services(student, on_date: date):
    return (
        StudentService.objects.filter(student=student, started_on__lte=on_date)
        .filter(_still_running(on_date))
        .select_related("service")
    )


def _generate_number(branch_id: int, year: int, month: int) -> str:
    prefix = f"INV-{branch_id}-{year}{month:02d}"
    last = (
        Invoice.objects.filter(number__startswith=prefix)
        .aggregate(m=Max("number"))["m"]
    )
    seq = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{prefix}-{seq:04d}"


# ─────────────────────────────────────────────────────────────
# Yaratish
# ─────────────────────────────────────────────────────────────


@transaction.atomic
def generate_invoice(student, year: int, month: int, user=None, due_date: date | None = None) -> Invoice:
    """
    Bola uchun oylik hisob-faktura yaratadi (qoralama).

    Idempotent: shu oy uchun bekor qilinmagan hisob-faktura mavjud bo'lsa,
    yangisi yaratilmaydi — mavjudi qaytariladi.
    """
    if not student.branch_id:
        raise ValidationError("Bolaning filiali belgilanmagan.")

    existing = (
        Invoice.objects.filter(student=student, period_year=year, period_month=month)
        .exclude(status=InvoiceStatus.CANCELED)
        .first()
    )
    if existing:
        return existing

    period_start = date(year, month, 1)
    period_end = date(year, month, calendar.monthrange(year, month)[1])

    tariff = get_active_tariff(student, period_start)
    # Tarif biriktirilmagan bo'lsa guruh oylik to'lovi zaxira sifatida ishlatiladi
    base_price = tariff.price if tariff else (student.group.monthly_fee if student.group else Decimal("0"))
    if base_price <= 0:
        raise ValidationError("Bola uchun tarif ham, guruh oylik to'lovi ham topilmadi.")

    invoice = Invoice.objects.create(
        number=_generate_number(student.branch_id, year, month),
        student=student,
        branch=student.branch,
        period_year=year,
        period_month=month,
        issue_date=timezone.localdate(),
        due_date=due_date or date(year, month, min(DEFAULT_DUE_DAY, period_end.day)),
        status=InvoiceStatus.DRAFT,
        created_by=user,
    )

    lines = [
        InvoiceLine(
            invoice=invoice, kind=LineKind.TARIFF,
            description=tariff.name if tariff else f"{student.group.name} — oylik to'lov",
            quantity=Decimal("1"), unit_price=base_price, amount=base_price,
        )
    ]

    for assignment in get_active_services(student, period_start):
        svc = assignment.service
        lines.append(InvoiceLine(
            invoice=invoice, kind=LineKind.SERVICE, description=svc.name,
            quantity=Decimal("1"), unit_price=svc.price, amount=svc.price,
        ))

    # §14.1 chegirma va imtiyoz qoidalari — alohida satr sifatida
    gross = sum(line.amount for line in lines)
    if student.discount_percent > 0:
        discount = (gross * student.discount_percent / Decimal("100")).quantize(Decimal("0.01"))
        lines.append(InvoiceLine(
            invoice=invoice, kind=LineKind.DISCOUNT,
            description=f"Chegirma {student.discount_percent}%",
            quantity=Decimal("1"), unit_price=discount, amount=discount,
        ))
    if student.scholarship_amount > 0:
        lines.append(InvoiceLine(
            invoice=invoice, kind=LineKind.DISCOUNT, description="Stipendiya",
            quantity=Decimal("1"), unit_price=student.scholarship_amount,
            amount=student.scholarship_amount,
        ))

    InvoiceLine.objects.bulk_create(lines)
    invoice.recalculate_totals()

    log_action(
        user=user, action="INVOICE_CREATED", obj=invoice,
        after_data={"number": invoice.number, "total": str(invoice.total)},
    )
    return invoice


# ─────────────────────────────────────────────────────────────
# Holat o'zgarishlari
# ─────────────────────────────────────────────────────────────


@transaction.atomic
def issue_invoice(invoice: Invoice, user) -> Invoice:
    if invoice.status != InvoiceStatus.DRAFT:
        raise ValidationError("Faqat qoralama hisob-fakturani rasmiylashtirish mumkin.")
    if not invoice.lines.exists():
        raise ValidationError("Bo'sh hisob-fakturani rasmiylashtirib bo'lmaydi.")

    invoice.status = InvoiceStatus.ISSUED
    invoice.save(update_fields=["status", "updated_at"])
    log_action(user=user, action="INVOICE_ISSUED", obj=invoice, after_data={"status": invoice.status})
    return invoice


@transaction.atomic
def send_invoice(invoice: Invoice, user) -> Invoice:
    """Ota-onaga yuboradi (§14.2)."""
    if invoice.status not in (InvoiceStatus.ISSUED, InvoiceStatus.OVERDUE):
        raise ValidationError("Faqat rasmiylashtirilgan hisob-fakturani yuborish mumkin.")

    invoice.status = InvoiceStatus.SENT
    invoice.sent_at = timezone.now()
    invoice.save(update_fields=["status", "sent_at", "updated_at"])

    log_action(user=user, action="INVOICE_SENT", obj=invoice, after_data={"status": invoice.status})
    transaction.on_commit(lambda: _notify_parent_invoice(invoice))
    return invoice


def _notify_parent_invoice(invoice: Invoice):
    try:
        from apps.notifications.models import NotificationType
        from apps.notifications.services import create_notification

        parent = invoice.student.parent
        if not parent or not parent.user_id:
            return
        create_notification(
            user=parent.user,
            title="Yangi hisob-faktura",
            message=(
                f"{invoice.student.full_name} uchun {invoice.period_month:02d}.{invoice.period_year} "
                f"hisob-fakturasi: {invoice.total:,.0f} so'm. To'lov muddati {invoice.due_date:%d.%m.%Y}."
            ),
            notification_type=NotificationType.PAYMENT_REMINDER,
            related_object=invoice,
        )
    except Exception:  # noqa: BLE001
        logger.warning("Hisob-faktura bildirishnomasi yuborilmadi", exc_info=True)


@transaction.atomic
def cancel_invoice(invoice: Invoice, user, reason: str) -> Invoice:
    """§14.7 — o'chirilmaydi, bekor qilinadi."""
    if not reason.strip():
        raise ValidationError("Bekor qilish sababi ko'rsatilishi shart.")
    if invoice.status in CLOSED_STATUSES:
        raise ValidationError("Bu hisob-faktura allaqachon yopilgan.")
    if invoice.paid_amount > 0:
        raise ValidationError(
            "To'lov qilingan hisob-fakturani bekor qilib bo'lmaydi — avval qaytarish rasmiylashtiriladi."
        )

    before = {"status": invoice.status}
    invoice.status = InvoiceStatus.CANCELED
    invoice.cancel_reason = reason
    invoice.save(update_fields=["status", "cancel_reason", "updated_at"])

    log_action(
        user=user, action="INVOICE_CANCELED", obj=invoice,
        before_data=before, after_data={"status": invoice.status, "reason": reason},
    )
    return invoice


# ─────────────────────────────────────────────────────────────
# Qayta hisoblash va jarima
# ─────────────────────────────────────────────────────────────


@transaction.atomic
def recalculate_for_absence(invoice: Invoice, absent_days: int, reason: str, user) -> Invoice:
    """
    §14.1 — ta'til / kasallik uchun qayta hisoblash.
    Kunlik narx = tarif satri / oydagi kunlar soni. Manfiy satr qo'shiladi.
    """
    if invoice.status in CLOSED_STATUSES:
        raise ValidationError("Yopilgan hisob-fakturani qayta hisoblab bo'lmaydi.")
    if absent_days <= 0:
        raise ValidationError("Kunlar soni musbat bo'lishi kerak.")
    if not reason.strip():
        raise ValidationError("Qayta hisoblash sababi ko'rsatilishi shart.")

    days_in_month = calendar.monthrange(invoice.period_year, invoice.period_month)[1]
    if absent_days > days_in_month:
        raise ValidationError(f"Kunlar soni oydagi kunlardan ({days_in_month}) ko'p bo'lmasligi kerak.")

    tariff_line = invoice.lines.filter(kind=LineKind.TARIFF).first()
    if not tariff_line:
        raise ValidationError("Tarif satri topilmadi.")

    daily = (tariff_line.amount / Decimal(days_in_month)).quantize(Decimal("0.01"))
    credit = (daily * absent_days).quantize(Decimal("0.01"))

    InvoiceLine.objects.create(
        invoice=invoice, kind=LineKind.RECALCULATION,
        description=f"Qayta hisoblash: {absent_days} kun ({reason})",
        quantity=Decimal(absent_days), unit_price=-daily, amount=-credit,
    )
    invoice.recalculate_totals()
    _refresh_payment_status(invoice)

    log_action(
        user=user, action="INVOICE_RECALCULATED", obj=invoice,
        after_data={"days": absent_days, "credit": str(credit), "reason": reason},
    )
    return invoice


@transaction.atomic
def apply_late_penalty(invoice: Invoice, user=None) -> Invoice | None:
    """§14.1 Kechikish jarimasi — muddati o'tgan va to'lanmagan hisob-fakturaga."""
    if not invoice.is_overdue:
        return None
    if invoice.lines.filter(kind=LineKind.PENALTY).exists():
        return None  # jarima bir marta qo'llanadi

    tariff = get_active_tariff(invoice.student, date(invoice.period_year, invoice.period_month, 1))
    percent = tariff.late_fee_percent if tariff else Decimal("0")
    if percent <= 0:
        return None

    penalty = (invoice.balance * percent / Decimal("100")).quantize(Decimal("0.01"))
    if penalty <= 0:
        return None

    InvoiceLine.objects.create(
        invoice=invoice, kind=LineKind.PENALTY,
        description=f"Kechikish jarimasi {percent}%",
        quantity=Decimal("1"), unit_price=penalty, amount=penalty,
    )
    invoice.recalculate_totals()
    _refresh_payment_status(invoice)

    log_action(user=user, action="INVOICE_PENALTY_APPLIED", obj=invoice, after_data={"penalty": str(penalty)})
    return invoice


# ─────────────────────────────────────────────────────────────
# To'lov taqsimoti
# ─────────────────────────────────────────────────────────────


def _refresh_payment_status(invoice: Invoice):
    """
    paid_amount va muddatga qarab statusni yangilaydi (yopilganlarga tegmaydi).

    paid_amount ham saqlanadi — chaqiruvchilar uni xotirada o'zgartiradi.
    """
    if invoice.status in (InvoiceStatus.CANCELED, InvoiceStatus.REFUNDED):
        return

    today = timezone.localdate()
    if invoice.total > 0 and invoice.paid_amount >= invoice.total:
        invoice.status = InvoiceStatus.PAID
        invoice.paid_at = invoice.paid_at or timezone.now()
    elif invoice.paid_amount > 0:
        invoice.status = InvoiceStatus.PARTIALLY_PAID
    elif invoice.due_date < today and invoice.status in OPEN_STATUSES:
        invoice.status = InvoiceStatus.OVERDUE

    invoice.save(update_fields=["status", "paid_amount", "paid_at", "updated_at"])


@transaction.atomic
def allocate_payment(payment) -> list[Invoice]:
    """
    Tasdiqlangan to'lovni eng eski ochiq hisob-fakturalarga taqsimlaydi.
    Ortiqcha qism taqsimlanmay qoladi (ota-ona balansi sifatida qarzda ko'rinadi).
    """
    from apps.payments.models import PaymentStatus

    if payment.status != PaymentStatus.CONFIRMED:
        return []

    remaining = payment.amount
    touched: list[Invoice] = []

    invoices = (
        Invoice.objects.select_for_update()
        .filter(student=payment.student, status__in=OPEN_STATUSES)
        .order_by("period_year", "period_month", "id")
    )

    for invoice in invoices:
        if remaining <= 0:
            break
        due = invoice.balance
        if due <= 0:
            continue

        applied = min(due, remaining)
        invoice.paid_amount += applied
        remaining -= applied
        _refresh_payment_status(invoice)
        touched.append(invoice)

    if touched:
        log_action(
            user=payment.confirmed_by or payment.created_by,
            action="PAYMENT_ALLOCATED", obj=payment,
            after_data={
                "invoices": [i.number for i in touched],
                "unallocated": str(remaining),
            },
        )
    return touched


@transaction.atomic
def deallocate_payment(payment) -> list[Invoice]:
    """To'lov bekor qilinganda taqsimotni orqaga qaytaradi."""
    remaining = payment.amount
    touched: list[Invoice] = []

    invoices = (
        Invoice.objects.select_for_update()
        .filter(student=payment.student, paid_amount__gt=0)
        .exclude(status=InvoiceStatus.CANCELED)
        .order_by("-period_year", "-period_month", "-id")
    )

    for invoice in invoices:
        if remaining <= 0:
            break
        taken = min(invoice.paid_amount, remaining)
        invoice.paid_amount -= taken
        remaining -= taken

        if invoice.paid_amount == 0 and invoice.status == InvoiceStatus.PAID:
            invoice.status = InvoiceStatus.ISSUED
            invoice.paid_at = None
        _refresh_payment_status(invoice)
        touched.append(invoice)

    return touched


# ─────────────────────────────────────────────────────────────
# Ommaviy amallar
# ─────────────────────────────────────────────────────────────


def generate_month_invoices(year: int, month: int, branch_id: int | None = None, user=None) -> dict:
    """Oy uchun barcha qatnashuvchi bolalarga hisob-faktura yaratadi."""
    from apps.students.models import ATTENDING_STATUSES, Student

    qs = Student.objects.filter(status__in=ATTENDING_STATUSES, branch__isnull=False)
    if branch_id:
        qs = qs.filter(branch_id=branch_id)

    created, skipped, failed = 0, 0, []
    for student in qs.select_related("branch", "group"):
        try:
            before = Invoice.objects.filter(
                student=student, period_year=year, period_month=month
            ).exclude(status=InvoiceStatus.CANCELED).exists()
            generate_invoice(student, year, month, user=user)
            if before:
                skipped += 1
            else:
                created += 1
        except ValidationError as e:
            failed.append({"student": student.full_name, "error": str(e.detail)})

    return {"created": created, "skipped": skipped, "failed": failed}


def _aging_bucket(days_overdue: int) -> str:
    """§14.4 aging guruhlari."""
    if days_overdue <= 0:
        return "current"
    if days_overdue <= 7:
        return "d1_7"
    if days_overdue <= 30:
        return "d8_30"
    if days_overdue <= 60:
        return "d31_60"
    return "d60_plus"


AGING_LABELS = {
    "current": "Muddati kelmagan",
    "d1_7": "1-7 kun",
    "d8_30": "8-30 kun",
    "d31_60": "31-60 kun",
    "d60_plus": "60+ kun",
}


def get_debt_aging(
    branch_id: int | None = None, as_of: date | None = None,
    org_branch_ids: list | None = None,
) -> dict:
    """
    §14.4 Qarzdorlik — bola bo'yicha qarz, aging guruhlari va umumiy jamlar.

    Har bir ochiq (to'lanmagan) hisob-faktura muddati bo'yicha guruhga tushadi.
    Bola darajasidagi eng eski qarz uning umumiy aging guruhini belgilaydi.

    §2.2: `org_branch_ids` berilsa — natija shu tashkilot filiallari bilan
    cheklanadi (agregat tashkilotdan chiqib ketmasligi uchun).
    """
    as_of = as_of or timezone.localdate()

    qs = (
        Invoice.objects.filter(status__in=OPEN_STATUSES)
        .select_related("student", "student__parent", "student__group", "branch")
        .order_by("student__last_name", "due_date")
    )
    if branch_id:
        qs = qs.filter(branch_id=branch_id)
    elif org_branch_ids is not None:
        qs = qs.filter(branch_id__in=org_branch_ids)

    by_student: dict[int, dict] = {}
    totals = {k: Decimal("0") for k in AGING_LABELS}
    totals_count = {k: 0 for k in AGING_LABELS}

    for invoice in qs:
        balance = invoice.balance
        if balance <= 0:
            continue

        days_overdue = (as_of - invoice.due_date).days
        bucket = _aging_bucket(days_overdue)

        row = by_student.setdefault(invoice.student_id, {
            "student_id": invoice.student_id,
            "student_name": invoice.student.full_name,
            "group": invoice.student.group.name if invoice.student.group else None,
            "branch": invoice.branch.name if invoice.branch else None,
            "parent_name": (
                invoice.student.parent.full_name if invoice.student.parent else None
            ),
            "parent_phone": (
                invoice.student.parent.phone if invoice.student.parent else None
            ),
            "total_debt": Decimal("0"),
            "invoice_count": 0,
            "max_days_overdue": 0,
            "worst_bucket": "current",
            "invoices": [],
        })

        row["total_debt"] += balance
        row["invoice_count"] += 1
        if days_overdue > row["max_days_overdue"]:
            row["max_days_overdue"] = days_overdue
            row["worst_bucket"] = bucket
        row["invoices"].append({
            "id": invoice.id,
            "number": invoice.number,
            "period": f"{invoice.period_month:02d}.{invoice.period_year}",
            "due_date": invoice.due_date.isoformat(),
            "balance": float(balance),
            "days_overdue": max(0, days_overdue),
            "bucket": bucket,
        })

        totals[bucket] += balance
        totals_count[bucket] += 1

    rows = sorted(
        by_student.values(), key=lambda r: (-r["max_days_overdue"], -r["total_debt"])
    )
    for r in rows:
        r["total_debt"] = float(r["total_debt"])
        r["worst_bucket_label"] = AGING_LABELS[r["worst_bucket"]]

    return {
        "as_of": as_of.isoformat(),
        "total_debt": float(sum(totals.values())),
        "debtor_count": len(rows),
        "aging": [
            {
                "bucket": k,
                "label": AGING_LABELS[k],
                "amount": float(totals[k]),
                "invoice_count": totals_count[k],
            }
            for k in AGING_LABELS
        ],
        "debtors": rows,
    }


def mark_overdue_invoices() -> int:
    """Muddati o'tgan hisob-fakturalarni belgilaydi (Celery beat uchun)."""
    today = timezone.localdate()
    qs = Invoice.objects.filter(
        status__in=(InvoiceStatus.ISSUED, InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID),
        due_date__lt=today,
    )
    count = 0
    for invoice in qs:
        if invoice.balance > 0:
            invoice.status = InvoiceStatus.OVERDUE
            invoice.save(update_fields=["status", "updated_at"])
            count += 1
    return count
