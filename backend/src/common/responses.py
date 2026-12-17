"""Shared API Gateway HTTP response and CORS helpers."""

import json
from typing import Any


def resolve_cors_origin(
    event: dict[str, Any] | None,
    allowed_origin_config: str = "*",
) -> str:
    """
    Resolve the Access-Control-Allow-Origin header from ALLOWED_ORIGIN.

    Supports wildcard '*', a single origin, or comma-separated allowed origins
    (matching the incoming request's Origin header case-insensitively).
    """
    configured = (allowed_origin_config or "*").strip()
    if not configured or configured == "*":
        return "*"

    allowed_list = [origin.strip() for origin in configured.split(",") if origin.strip()]
    if not allowed_list:
        return "*"
    if "*" in allowed_list:
        return "*"

    headers = (event or {}).get("headers") or {}
    request_origin = ""
    for key, val in headers.items():
        if str(key).lower() == "origin" and val:
            request_origin = str(val).strip()
            break

    if request_origin:
        lowered = request_origin.lower()
        for candidate in allowed_list:
            if candidate.lower() == lowered:
                return candidate

    return allowed_list[0]


def get_request_id(event: dict[str, Any] | None, context: Any) -> str:
    """Extract AWS request ID from Lambda context or API Gateway requestContext."""
    ctx_id = getattr(context, "aws_request_id", None)
    if ctx_id:
        return str(ctx_id)
    req_ctx = (event or {}).get("requestContext") or {}
    return str(req_ctx.get("requestId", "local"))


def json_response(
    status_code: int,
    body: dict[str, Any],
    allowed_origin: str = "*",
) -> dict[str, Any]:
    """Build a standard API Gateway proxy integration JSON response."""
    headers = {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowed_origin,
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    }
    if allowed_origin != "*":
        headers["Vary"] = "Origin"

    return {
        "statusCode": status_code,
        "headers": headers,
        "body": json.dumps(body, default=str),
    }


def error_response(
    status_code: int,
    message: str,
    allowed_origin: str = "*",
    request_id: str | None = None,
) -> dict[str, Any]:
    """Build a consistent JSON error response without exposing internal stack traces."""
    payload: dict[str, Any] = {"error": message}
    if request_id:
        payload["requestId"] = request_id
    return json_response(
        status_code=status_code,
        body=payload,
        allowed_origin=allowed_origin,
    )
