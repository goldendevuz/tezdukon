"""PostgreSQL tayyor bo'lishini kutish command'i."""

import time

from django.core.management.base import BaseCommand
from django.db import connections
from django.db.utils import OperationalError


class Command(BaseCommand):
    help = "PostgreSQL tayyor bo'lishini kutadi"

    def handle(self, *args, **options):
        self.stdout.write("PostgreSQL kutilmoqda...")
        db_conn = None
        attempts = 0
        max_attempts = 30

        while not db_conn and attempts < max_attempts:
            try:
                db_conn = connections["default"]
                db_conn.ensure_connection()
                self.stdout.write(self.style.SUCCESS("PostgreSQL tayyor!"))
            except OperationalError:
                attempts += 1
                self.stdout.write(f"Urinish {attempts}/{max_attempts}. 2 soniya kutilmoqda...")
                time.sleep(2)
                db_conn = None

        if attempts >= max_attempts:
            self.stderr.write(self.style.ERROR("PostgreSQL ulanmadi!"))
            raise SystemExit(1)
