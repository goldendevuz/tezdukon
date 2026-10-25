"""Hisobot (Report) Celery tasklari."""

import logging
from datetime import date

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(queue="reports", name="reports.send_daily_branch_report")
def send_daily_branch_report_task(*args, **kwargs):
    """Kunlik filial hisobotini branch admin va owner ga yuboradi."""
    from apps.branches.models import Branch, BranchStatus
    from apps.users.models import User, UserRole
    from apps.notifications.services import send_telegram_message
    from apps.payments.services import get_branch_cashbox

    today = date.today()
    branches = Branch.objects.filter(status=BranchStatus.ACTIVE)

    for branch in branches:
        cashbox = get_branch_cashbox(branch.id, today.year, today.month)

        # Branch admin va owner larga yuborish
        targets = User.objects.filter(
            role__in=[UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN],
            is_active=True,
        ).select_related("telegram_profile")

        if targets.filter(role=UserRole.BRANCH_ADMIN).exists():
            targets = targets.filter(
                role__in=[UserRole.OWNER, UserRole.SUPER_ADMIN]
            ) | targets.filter(role=UserRole.BRANCH_ADMIN, branch=branch)

        text = (
            f"📊 <b>Kunlik hisobot — {today.strftime('%d.%m.%Y')}</b>\n"
            f"🏢 {branch.name}\n\n"
            f"💰 Tushum: {cashbox['total_income']:,.0f} so'm\n"
            f"📤 Xarajat: {cashbox['total_expense']:,.0f} so'm\n"
            f"📈 Sof foyda: {cashbox['net_profit']:,.0f} so'm\n\n"
            f"💵 Naqd: {cashbox['income_by_method'].get('CASH', 0):,.0f} so'm\n"
            f"💳 Karta: {cashbox['income_by_method'].get('CARD', 0):,.0f} so'm\n"
        )

        for user in targets:
            telegram = getattr(user, "telegram_profile", None)
            if telegram:
                send_telegram_message(telegram.telegram_id, text)


@shared_task(queue="reports", name="reports.send_weekly_branch_report")
def send_weekly_branch_report_task(*args, **kwargs):
    """Haftalik filial hisoboti."""
    logger.info("Haftalik hisobot yuborilmoqda...")


@shared_task(queue="reports", name="reports.send_monthly_report")
def send_monthly_report_task(*args, **kwargs):
    """Oylik to'liq hisobot — background da generate qilinadi."""
    from apps.reports.services import generate_monthly_report_for_all_branches
    generate_monthly_report_for_all_branches()


@shared_task(queue="reports", name="reports.send_owner_analytics_summary")
def send_owner_analytics_summary_task(*args, **kwargs):
    """Biznes egasiga oylik analitik xulosa — Telegram orqali (rejalashtirilgan hisobot)."""
    from apps.reports.services import get_owner_analytics
    from apps.users.models import User, UserRole
    from apps.notifications.services import send_telegram_message

    d = get_owner_analytics(months=6)
    k, m, c, cap = d["kpis"], d["metrics"], d["collection"], d["capacity"]

    def money(v):
        return f"{round(v):,}".replace(",", " ")

    inc_delta = k["income"]["delta"]
    delta_str = f" ({'+' if (inc_delta or 0) > 0 else ''}{inc_delta}%)" if inc_delta is not None else ""
    lines = [
        "📊 <b>Oylik analitik xulosa</b>\n",
        f"💰 Tushum: {money(k['income']['value'])} so'm{delta_str}",
        f"📈 Sof foyda: {money(k['profit']['value'])} so'm",
        f"👶 Faol bolalar: {k['active_students']['value']}",
        f"🎯 Davomat: {k['attendance']['value']}%",
        f"💳 Yig'ilish darajasi: {c['rate']}% ({money(c['collected'])}/{money(c['expected'])})",
        f"⚠️ Qarzdorlik: {money(k['debt']['value'])} so'm ({k['debt']['debtor_count']} ta)",
        f"🪑 Bo'sh joy: {cap['free']}/{cap['total']} · navbatda {cap['waitlist']}",
        f"🔄 Churn: {m['churn']}% · Konversiya: {m['conversion']}%",
    ]
    if d["insights"]:
        lines.append("\n<b>Diqqat talab qiladi:</b>")
        for ins in d["insights"][:4]:
            lines.append("• " + ins["text"])
    text = "\n".join(lines)

    owners = User.objects.filter(
        role__in=[UserRole.OWNER, UserRole.SUPER_ADMIN], is_active=True
    ).select_related("telegram_profile")
    sent = 0
    for u in owners:
        tg = getattr(u, "telegram_profile", None)
        if tg:
            send_telegram_message(tg.telegram_id, text)
            sent += 1
    logger.info("Owner analitik xulosa %s ta egaga yuborildi", sent)
    return {"sent": sent}
