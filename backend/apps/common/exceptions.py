"""Custom exception handler."""

import logging

from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        response.data = {
            "success": False,
            "error": _extract_error_message(response.data),
            "detail": response.data,
            "status_code": response.status_code,
        }
    else:
        logger.exception(f"Unhandled exception: {exc}")
        response = Response(
            {
                "success": False,
                "error": "Tizimda xato yuz berdi. Iltimos qayta urinib ko'ring.",
                "status_code": 500,
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return response


def _extract_error_message(data) -> str:
    if isinstance(data, dict):
        if "detail" in data:
            return str(data["detail"])
        first_key = next(iter(data))
        val = data[first_key]
        return f"{first_key}: {val[0] if isinstance(val, list) else val}"
    if isinstance(data, list):
        return str(data[0])
    return str(data)
