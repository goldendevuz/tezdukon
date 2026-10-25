from django.urls import path
from apps.telegram_bot.views import LinkCodeView, TelegramStatusView, UnlinkTelegramView

urlpatterns = [
    path("link-code/", LinkCodeView.as_view(), name="telegram-link-code"),
    path("status/", TelegramStatusView.as_view(), name="telegram-status"),
    path("unlink/", UnlinkTelegramView.as_view(), name="telegram-unlink"),
]
