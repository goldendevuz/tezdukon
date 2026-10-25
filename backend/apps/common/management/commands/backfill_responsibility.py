"""Mavjud tayinlashlardan boshlang'ich mas'ullik tarixini yaratadi."""

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Guruh tarbiyachilari va bola ota-onalari uchun boshlang'ich mas'ullik davrlarini yaratadi."

    def handle(self, *args, **options):
        from apps.common.responsibility import backfill_from_current_state

        created = backfill_from_current_state()
        self.stdout.write(self.style.SUCCESS(f"{created} ta mas'ullik davri yaratildi."))
