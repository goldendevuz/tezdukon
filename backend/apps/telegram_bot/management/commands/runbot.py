"""python manage.py runbot — Telegram botni ishga tushiradi."""

import asyncio
import logging

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Telegram botni ishga tushiradi"

    def handle(self, *args, **options):
        logging.basicConfig(
            level=logging.INFO,
            format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        )
        self.stdout.write("Telegram bot ishga tushmoqda...")

        from apps.telegram_bot.bot import main

        try:
            asyncio.run(main())
        except KeyboardInterrupt:
            self.stdout.write("Bot to'xtatildi.")
