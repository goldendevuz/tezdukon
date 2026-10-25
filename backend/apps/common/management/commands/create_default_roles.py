"""Birinchi ishga tushirishda default Owner user yaratadi."""

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Default sozlamalar va superuser yaratadi (agar mavjud bo'lmasa)"

    def handle(self, *args, **options):
        import os
        from apps.users.models import User, UserRole

        phone = os.environ.get("OWNER_PHONE", "+998901234567")
        password = os.environ.get("OWNER_PASSWORD", "admin123456")

        if not User.objects.filter(phone=phone).exists():
            user = User.objects.create_superuser(
                phone=phone,
                password=password,
                first_name="Owner",
                last_name="Admin",
                role=UserRole.OWNER,
            )
            self.stdout.write(
                self.style.SUCCESS(
                    f"Owner user yaratildi: {phone} / {password}"
                )
            )
        else:
            self.stdout.write("Owner user allaqachon mavjud.")
