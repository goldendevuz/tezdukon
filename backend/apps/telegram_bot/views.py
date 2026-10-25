"""Telegram bot views — link code va status."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.telegram_bot.models import TelegramLinkCode, TelegramProfile
from apps.audit.services import log_action


class LinkCodeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        """Yangi link kodi yaratadi."""
        code = TelegramLinkCode.generate(user=request.user, expires_minutes=30)
        from django.conf import settings

        return Response(
            {
                "code": code.code,
                "expires_at": code.expires_at.isoformat(),
                "bot_username": settings.TELEGRAM_BOT_USERNAME,
                "instruction": f"Botga /link {code.code} yuboring",
            }
        )


class TelegramStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = getattr(request.user, "telegram_profile", None)
        return Response(
            {
                "linked": profile is not None,
                "telegram_id": profile.telegram_id if profile else None,
                "username": profile.username if profile else None,
                "linked_at": profile.linked_at.isoformat() if profile else None,
            }
        )


class UnlinkTelegramView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            profile = request.user.telegram_profile
            log_action(user=request.user, action="telegram_unlinked", obj=profile)
            profile.delete()
            return Response({"detail": "Telegram uzildi."})
        except TelegramProfile.DoesNotExist:
            return Response({"detail": "Telegram bog'liq emas."}, status=400)
