"""
§14.3 To'lov shlyuzi servislari.

Oqim:
  1. `create_transaction` — hisob-faktura uchun to'lov havolasi yaratadi.
  2. Ota-ona havolaga o'tadi, provayder to'lovni qabul qiladi.
  3. Provayder webhook yuboradi → `process_webhook` idempotent qayta ishlaydi:
     'paid' bo'lsa Payment yaratiladi (u avtomatik invoice'ga taqsimlanadi).
  4. `refund_transaction` — qaytarish (to'liq yoki qisman), Payment storno bilan.
"""

import logging
import secrets
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.gateway.models import (
    TERMINAL_STATES,
    PaymentTransaction,
    TransactionState,
    WebhookEvent,
)
from apps.gateway.providers import get_provider

logger = logging.getLogger(__name__)


def _gen_order_id(provider: str) -> str:
    return f"{provider[:2].upper()}-{timezone.now():%Y%m%d}-{secrets.token_hex(4).upper()}"


@transaction.atomic
def create_transaction(invoice, provider_code: str, user=None) -> PaymentTransaction:
    """Hisob-faktura uchun shlyuz tranzaksiyasi + to'lov havolasi yaratadi."""
    from apps.billing.models import CLOSED_STATUSES

    if invoice.status in CLOSED_STATUSES:
        raise ValidationError("Yopilgan hisob-fakturaga to'lov havolasi yaratib bo'lmaydi.")

    amount = invoice.balance
    if amount <= 0:
        raise ValidationError("Hisob-faktura qoldig'i nol — to'lov talab qilinmaydi.")

    provider = get_provider(provider_code)

    txn = PaymentTransaction.objects.create(
        provider=provider_code,
        invoice=invoice,
        student=invoice.student,
        amount=amount,
        order_id=_gen_order_id(provider_code),
        commission=provider.commission_for(amount),
        state=TransactionState.PENDING,
        created_by=user,
    )
    txn.pay_url = provider.create_checkout(txn)
    txn.save(update_fields=["pay_url"])

    log_action(
        user=user, action="GATEWAY_TXN_CREATED", obj=txn,
        after_data={"provider": provider_code, "amount": str(amount), "order_id": txn.order_id},
    )
    return txn


@transaction.atomic
def process_webhook(provider_code: str, payload: dict, signature: str = "") -> dict:
    """
    Provayder webhook'ini idempotent qayta ishlaydi.

    payload (sandbox shakli):
      {event_id, order_id, provider_transaction_id, event: paid|canceled|failed}

    -> {ok, state, note}
    """
    provider = get_provider(provider_code)
    if not provider.verify_signature(payload, signature):
        raise ValidationError("Webhook imzosi noto'g'ri.")

    event_id = str(payload.get("event_id") or "").strip()
    order_id = str(payload.get("order_id") or "").strip()
    event = str(payload.get("event") or "").strip().lower()
    if not event_id or not order_id:
        raise ValidationError("event_id va order_id majburiy.")

    # Idempotency №1: shu event allaqachon qabul qilinganmi
    existing = WebhookEvent.objects.filter(provider=provider_code, event_id=event_id).first()
    if existing and existing.processed:
        return {"ok": True, "state": "duplicate", "note": "Takroriy webhook — o'tkazib yuborildi."}

    try:
        txn = PaymentTransaction.objects.select_for_update().get(
            provider=provider_code, order_id=order_id,
        )
    except PaymentTransaction.DoesNotExist:
        WebhookEvent.objects.create(
            provider=provider_code, event_id=event_id, payload=payload,
            processed=False, result_note="Tranzaksiya topilmadi",
        )
        raise ValidationError("Bunday order_id bo'yicha tranzaksiya yo'q.")

    evt = existing or WebhookEvent(provider=provider_code, event_id=event_id)
    evt.payload = payload
    evt.transaction = txn

    # Idempotency №2: tranzaksiya allaqachon yakuniy holatda
    if txn.state == TransactionState.PAID and event == "paid":
        evt.processed = True
        evt.result_note = "Allaqachon to'langan"
        _safe_save_event(evt)
        return {"ok": True, "state": txn.state, "note": "Allaqachon to'langan."}
    if txn.state in TERMINAL_STATES:
        evt.processed = True
        evt.result_note = f"Yakuniy holat: {txn.state}"
        _safe_save_event(evt)
        return {"ok": True, "state": txn.state, "note": "Tranzaksiya yopilgan."}

    note = ""
    if event == "paid":
        txn.provider_transaction_id = str(payload.get("provider_transaction_id") or "")
        _mark_paid(txn)
        note = "To'lov qabul qilindi va hisob-fakturaga taqsimlandi."
    elif event == "canceled":
        txn.state = TransactionState.CANCELED
        txn.save(update_fields=["state", "updated_at"])
        note = "To'lov bekor qilindi."
    elif event == "failed":
        txn.state = TransactionState.FAILED
        txn.save(update_fields=["state", "updated_at"])
        note = "To'lov rad etildi."
    else:
        raise ValidationError(f"Noma'lum event turi: {event}")

    evt.processed = True
    evt.result_note = note
    _safe_save_event(evt)

    log_action(
        user=None, action="GATEWAY_WEBHOOK_PROCESSED", obj=txn,
        after_data={"event": event, "event_id": event_id, "state": txn.state},
    )
    return {"ok": True, "state": txn.state, "note": note}


def _safe_save_event(evt: WebhookEvent):
    try:
        evt.save()
    except IntegrityError:
        # Bir vaqtda kelgan bir xil event — birinchisi yozilgan, bu o'tkazib yuboriladi
        pass


def _mark_paid(txn: PaymentTransaction):
    """Tranzaksiyani to'langan deb belgilaydi va Payment yaratadi."""
    from apps.payments.services import create_payment

    payment = create_payment(
        student=txn.student,
        amount=txn.amount,
        payment_month=txn.invoice.period_month,
        payment_year=txn.invoice.period_year,
        method=txn.provider,  # PAYME/CLICK/UZUM PaymentMethod bilan mos
        created_by=txn.created_by,
        comment=f"Shlyuz: {txn.provider} · {txn.order_id}",
        auto_confirm=True,
    )

    txn.payment = payment
    txn.state = TransactionState.PAID
    txn.paid_at = timezone.now()
    txn.save(update_fields=["payment", "state", "paid_at", "provider_transaction_id", "updated_at"])


@transaction.atomic
def refund_transaction(txn: PaymentTransaction, amount: Decimal, user, reason: str) -> PaymentTransaction:
    """
    §14.3 Refund — to'liq yoki qisman. Payment storno bilan bekor qilinadi.
    Moliyaviy yozuv o'chirilmaydi (§14.7).
    """
    if txn.state not in (TransactionState.PAID, TransactionState.PARTIALLY_REFUNDED):
        raise ValidationError("Faqat muvaffaqiyatli to'lovni qaytarish mumkin.")
    if amount <= 0:
        raise ValidationError("Qaytarish summasi musbat bo'lishi kerak.")
    if amount > txn.refundable_amount:
        raise ValidationError(
            f"Qaytarish summasi qoldiqdan ({txn.refundable_amount}) katta bo'lishi mumkin emas."
        )
    if not reason.strip():
        raise ValidationError("Qaytarish sababi ko'rsatilishi shart.")

    txn.refunded_amount += amount
    if txn.refunded_amount >= txn.amount:
        txn.state = TransactionState.REFUNDED
    else:
        txn.state = TransactionState.PARTIALLY_REFUNDED
    txn.save(update_fields=["refunded_amount", "state", "updated_at"])

    # To'liq refund bo'lsa asosiy Payment'ni bekor qilamiz (taqsimot orqaga qaytadi)
    if txn.state == TransactionState.REFUNDED and txn.payment:
        from apps.payments.models import PaymentStatus
        from apps.payments.services import cancel_payment

        if txn.payment.status == PaymentStatus.CONFIRMED:
            cancel_payment(txn.payment, user, f"Shlyuz refund: {reason}")

    log_action(
        user=user, action="GATEWAY_REFUND", obj=txn,
        after_data={"amount": str(amount), "reason": reason, "state": txn.state},
    )
    return txn


# ─────────────────────────────────────────────────────────────
# Sandbox simulyatori — real provayder o'rniga to'lovni "bosadi"
# ─────────────────────────────────────────────────────────────


def simulate_payment(txn: PaymentTransaction, event: str = "paid") -> dict:
    """
    Sandbox: real provayder webhookini taqlid qiladi.
    Test va demo uchun — dev tugmasi 'To'lovni simulyatsiya qilish' shuni chaqiradi.
    """
    import json

    payload = {
        "event_id": f"sim-{secrets.token_hex(6)}",
        "order_id": txn.order_id,
        "provider_transaction_id": f"SB{secrets.token_hex(8).upper()}",
        "event": event,
    }
    provider = get_provider(txn.provider)
    signature = provider.sign(json.dumps(payload, sort_keys=True, separators=(",", ":")))
    return process_webhook(txn.provider, payload, signature)
