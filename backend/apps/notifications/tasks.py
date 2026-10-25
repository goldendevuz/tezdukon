"""Celery tasks — barcha notification va report tasklari."""

import logging
from datetime import date

from celery import shared_task
from django.db import transaction

logger = logging.getLogger(__name__)


@shared_task(
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    queue="notifications",
    name="notifications.process_notification",
)
def process_notification_task(self, notification_id: int):
    """Notification ni yuboradi — channel ga qarab."""
    from apps.notifications.models import Notification, NotificationChannel
    from apps.notifications.services import (
        mark_notification_failed,
        mark_notification_sent,
        send_telegram_message,
    )

    try:
        notification = Notification.objects.select_related("user").get(id=notification_id)
    except Notification.DoesNotExist:
        return

    try:
        if notification.channel == NotificationChannel.TELEGRAM:
            telegram_profile = getattr(notification.user, "telegram_profile", None)
            if telegram_profile:
                success = send_telegram_message(
                    telegram_profile.telegram_id,
                    notification.message,
                )
                if success:
                    mark_notification_sent(notification)
                else:
                    raise Exception("Telegram yuborishda xato")
            else:
                mark_notification_failed(notification, "Telegram profili yo'q")

        elif notification.channel == NotificationChannel.SMS:
            _deliver_sms(notification, mark_notification_sent, mark_notification_failed)

        elif notification.channel == NotificationChannel.EMAIL:
            _deliver_email(notification, mark_notification_sent, mark_notification_failed)

        else:
            # SYSTEM notification — faqat DB ga yoziladi
            mark_notification_sent(notification)

    except Exception as exc:
        mark_notification_failed(notification, str(exc))
        raise self.retry(exc=exc)


def _deliver_sms(notification, mark_sent, mark_failed):
    """§25 SMS — provayder (sandbox) orqali + yetkazish jurnali."""
    from apps.integrations.models import DeliveryStatus
    from apps.integrations.services import send_sms

    phone = getattr(notification.user, "phone", "")
    if not phone:
        mark_failed(notification, "Telefon raqami yo'q")
        return
    org_id = getattr(notification.user, "organization_id", None)
    log = send_sms(phone, notification.message, notification=notification, organization_id=org_id)
    if log.status == DeliveryStatus.FAILED:
        mark_failed(notification, log.error or "SMS yuborilmadi")
    else:
        mark_sent(notification)


def _deliver_email(notification, mark_sent, mark_failed):
    """§25 Email — provayder (sandbox) orqali + yetkazish jurnali."""
    from apps.integrations.models import DeliveryStatus
    from apps.integrations.services import send_email

    email = getattr(notification.user, "email", "")
    if not email:
        mark_failed(notification, "Email manzili yo'q")
        return
    org_id = getattr(notification.user, "organization_id", None)
    log = send_email(
        email, notification.title or "Bildirishnoma", notification.message,
        notification=notification, organization_id=org_id,
    )
    if log.status == DeliveryStatus.FAILED:
        mark_failed(notification, log.error or "Email yuborilmadi")
    else:
        mark_sent(notification)


@shared_task(
    bind=True,
    max_retries=3,
    default_retry_delay=120,
    queue="notifications",
    name="notifications.send_payment_receipt",
)
def send_payment_receipt_task(self, payment_id: int):
    """To'lov chekini yuboradi."""
    from apps.payments.models import Payment, PaymentStatus
    from apps.notifications.services import send_payment_receipt

    try:
        payment = Payment.objects.select_related(
            "student__parent", "student", "branch"
        ).get(id=payment_id)
    except Payment.DoesNotExist:
        return

    if payment.status != PaymentStatus.CONFIRMED:
        return

    try:
        send_payment_receipt(payment)
    except Exception as exc:
        logger.error(f"Receipt yuborishda xato (payment {payment_id}): {exc}")
        raise self.retry(exc=exc)


@shared_task(
    bind=True,
    max_retries=2,
    queue="notifications",
    name="notifications.send_debt_reminder",
)
def send_debt_reminder_task(self, *args, **kwargs):
    """Kunlik qarz eslatmasi — barcha qarzdor o'quvchilar uchun."""
    from apps.students.models import Student, StudentStatus
    from apps.payments.services import calculate_student_debt
    from apps.notifications.services import send_debt_reminder

    students = Student.objects.filter(
        status=StudentStatus.ACTIVE,
        parent__isnull=False,
        parent__notify_debt=True,
        parent__telegram_enabled=True,
        parent__telegram_chat_id__isnull=False,
    ).select_related("parent", "group", "branch")

    sent = 0
    for student in students:
        try:
            debt_info = calculate_student_debt(student)
            if debt_info["debt"] > 0:
                send_debt_reminder(student, debt_info["debt"])
                sent += 1
        except Exception as exc:
            logger.warning(f"Student {student.id} uchun debt reminder xato: {exc}")

    logger.info(f"Debt reminders yuborildi: {sent} ta")


@shared_task(
    queue="notifications",
    name="notifications.send_teacher_daily_lessons",
)
def send_teacher_daily_lessons_task(*args, **kwargs):
    """Har kuni 08:00 da teacherlarga bugungi darslar eslatmasi."""
    from apps.users.models import User, UserRole
    from apps.groups.models import Group, GroupStatus

    today = date.today()
    today_weekday = today.isoweekday()

    teachers = User.objects.filter(
        role__in=[UserRole.TEACHER, UserRole.ASSISTANT_TEACHER],
        is_active=True,
    ).select_related("telegram_profile")

    from apps.notifications.services import send_telegram_message

    for teacher in teachers:
        telegram = getattr(teacher, "telegram_profile", None)
        if not telegram:
            continue

        groups = Group.objects.filter(
            teacher=teacher,
            status=GroupStatus.ACTIVE,
            schedules__weekday=today_weekday,
        ).select_related("branch").prefetch_related("schedules")

        if not groups.exists():
            continue

        lines = [f"📚 <b>Bugungi darslar — {today.strftime('%d.%m.%Y')}</b>\n"]
        for group in groups:
            for sched in group.schedules.filter(weekday=today_weekday):
                lines.append(
                    f"• {group.name} — {sched.start_time.strftime('%H:%M')}"
                    f" ({group.branch.name}, {sched.room or 'Xona belgilanmagan'})"
                )

        if len(lines) > 1:
            send_telegram_message(telegram.telegram_id, "\n".join(lines))


@shared_task(
    queue="notifications",
    name="notifications.notify_missing_attendance",
)
def notify_missing_attendance_task(*args, **kwargs):
    """Har 30 daqiqada davomat kiritilmagan teacherlarga reminder."""
    from apps.attendance.services import get_groups_missing_attendance
    from apps.notifications.services import send_telegram_message

    missing_groups = get_groups_missing_attendance()

    for group in missing_groups:
        teacher = group.teacher
        if not teacher:
            continue

        telegram = getattr(teacher, "telegram_profile", None)
        if not telegram:
            continue

        text = (
            f"⚠️ <b>Davomat kiritilmagan!</b>\n\n"
            f"Guruh: {group.name}\n"
            f"Sana: {date.today().strftime('%d.%m.%Y')}\n\n"
            f"Iltimos, /attendance buyrug'i orqali davomatni kiriting."
        )
        send_telegram_message(telegram.telegram_id, text)


@shared_task(
    bind=True,
    max_retries=3,
    queue="notifications",
    name="notifications.notify_parent_absence",
)
def notify_parent_absence_task(self, attendance_id: int):
    """Absent bo'lgan o'quvchining ota-onasini xabardor qiladi."""
    from apps.attendance.models import Attendance
    from apps.notifications.services import send_absence_notification

    try:
        attendance = Attendance.objects.select_related(
            "student__parent", "student", "group"
        ).get(id=attendance_id)
    except Attendance.DoesNotExist:
        return

    try:
        success = send_absence_notification(attendance)
        if success:
            attendance.parent_notified = True
            attendance.save(update_fields=["parent_notified"])
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(
    queue="notifications",
    name="notifications.send_payment_reminder",
)
def send_payment_reminder_task(*args, **kwargs):
    """Oylik to'lov eslatmasi."""
    from apps.students.models import Student, StudentStatus
    from apps.payments.services import calculate_student_debt
    from apps.notifications.services import send_telegram_message

    students = Student.objects.filter(
        status=StudentStatus.ACTIVE,
        parent__notify_payment=True,
        parent__telegram_enabled=True,
        parent__telegram_chat_id__isnull=False,
    ).select_related("parent", "group", "branch")

    today = date.today()

    for student in students:
        try:
            debt_info = calculate_student_debt(student)
            if debt_info["debt"] > 0 or debt_info["total_paid"] == 0:
                parent = student.parent
                text = (
                    f"💡 <b>To'lov eslatmasi</b>\n\n"
                    f"👤 {student.full_name}\n"
                    f"📅 {today.strftime('%B %Y')}\n"
                    f"💰 To'lov miqdori: {student.group.monthly_fee:,.0f} so'm\n"
                )
                if debt_info["debt"] > 0:
                    text += f"⚠️ Qarz: {debt_info['debt']:,.0f} so'm\n"
                send_telegram_message(parent.telegram_chat_id, text)
        except Exception as exc:
            logger.warning(f"Student {student.id} reminder xato: {exc}")


@shared_task(
    queue="notifications",
    name="notifications.send_admin_expected_payments",
)
def send_admin_expected_payments_task(*args, **kwargs):
    """Admin/accountantlarga kutilayotgan to'lovlar haqida xabar."""
    # Admin va accountant rolidagi userlarga xabar
    pass


@shared_task(
    queue="notifications",
    name="notifications.send_parent_attendance_summary",
)
def send_parent_attendance_summary_task(*args, **kwargs):
    """Ota-onalarga kechki davomat xulosasi."""
    from apps.attendance.models import Attendance, AttendanceStatus
    from apps.notifications.services import send_telegram_message
    from apps.parents.models import Parent

    today = date.today()

    parents = Parent.objects.filter(
        notify_attendance=True,
        telegram_enabled=True,
        telegram_chat_id__isnull=False,
        children__status__in=["ACTIVE"],
    ).prefetch_related("children__group").distinct()

    for parent in parents:
        lines = [f"📊 <b>Bugungi davomat xulosasi — {today.strftime('%d.%m.%Y')}</b>\n"]
        has_data = False

        for child in parent.children.filter(status="ACTIVE"):
            att = Attendance.objects.filter(
                student=child, lesson_date=today
            ).first()

            if att:
                has_data = True
                emoji = {
                    AttendanceStatus.PRESENT: "✅",
                    AttendanceStatus.ABSENT: "❌",
                    AttendanceStatus.LATE: "⏰",
                    AttendanceStatus.EXCUSED: "📝",
                    AttendanceStatus.UNEXCUSED: "❌",
                }.get(att.status, "❓")
                lines.append(f"{emoji} {child.full_name}: {att.get_status_display()}")

        if has_data:
            send_telegram_message(parent.telegram_chat_id, "\n".join(lines))


@shared_task(
    queue="notifications",
    name="notifications.send_monthly_payment_reminder",
)
def send_monthly_payment_reminder_task(*args, **kwargs):
    """Har oyning 1-sanasida to'lov eslatmasi."""
    send_payment_reminder_task.delay()


@shared_task(
    queue="notifications",
    name="notifications.send_monthly_debt_reminder",
)
def send_monthly_debt_reminder_task(*args, **kwargs):
    """Har oyning 5-sanasida qarzkor ota-onalarga xabar."""
    send_debt_reminder_task.delay()


@shared_task(
    bind=True,
    queue="notifications",
    name="notifications.send_salary_notification",
)
def send_salary_notification_task(self, salary_id: int, event: str):
    """Xodimga maosh haqida xabar."""
    from apps.payroll.models import Salary
    from apps.notifications.services import send_telegram_message

    try:
        salary = Salary.objects.select_related(
            "employee__user__telegram_profile"
        ).get(id=salary_id)
    except Salary.DoesNotExist:
        return

    telegram = getattr(salary.employee.user, "telegram_profile", None)
    if not telegram:
        return

    if event == "CALCULATED":
        text = (
            f"💼 <b>Oylik maosh hisoblandi</b>\n\n"
            f"📅 Davr: {salary.period_month}/{salary.period_year}\n"
            f"💰 Miqdor: {salary.final_amount:,.0f} so'm\n"
            f"⏳ Holati: Ko'rib chiqilmoqda"
        )
    elif event == "PAID":
        text = (
            f"✅ <b>Oylik maosh to'landi</b>\n\n"
            f"📅 Davr: {salary.period_month}/{salary.period_year}\n"
            f"💰 Miqdor: {salary.final_amount:,.0f} so'm\n"
        )
    else:
        return

    send_telegram_message(telegram.telegram_id, text)


@shared_task(
    queue="notifications",
    name="notifications.send_late_attendance_warning",
)
def send_late_attendance_warning_task(group_id: int, lesson_date: str, teacher_id: int):
    """Admin ga kechikkan davomat haqida xabar."""
    from apps.users.models import User, UserRole
    from apps.groups.models import Group
    from apps.notifications.services import send_telegram_message

    try:
        group = Group.objects.select_related("branch").get(id=group_id)
        teacher = User.objects.get(id=teacher_id)
    except Exception:
        return

    # Branch admin va super adminlarga xabar
    admins = User.objects.filter(
        role__in=[UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN],
        branch=group.branch,
        is_active=True,
    ).select_related("telegram_profile")

    for admin in admins:
        telegram = getattr(admin, "telegram_profile", None)
        if telegram:
            text = (
                f"⚠️ <b>Kechikkan davomat</b>\n\n"
                f"Guruh: {group.name}\n"
                f"O'qituvchi: {teacher.full_name}\n"
                f"Dars sanasi: {lesson_date}\n"
            )
            send_telegram_message(telegram.telegram_id, text)


@shared_task(
    queue="notifications",
    name="notifications.notify_attendance_risk",
)
def notify_attendance_risk_task(student_id: int):
    """
    O'quvchi ketma-ket 3+ marta kelmaganda admin va teacherga risk warning.
    Dashboard (in-app) notification + Telegram.
    """
    from apps.students.models import Student
    from apps.users.models import User, UserRole
    from apps.notifications.models import NotificationType, NotificationPriority
    from apps.notifications.services import create_notification, send_telegram_message

    try:
        student = Student.objects.select_related("group", "group__teacher", "branch").get(id=student_id)
    except Student.DoesNotExist:
        return

    group = student.group
    title = "Davomat ogohlantirishi"
    message = (
        f"{student.full_name} ketma-ket 3 marta darsga kelmadi. "
        f"Guruh: {group.name if group else '—'}."
    )

    # Qabul qiluvchilar: guruh teacheri + filial adminlari
    recipients = set()
    if group and group.teacher_id:
        recipients.add(group.teacher_id)
    admin_ids = User.objects.filter(
        role__in=[UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN, UserRole.ADMIN],
        branch=student.branch,
        is_active=True,
    ).values_list("id", flat=True)
    recipients.update(admin_ids)

    for user in User.objects.filter(id__in=recipients).select_related("telegram_profile"):
        # In-app (dashboard) warning
        create_notification(
            user=user,
            title=title,
            message=message,
            notification_type=NotificationType.SYSTEM_ALERT,
            priority=NotificationPriority.HIGH,
            related_object=student,
        )
        # Telegram (agar ulangan bo'lsa)
        telegram = getattr(user, "telegram_profile", None)
        if telegram:
            send_telegram_message(
                telegram.telegram_id,
                f"🚨 <b>{title}</b>\n\n{message}",
            )


@shared_task(
    queue="default",
    name="notifications.clean_old_notifications",
)
def clean_old_notifications_task(*args, **kwargs):
    """90 kundan eski o'qilgan notificationlarni o'chiradi."""
    from django.utils import timezone
    from apps.notifications.models import Notification, NotificationStatus

    threshold = timezone.now() - timezone.timedelta(days=90)
    deleted, _ = Notification.objects.filter(
        status=NotificationStatus.READ,
        created_at__lt=threshold,
    ).delete()
    logger.info(f"Eski notificationlar tozalandi: {deleted} ta")
