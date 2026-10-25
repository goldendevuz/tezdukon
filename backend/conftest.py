"""Pytest konfiguratsiyasi."""

import django
import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")


def pytest_configure(config):
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
