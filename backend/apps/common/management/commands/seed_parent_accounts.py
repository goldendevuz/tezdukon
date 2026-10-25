"""
Mavjud ota-onalarga kirish akkaunti (User, PARENT roli) yaratadi.

Idempotent: akkaunti bor ota-onalar o'tkazib yuboriladi.
Login — ota-onaning telefon raqami.

Ishlatish:
    python manage.py seed_parent_accounts --dry-run
    python manage.py seed_parent_accounts
    python manage.py seed_parent_accounts --password parent12345
"""

from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Ota-onalarga PARENT rolidagi kirish akkauntini yaratadi"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Saqlamaydi, faqat ko'rsatadi")
        parser.add_argument(
            "--password", default=None,
            help="Barchasiga bir xil parol (demo uchun). Berilmasa — har biriga tasodifiy.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.parents.models import Parent
        from apps.parents.services import ParentAccountError, create_parent_account

        dry = options["dry_run"]
        shared_password = options["password"]

        pending = Parent.objects.filter(user__isnull=True).order_by("full_name")
        if not pending.exists():
            self.stdout.write(self.style.SUCCESS("Barcha ota-onalarda akkaunt bor — o'zgarish yo'q."))
            return

        created_count = 0
        skipped = 0

        for parent in pending:
            if dry:
                self.stdout.write(f"  + {parent.full_name} — login: {parent.phone}")
                created_count += 1
                continue

            try:
                user, created, raw = create_parent_account(parent, password=shared_password)
            except ParentAccountError as e:
                self.stdout.write(self.style.WARNING(f"  ! {parent.full_name}: {e}"))
                skipped += 1
                continue

            if created:
                created_count += 1
                self.stdout.write(f"  + {parent.full_name} — login: {user.phone} · parol: {raw}")
            else:
                self.stdout.write(f"  ~ {parent.full_name} — mavjud akkaunt bog'landi")

        if dry:
            transaction.set_rollback(True)
            self.stdout.write(self.style.WARNING("\n[dry-run] hech narsa saqlanmadi"))

        self.stdout.write(
            self.style.SUCCESS(f"\n{created_count} ta akkaunt yaratildi, {skipped} ta o'tkazib yuborildi.")
        )
