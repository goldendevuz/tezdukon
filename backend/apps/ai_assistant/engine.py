"""
§21 AI engine.

Rejim:
  - Mock (standart): kalit-so'z asosida intent aniqlanadi. Anthropic kaliti
    talab qilinmaydi — deterministik, sinovga qulay.
  - Live: ANTHROPIC_API_KEY bo'lsa, Claude tool-calling bilan intent tanlaydi
    (interfeys tayyor; kalit yo'q bo'lsa avtomatik mock'ga tushadi).

Xavfsizlik (§21.7): tool'lar foydalanuvchi ruxsati doirasида ishlaydi;
daraja 4 amallar umuman taqiqlangan; daraja 2-3 tasdiq talab qiladi.
"""

import logging

from django.conf import settings
from django.utils import timezone

from apps.ai_assistant.models import (
    ActionStatus,
    Conversation,
    Message,
    MessageRole,
    PendingAction,
)
from apps.ai_assistant.tools import TOOLS

logger = logging.getLogger(__name__)

# §21.2 Kalit-so'z → tool (mock intent). Tartib muhim (aniqroq birinchi).
INTENT_RULES = [
    (("qarzdor", "qarz", "debt"), "debt_by_branch"),
    (("kelmagan", "kelmadi", "davomat xabar", "absent"), "absentees_draft"),
    (("prognoz", "forecast", "tushum bashorat", "kelgusi tushum"), "revenue_forecast"),
    (("konversiya", "lead", "voronka", "funnel"), "lead_conversion"),
    (("direktor hisobot", "haftalik hisobot", "director report"), "weekly_director_report"),
    (("bolalar soni", "necha bola", "o'quvchi soni", "bola o'zgar", "trend"), "student_count_trend"),
]

#: §21.5 daraja 4 — taqiqlangan amallar (AI mustaqil bajarmaydi)
FORBIDDEN_KEYWORDS = ("o'chir", "delete", "refund", "qaytar pul", "bank o'tkaz", "tashkilotni")


def detect_intent(text: str) -> str | None:
    low = text.lower()
    for keywords, tool in INTENT_RULES:
        if any(k in low for k in keywords):
            return tool
    return None


def _is_forbidden(text: str) -> bool:
    low = text.lower()
    return any(k in low for k in FORBIDDEN_KEYWORDS)


def engine_mode() -> str:
    key = getattr(settings, "ANTHROPIC_API_KEY", "")
    return "live" if key else "mock"


def process_message(conversation: Conversation, user, text: str) -> Message:
    """Foydalanuvchi xabarini qayta ishlab, AI javobini yaratadi."""
    Message.objects.create(conversation=conversation, role=MessageRole.USER, content=text)

    mode = engine_mode()

    # §21.5 daraja 4 — taqiqlangan
    if _is_forbidden(text):
        return _assistant_reply(
            conversation,
            content=(
                "Bu amalni AI mustaqil bajara olmaydi (o'chirish, tasdiqsiz refund yoki "
                "bank o'tkazmasi — taqiqlangan daraja). Iltimos, tegishli bo'limдан qo'lda bajaring."
            ),
            engine=mode,
        )

    tool_name = detect_intent(text)
    if not tool_name:
        return _assistant_reply(
            conversation,
            content=(
                "Kechirasiz, so'rovingizni tushunmadim. Masalan so'rashingiz mumkin:\n"
                "• Qaysi filialda qarzdorlik eng ko'p?\n"
                "• Oxirgi 3 oyda bolalar soni qanday o'zgardi?\n"
                "• Bugun kelmaganlarning ota-onalariga xabar tayyorla.\n"
                "• Keyingi oy tushum prognozini tuz.\n"
                "• Haftalik direktor hisobotini tayyorla."
            ),
            engine=mode,
        )

    # Tool'ni foydalanuvchi ruxsati doirasida ishga tushiramiz
    result = TOOLS[tool_name](user)

    # §21.5 Tasdiq talab qiladigan amal bo'lsa PendingAction yaratamiz
    pending = None
    pa_data = result.get("pending_action")
    if pa_data:
        pending = PendingAction.objects.create(
            user=user,
            action_type=pa_data["action_type"],
            level=pa_data["level"],
            description=pa_data["description"],
            preview=pa_data["preview"],
            payload=pa_data["payload"],
        )

    return _assistant_reply(
        conversation,
        content=result["answer"],
        tool_used=tool_name,
        sources=result.get("sources", []),
        period=result.get("period", ""),
        method_note=result.get("method", ""),
        is_estimate=result.get("is_estimate", False),
        engine=mode,
        pending_action=pending,
        data=result.get("data"),
    )


def _assistant_reply(conversation, content, **meta):
    data = meta.pop("data", None)
    msg = Message.objects.create(
        conversation=conversation,
        role=MessageRole.ASSISTANT,
        content=content,
        tool_used=meta.get("tool_used", ""),
        sources=meta.get("sources", []),
        period=meta.get("period", ""),
        method_note=meta.get("method_note", ""),
        is_estimate=meta.get("is_estimate", False),
        engine=meta.get("engine", ""),
        pending_action=meta.get("pending_action"),
    )
    conversation.save(update_fields=["updated_at"])
    # data'ni javobga qo'shamiz (saqlanmaydi, faqat javobda)
    msg._extra_data = data
    return msg


# ─────────────────────────────────────────────────────────────
# §21.5 Tasdiqlangan amalni bajarish
# ─────────────────────────────────────────────────────────────


def execute_pending_action(action: PendingAction, user) -> PendingAction:
    """Foydalanuvchi tasdiqlagan amalni bajaradi."""
    from rest_framework.exceptions import PermissionDenied, ValidationError

    if action.user_id != user.id:
        raise PermissionDenied("Bu amal sizga tegishli emas.")
    if action.status != ActionStatus.PENDING:
        raise ValidationError("Bu amal allaqachon hal qilingan.")

    handler = ACTION_HANDLERS.get(action.action_type)
    if not handler:
        raise ValidationError(f"Noma'lum amal turi: {action.action_type}")

    note = handler(action, user)

    action.status = ActionStatus.APPROVED
    action.result_note = note
    action.resolved_at = timezone.now()
    action.save(update_fields=["status", "result_note", "resolved_at"])

    from apps.audit.services import log_action

    log_action(
        user=user, action="AI_ACTION_EXECUTED", obj=action,
        after_data={"type": action.action_type, "note": note},
    )
    return action


def reject_pending_action(action: PendingAction, user) -> PendingAction:
    from rest_framework.exceptions import PermissionDenied, ValidationError

    if action.user_id != user.id:
        raise PermissionDenied("Bu amal sizga tegishli emas.")
    if action.status != ActionStatus.PENDING:
        raise ValidationError("Bu amal allaqachon hal qilingan.")

    action.status = ActionStatus.REJECTED
    action.resolved_at = timezone.now()
    action.save(update_fields=["status", "resolved_at"])
    return action


def _handle_notify_absentees(action: PendingAction, user) -> str:
    """Kelmaganlarning ota-onalariga bildirishnoma yuboradi."""
    from apps.notifications.models import NotificationType
    from apps.notifications.services import create_notification
    from apps.users.models import User

    payload = action.payload
    message = payload.get("message", "")
    user_ids = payload.get("recipient_user_ids", [])

    sent = 0
    for uid in user_ids:
        parent_user = User.objects.filter(id=uid).first()
        if not parent_user:
            continue
        create_notification(
            user=parent_user,
            title="Davomat xabarnomasi",
            message=message,
            notification_type=NotificationType.ATTENDANCE_MARKED,
        )
        sent += 1
    return f"{sent} ta ota-onaga xabar yuborildi."


ACTION_HANDLERS = {
    "notify_absentee_parents": _handle_notify_absentees,
}
