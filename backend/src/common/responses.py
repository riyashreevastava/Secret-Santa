"""Shared API Gateway HTTP response helpers."""

import json
from typing import Any


def json_response(
    status_code: int,
    body: dict[str, Any],
    allowed_origin: str = "*",
) -> dict[str, Any]:
    """Build a standard API Gateway proxy integration JSON response."""
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": allowed_origin,
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        },
        "body": json.dumps(body, default=str),
    }


def error_response(
    status_code: int,
    message: str,
    allowed_origin: str = "*",
) -> dict[str, Any]:
    """Build a consistent JSON error response."""
    return json_response(
        status_code=status_code,
        body={"error": message},
        allowed_origin=allowed_origin,
    )
