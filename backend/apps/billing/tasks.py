"""§14.2 Hisob-faktura fon vazifalari."""

import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task
def mark_overdue_invoices_task() -> int:
    """Muddati o'tgan hisob-fakturalarni 'Muddati o'tdi' holatiga o'tkazadi."""
    from apps.billing.services import mark_overdue_invoices

    count = mark_overdue_invoices()
    logger.info("Muddati o'tgan hisob-fakturalar: %s", count)
    return count


@shared_task
def apply_late_penalties_task() -> int:
    """
    Muddati o'tgan hisob-fakturalarga kechikish jarimasini qo'llaydi.
    Jarima har hisob-fakturaga bir marta qo'llanadi (servis tekshiradi).
    """
    from apps.billing.models import Invoice, InvoiceStatus
    from apps.billing.services import apply_late_penalty

    applied = 0
    for invoice in Invoice.objects.filter(status=InvoiceStatus.OVERDUE):
        if apply_late_penalty(invoice) is not None:
            applied += 1

    logger.info("Jarima qo'llangan hisob-fakturalar: %s", applied)
    return applied
