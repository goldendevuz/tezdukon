"""
§18.3 Dori berish workflow servislari.

Har bir holat o'zgarishi auditga yoziladi; dori berilganda ota-onaga xabar ketadi.
"""

import logging

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.health.models import MedicationAdministration, MedicationOrder, MedicationStatus

logger = logging.getLogger(__name__)


def _notify_parent(student, title: str, message: str, notification_type: str, obj=None):
    """Ota-onaga xabar — yuborilmasa asosiy amal buzilmaydi."""
    try:
        from apps.notifications.services import create_notification

        parent = student.parent
        if not parent or not parent.user_id:
            return
        create_notification(
            user=parent.user,
            title=title,
            message=message,
            notification_type=notification_type,
            related_object=obj,
        )
    except Exception:  # noqa: BLE001
        logger.warning("Ota-onaga xabar yuborilmadi", exc_info=True)


@transaction.atomic
def activate_order(order: MedicationOrder, user) -> MedicationOrder:
    """Tayinlovni amalga kiritish — ota-ona roziligi va hujjat shart (§18.3)."""
    if order.status != MedicationStatus.PENDING:
        raise ValidationError("Faqat tasdiq kutayotgan tayinlovni faollashtirish mumkin.")
    if not order.parent_consent:
        raise ValidationError("Ota-onaning roziligi olinmagan.")
    if not order.doctor_document_note.strip():
        raise ValidationError("Shifokor hujjati biriktirilmagan.")

    before = {"status": order.status}
    order.status = MedicationStatus.ACTIVE
    order.save(update_fields=["status", "updated_at"])

    log_action(
        user=user, action="MEDICATION_ORDER_ACTIVATED", obj=order,
        before_data=before, after_data={"status": order.status},
    )
    return order


@transaction.atomic
def administer(order: MedicationOrder, user, dose_given: str, given_at=None, note: str = "") -> MedicationAdministration:
    """Dori berildi — fakt yoziladi, ota-onaga xabar ketadi."""
    if order.status != MedicationStatus.ACTIVE:
        raise ValidationError("Faqat amaldagi tayinlov bo'yicha dori berish mumkin.")

    given_at = given_at or timezone.now()
    given_date = timezone.localtime(given_at).date()
    if not (order.start_date <= given_date <= order.end_date):
        raise ValidationError("Berish sanasi tayinlov muddatidan tashqarida.")

    record = MedicationAdministration.objects.create(
        order=order, given_at=given_at, dose_given=dose_given, given_by=user, note=note,
    )

    log_action(
        user=user, action="MEDICATION_ADMINISTERED", obj=record,
        after_data={"order": order.id, "dose": dose_given, "given_at": given_at.isoformat()},
    )

    transaction.on_commit(lambda: _notify_parent(
        order.student,
        title="Dori berildi",
        message=(
            f"{order.student.full_name} ga {order.medication_name} "
            f"({dose_given}) {timezone.localtime(given_at):%d.%m.%Y %H:%M} da berildi."
        ),
        notification_type="MEDICATION_GIVEN",
        obj=record,
    ))
    return record


@transaction.atomic
def complete_order(order: MedicationOrder, user) -> MedicationOrder:
    if order.status != MedicationStatus.ACTIVE:
        raise ValidationError("Faqat amaldagi tayinlovni yakunlash mumkin.")

    before = {"status": order.status}
    order.status = MedicationStatus.COMPLETED
    order.save(update_fields=["status", "updated_at"])
    log_action(
        user=user, action="MEDICATION_ORDER_COMPLETED", obj=order,
        before_data=before, after_data={"status": order.status},
    )
    return order


@transaction.atomic
def cancel_order(order: MedicationOrder, user, reason: str) -> MedicationOrder:
    """Bekor qilish — yozuv o'chirilmaydi, holat o'zgaradi (§14.7 tamoyili)."""
    if order.status in (MedicationStatus.CANCELED, MedicationStatus.COMPLETED):
        raise ValidationError("Bu tayinlov allaqachon yopilgan.")
    if not reason.strip():
        raise ValidationError("Bekor qilish sababi ko'rsatilishi shart.")

    before = {"status": order.status}
    order.status = MedicationStatus.CANCELED
    order.cancel_reason = reason
    order.save(update_fields=["status", "cancel_reason", "updated_at"])

    log_action(
        user=user, action="MEDICATION_ORDER_CANCELED", obj=order,
        before_data=before, after_data={"status": order.status, "reason": reason},
    )
    return order
