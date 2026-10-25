"""
§18.1 Menyu servislari — e'lon qilish va allergiya tekshiruvi.

Allergiya mosligi: taom allergenlari ∩ bolaning sog'liq profilidagi allergiyalar.
Moslik ikki tomonlama qisman qidiruv bilan aniqlanadi ("yong'oq" ↔ "yer yong'og'i"
kabi holatlar uchun).
"""

import logging

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.meals.models import DailyMenu, MenuStatus

logger = logging.getLogger(__name__)


def _matches(allergen: str, allergy: str) -> bool:
    return allergen in allergy or allergy in allergen


def get_menu_allergy_warnings(menu: DailyMenu) -> list[dict]:
    """
    Menyudagi taomlar bilan to'qnashadigan bolalarni qaytaradi.

    -> [{student_id, student_name, group, dish, meal_type, allergens: [...]}]
    """
    from apps.health.models import HealthProfile
    from apps.students.models import ATTENDING_STATUSES

    items = list(menu.items.select_related("dish"))
    if not items:
        return []

    profiles = (
        HealthProfile.objects.filter(
            student__branch=menu.branch,
            student__status__in=ATTENDING_STATUSES,
        )
        .exclude(allergies="")
        .select_related("student", "student__group")
    )

    warnings = []
    for profile in profiles:
        allergies = profile.allergy_list
        if not allergies:
            continue
        for item in items:
            hits = [
                allergen
                for allergen in item.dish.allergen_list
                if any(_matches(allergen, a) for a in allergies)
            ]
            if hits:
                warnings.append({
                    "student_id": profile.student_id,
                    "student_name": profile.student.full_name,
                    "group": profile.student.group.name if profile.student.group else None,
                    "dish": item.dish.name,
                    "meal_type": item.get_meal_type_display(),
                    "allergens": hits,
                })
    return warnings


def _notify(user, title, message, notification_type, obj=None):
    try:
        from apps.notifications.services import create_notification

        create_notification(
            user=user, title=title, message=message,
            notification_type=notification_type, related_object=obj,
        )
    except Exception:  # noqa: BLE001
        logger.warning("Menyu bildirishnomasi yuborilmadi", exc_info=True)


@transaction.atomic
def publish_menu(menu: DailyMenu, user) -> DailyMenu:
    """
    Menyuni e'lon qiladi: ota-onalar ko'radi, allergiyasi bor bolaning
    ota-onasi alohida ogohlantirish oladi.
    """
    if menu.status == MenuStatus.PUBLISHED:
        raise ValidationError("Menyu allaqachon e'lon qilingan.")
    if not menu.items.exists():
        raise ValidationError("Bo'sh menyuni e'lon qilib bo'lmaydi.")

    before = {"status": menu.status}
    menu.status = MenuStatus.PUBLISHED
    menu.published_at = timezone.now()
    menu.save(update_fields=["status", "published_at", "updated_at"])

    log_action(
        user=user, action="MENU_PUBLISHED", obj=menu,
        before_data=before, after_data={"status": menu.status},
    )

    warnings = get_menu_allergy_warnings(menu)
    transaction.on_commit(lambda: _send_menu_notifications(menu, warnings))
    return menu


def _send_menu_notifications(menu: DailyMenu, warnings: list[dict]):
    """Ota-onalarga menyu va (kerak bo'lsa) allergiya ogohlantiruvi."""
    from apps.notifications.models import NotificationType
    from apps.students.models import ATTENDING_STATUSES, Student

    children = Student.objects.filter(
        branch=menu.branch, status__in=ATTENDING_STATUSES,
        parent__user__isnull=False,
    ).select_related("parent__user")

    by_student: dict[int, list[dict]] = {}
    for w in warnings:
        by_student.setdefault(w["student_id"], []).append(w)

    # Menyu xabari ota-onaga bir marta — bir nechta farzandi bo'lsa ham
    notified_parents: set[int] = set()

    for child in children:
        if child.parent.user_id not in notified_parents:
            notified_parents.add(child.parent.user_id)
            _notify(
                child.parent.user,
                title="Bugungi menyu e'lon qilindi",
                message=f"{menu.menu_date:%d.%m.%Y} sanasi uchun menyu tayyor.",
                notification_type=NotificationType.MENU_PUBLISHED,
                obj=menu,
            )

        hits = by_student.get(child.id)
        if hits:
            dishes = ", ".join(f"{h['dish']} ({', '.join(h['allergens'])})" for h in hits)
            _notify(
                child.parent.user,
                title="Diqqat: allergiya ogohlantiruvi",
                message=(
                    f"{child.full_name} uchun bugungi menyuda mos kelmaydigan "
                    f"taom bor: {dishes}. Iltimos, tarbiyachi bilan bog'laning."
                ),
                notification_type=NotificationType.ALLERGY_ALERT,
                obj=menu,
            )
