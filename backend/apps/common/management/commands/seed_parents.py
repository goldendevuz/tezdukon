"""
Ota-ona (Parent) yozuvlarini yaratadi va bolalarga bog'laydi.

Idempotent: ota-onasi bor bolalar o'tkazib yuboriladi.
Bir familiya + bir filialdagi bolalar (aka-uka/opa-singil) bitta ota-onaga bog'lanadi.

Ishlatish:
    python manage.py seed_parents
    python manage.py seed_parents --dry-run
"""

import random

from django.core.management.base import BaseCommand
from django.db import transaction

FATHER_NAMES = [
    "Sanjar", "Otabek", "Jamshid", "Rustam", "Alisher", "Doniyor",
    "Umid", "Bekzod", "Shoxrux", "Timur", "Farrux", "Anvar",
]


def _phone_for(student, used: set) -> str:
    """Bolaning telefoni bo'lsa o'shani, aks holda noyob raqam generatsiya qiladi."""
    if student.phone and student.phone not in used:
        return student.phone
    while True:
        phone = f"+9989{random.randint(10_000_000, 99_999_999)}"
        if phone not in used:
            return phone


class Command(BaseCommand):
    help = "Ota-onalarni yaratadi va ota-onasi yo'q bolalarga bog'laydi"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run", action="store_true",
            help="Hech narsa saqlamaydi, faqat nima bo'lishini ko'rsatadi",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.parents.models import Parent
        from apps.students.models import Student

        dry = options["dry_run"]
        random.seed(42)  # takrorlanadigan natija

        orphans = list(
            Student.objects.filter(parent__isnull=True).select_related("branch")
        )
        if not orphans:
            self.stdout.write(self.style.SUCCESS("Barcha bolalarda ota-ona bor — o'zgarish yo'q."))
            return

        used_phones = set(Parent.objects.values_list("phone", flat=True))

        # (familiya, filial_id) -> Parent — aka-uka/opa-singil bitta ota-onaga
        family_map: dict = {}
        created_parents = 0
        linked_children = 0

        for student in orphans:
            key = (student.last_name.strip().lower(), student.branch_id)

            parent = family_map.get(key)
            if parent is None:
                phone = _phone_for(student, used_phones)
                used_phones.add(phone)
                full_name = f"{student.last_name} {random.choice(FATHER_NAMES)}"

                if dry:
                    parent = f"<{full_name} / {phone}>"
                else:
                    parent = Parent.objects.create(
                        full_name=full_name,
                        phone=phone,
                        is_active=True,
                    )
                family_map[key] = parent
                created_parents += 1
                self.stdout.write(f"  + Ota-ona: {full_name} ({phone})")

            if not dry:
                student.parent = parent
                student.save(update_fields=["parent"])
            linked_children += 1

        if dry:
            transaction.set_rollback(True)
            self.stdout.write(self.style.WARNING("\n[dry-run] hech narsa saqlanmadi"))

        self.stdout.write(
            self.style.SUCCESS(
                f"\n{created_parents} ta ota-ona yaratildi, {linked_children} ta bola bog'landi."
            )
        )
