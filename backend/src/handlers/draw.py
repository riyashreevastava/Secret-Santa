"""API Gateway Lambda handler for generating confidential Secret Santa draws."""

from typing import Any

import boto3

from common.auth import UnauthorizedError, extract_request_user
from common.config import get_settings
from common.responses import error_response, json_response
from services.draw_service import DrawService
from services.event_service import EventServiceError

_SERVICE: DrawService | None = None


def _get_service() -> DrawService:
    global _SERVICE
    if _SERVICE is None:
        settings = get_settings()
        table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(
            settings.dynamodb_table_name
        )
        _SERVICE = DrawService(table)
    return _SERVICE


def lambda_handler(
    event: dict[str, Any], context: Any, service: DrawService | None = None
) -> dict[str, Any]:
    """Handle POST /events/{eventId}/draw without ever exposing assignment mappings."""
    settings = get_settings()
    origin = settings.allowed_origin
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or "POST"
    ).upper()

    if method == "OPTIONS":
        return json_response(200, {"ok": True}, allowed_origin=origin)

    path_params = event.get("pathParameters") or {}
    event_id = str(path_params.get("eventId", ""))
    svc = service or _get_service()

    try:
        user = extract_request_user(event)
        if not event_id:
            return error_response(400, "eventId is required.", allowed_origin=origin)

        if method == "POST":
            summary = svc.generate_draw(event_id, user)
            return json_response(201, summary, allowed_origin=origin)

        return error_response(404, "Route not found.", allowed_origin=origin)
    except UnauthorizedError as exc:
        return error_response(401, str(exc), allowed_origin=origin)
    except EventServiceError as exc:
        return error_response(exc.status_code, exc.message, allowed_origin=origin)
