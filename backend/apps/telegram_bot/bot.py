"""
Telegram Bot — aiogram 3.x asosida.

Bot quyidagi commandlarni qo'llab-quvvatlaydi:
- /start, /help, /link CODE, /profile
- Owner: /owner_dashboard, /today_report, /debtors, /cashbox
- Teacher: /teacher_dashboard, /my_groups, /today_lessons, /attendance, /my_kpi
- Parent: /my_children, /payment_status, /debt, /attendance, /support
"""

import asyncio
import logging
import os

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from aiogram import Bot, Dispatcher, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    BotCommand,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Message,
)
from django.conf import settings

logger = logging.getLogger(__name__)

bot = Bot(token=settings.TELEGRAM_BOT_TOKEN)
dp = Dispatcher()
router = Router()
dp.include_router(router)


# ─── Helpers ─────────────────────────────────────────────────

def _get_user_by_telegram_id(telegram_id: int):
    """Telegram ID bo'yicha foydalanuvchini oladi."""
    from apps.telegram_bot.models import TelegramProfile

    try:
        profile = TelegramProfile.objects.select_related("user").get(telegram_id=telegram_id)
        # Last seen yangilash
        from django.utils import timezone
        profile.last_seen_at = timezone.now()
        profile.save(update_fields=["last_seen_at"])
        return profile.user
    except TelegramProfile.DoesNotExist:
        return None


def _log_command(telegram_id: int, command: str, success: bool = True, error: str = ""):
    from apps.telegram_bot.models import BotCommandLog
    BotCommandLog.objects.create(
        telegram_id=telegram_id,
        command=command,
        success=success,
        error_message=error,
    )


def _role_menu(role: str) -> InlineKeyboardMarkup:
    """Role bo'yicha asosiy menu."""
    from apps.users.models import UserRole

    buttons = []
    if role in (UserRole.OWNER, UserRole.SUPER_ADMIN):
        buttons = [
            [InlineKeyboardButton(text="📊 Dashboard", callback_data="owner_dashboard")],
            [InlineKeyboardButton(text="💰 Kassa", callback_data="cashbox")],
            [InlineKeyboardButton(text="📋 Kunlik hisobot", callback_data="today_report")],
            [InlineKeyboardButton(text="⚠️ Qarzdorlar", callback_data="debtors")],
            [InlineKeyboardButton(text="🏢 Filiallar", callback_data="branches")],
        ]
    elif role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
        buttons = [
            [InlineKeyboardButton(text="📚 Bugungi darslar", callback_data="today_lessons")],
            [InlineKeyboardButton(text="✅ Davomat kiritish", callback_data="attendance")],
            [InlineKeyboardButton(text="👥 Guruhlarim", callback_data="my_groups")],
            [InlineKeyboardButton(text="📈 KPI", callback_data="my_kpi")],
            [InlineKeyboardButton(text="💵 Maoshim", callback_data="my_salary")],
        ]
    elif role == UserRole.PARENT:
        buttons = [
            [InlineKeyboardButton(text="👶 Farzandlarim", callback_data="my_children")],
            [InlineKeyboardButton(text="💳 To'lov holati", callback_data="payment_status")],
            [InlineKeyboardButton(text="📅 Davomat", callback_data="attendance")],
            [InlineKeyboardButton(text="📞 Qo'llab-quvvatlash", callback_data="support")],
        ]
    else:
        buttons = [
            [InlineKeyboardButton(text="📊 Profil", callback_data="profile")],
            [InlineKeyboardButton(text="🔔 Bildirishnomalar", callback_data="notifications")],
        ]

    return InlineKeyboardMarkup(inline_keyboard=buttons)


# ─── Commands ─────────────────────────────────────────────────

@router.message(CommandStart())
async def cmd_start(message: Message):
    _log_command(message.from_user.id, "/start")
    user = await asyncio.get_event_loop().run_in_executor(
        None, _get_user_by_telegram_id, message.from_user.id
    )

    if user:
        markup = _role_menu(user.role)
        await message.answer(
            f"Salom, <b>{user.full_name}</b>! 👋\n\n"
            f"Siz <b>{user.get_role_display()}</b> sifatida tizimga ulangansiz.\n"
            f"Kerakli bo'limni tanlang:",
            parse_mode="HTML",
            reply_markup=markup,
        )
    else:
        await message.answer(
            "Salom! Tizimga ulaning.\n\n"
            "Buning uchun web-saytda hisobingizga kiring va "
            "\"Telegram ulash\" tugmasini bosing.\n"
            "So'ngra /link <KOD> buyrug'ini yuboring.",
            parse_mode="HTML",
        )


@router.message(Command("link"))
async def cmd_link(message: Message):
    """Telegram ni hisobga ulash."""
    _log_command(message.from_user.id, "/link")

    args = message.text.split()
    if len(args) < 2:
        await message.answer(
            "Iltimos kod kiriting: /link KOD\n"
            "Kodni web-saytdan olishingiz mumkin."
        )
        return

    code = args[1].strip().upper()

    def link_account():
        from apps.telegram_bot.models import TelegramLinkCode, TelegramProfile
        from django.utils import timezone

        try:
            link_code = TelegramLinkCode.objects.select_related("user").get(
                code=code, is_used=False
            )
        except TelegramLinkCode.DoesNotExist:
            return None, "Kod topilmadi yoki allaqachon ishlatilgan."

        if not link_code.is_valid:
            return None, "Kod muddati o'tgan. Yangi kod oling."

        # Profile yaratish yoki yangilash
        TelegramProfile.objects.update_or_create(
            telegram_id=message.from_user.id,
            defaults={
                "user": link_code.user,
                "username": message.from_user.username or "",
                "first_name": message.from_user.first_name or "",
            },
        )

        # Kodni ishlatilgan qilish
        link_code.is_used = True
        link_code.used_at = timezone.now()
        link_code.save()

        from apps.audit.services import log_action
        log_action(
            user=link_code.user,
            action="telegram_linked",
            extra={"telegram_id": message.from_user.id},
        )

        return link_code.user, None

    user, error = await asyncio.get_event_loop().run_in_executor(None, link_account)

    if error:
        await message.answer(f"❌ Xato: {error}")
        _log_command(message.from_user.id, "/link", success=False, error=error)
    else:
        markup = _role_menu(user.role)
        await message.answer(
            f"✅ Muvaffaqiyatli ulandi!\n\n"
            f"Xush kelibsiz, <b>{user.full_name}</b>!",
            parse_mode="HTML",
            reply_markup=markup,
        )


@router.message(Command("help"))
async def cmd_help(message: Message):
    user = await asyncio.get_event_loop().run_in_executor(
        None, _get_user_by_telegram_id, message.from_user.id
    )

    help_text = "📚 <b>Mavjud buyruqlar:</b>\n\n"
    help_text += "/start — Asosiy menyu\n"
    help_text += "/link KOD — Telegram ulash\n"
    help_text += "/profile — Profilim\n"

    if user:
        from apps.users.models import UserRole
        role = user.role

        if role in (UserRole.OWNER, UserRole.SUPER_ADMIN):
            help_text += "\n<b>Owner/Admin:</b>\n"
            help_text += "/owner_dashboard — Dashboard\n"
            help_text += "/today_report — Kunlik hisobot\n"
            help_text += "/debtors — Qarzdorlar\n"
            help_text += "/cashbox — Kassa holati\n"
            help_text += "/branches — Filiallar\n"

        elif role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            help_text += "\n<b>O'qituvchi:</b>\n"
            help_text += "/today_lessons — Bugungi darslar\n"
            help_text += "/attendance — Davomat kiritish\n"
            help_text += "/my_groups — Guruhlarim\n"
            help_text += "/my_kpi — KPI\n"
            help_text += "/my_salary — Maoshim\n"

        elif role == UserRole.PARENT:
            help_text += "\n<b>Ota-ona:</b>\n"
            help_text += "/my_children — Farzandlarim\n"
            help_text += "/payment_status — To'lov holati\n"
            help_text += "/attendance — Davomat\n"

    await message.answer(help_text, parse_mode="HTML")


@router.message(Command("profile"))
async def cmd_profile(message: Message):
    user = await asyncio.get_event_loop().run_in_executor(
        None, _get_user_by_telegram_id, message.from_user.id
    )

    if not user:
        await message.answer("Avval /link buyrug'i bilan tizimga ulaning.")
        return

    text = (
        f"👤 <b>Profil</b>\n\n"
        f"Ism: {user.full_name}\n"
        f"Tel: {user.phone}\n"
        f"Rol: {user.get_role_display()}\n"
    )
    if user.branch:
        text += f"Filial: {user.branch.name}\n"

    await message.answer(text, parse_mode="HTML")


@router.message(Command("today_report"))
async def cmd_today_report(message: Message):
    user = await asyncio.get_event_loop().run_in_executor(
        None, _get_user_by_telegram_id, message.from_user.id
    )

    if not user:
        await message.answer("Avval /link buyrug'i bilan tizimga ulaning.")
        return

    from apps.users.models import UserRole
    if user.role not in (UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN):
        await message.answer("Sizda bu buyruq uchun ruxsat yo'q.")
        return

    def get_report():
        from apps.reports.services import get_daily_report
        from apps.branches.models import Branch, BranchStatus
        from datetime import date

        today = date.today()
        if user.branch_id:
            return [get_daily_report(user.branch_id, today)]
        else:
            branches = Branch.objects.filter(status=BranchStatus.ACTIVE)
            return [get_daily_report(b.id, today) for b in branches[:5]]

    reports = await asyncio.get_event_loop().run_in_executor(None, get_report)

    from datetime import date
    today = date.today()
    text = f"📊 <b>Kunlik hisobot — {today.strftime('%d.%m.%Y')}</b>\n\n"

    for r in reports:
        text += (
            f"💰 Tushum: {r['income']:,.0f} so'm\n"
            f"📤 Xarajat: {r['expense']:,.0f} so'm\n"
            f"📈 Foyda: {r['profit']:,.0f} so'm\n"
            f"👥 Yangi: {r['new_students']} | Ketgan: {r['left_students']}\n"
        )

        if r.get("attendance"):
            att = r["attendance"]
            text += f"✅ Davomat: {att.get('present', 0)}/{att.get('total', 0)}\n"

    await message.answer(text, parse_mode="HTML")


@router.message(Command("my_children"))
async def cmd_my_children(message: Message):
    user = await asyncio.get_event_loop().run_in_executor(
        None, _get_user_by_telegram_id, message.from_user.id
    )

    if not user or user.role != "PARENT":
        await message.answer("Bu buyruq faqat ota-onalar uchun.")
        return

    def get_children_data():
        from apps.parents.models import Parent
        from apps.payments.services import calculate_student_debt

        try:
            parent = user.parent_profile
        except Exception:
            return []

        result = []
        for child in parent.children.filter(status__in=["ACTIVE", "TRIAL"]).select_related("group", "branch"):
            debt_info = calculate_student_debt(child)
            result.append({
                "name": child.full_name,
                "group": child.group.name if child.group else "—",
                "debt": float(debt_info["debt"]),
            })
        return result

    children = await asyncio.get_event_loop().run_in_executor(None, get_children_data)

    if not children:
        await message.answer("Farzandlar topilmadi.")
        return

    text = "👶 <b>Farzandlarim:</b>\n\n"
    for child in children:
        debt_emoji = "🔴" if child["debt"] > 0 else "🟢"
        text += f"{debt_emoji} <b>{child['name']}</b>\n"
        text += f"   Guruh: {child['group']}\n"
        if child["debt"] > 0:
            text += f"   Qarz: {child['debt']:,.0f} so'm\n"
        text += "\n"

    await message.answer(text, parse_mode="HTML")


async def set_bot_commands():
    """Bot commandlarini ro'yxatdan o'tkazish."""
    commands = [
        BotCommand(command="start", description="Asosiy menyu"),
        BotCommand(command="help", description="Yordam"),
        BotCommand(command="link", description="Tizimga ulash: /link KOD"),
        BotCommand(command="profile", description="Profilim"),
        BotCommand(command="today_report", description="Kunlik hisobot"),
        BotCommand(command="my_children", description="Farzandlarim"),
        BotCommand(command="payment_status", description="To'lov holati"),
        BotCommand(command="today_lessons", description="Bugungi darslar"),
        BotCommand(command="my_groups", description="Guruhlarim"),
        BotCommand(command="my_kpi", description="KPI ko'rsatkichlarim"),
        BotCommand(command="debtors", description="Qarzdorlar ro'yxati"),
        BotCommand(command="cashbox", description="Kassa holati"),
    ]
    await bot.set_my_commands(commands)


async def main():
    await set_bot_commands()
    logger.info("Bogcha CRM Bot ishga tushdi...")
    await dp.start_polling(bot, skip_updates=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())
