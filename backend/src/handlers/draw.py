"""API Gateway Lambda handler for generating and rebalancing confidential Secret Santa draws."""

import json
import logging
from typing import Any

import boto3

from common.auth import UnauthorizedError, extract_request_user
from common.config import get_settings
from common.logger import get_logger, log_event
from common.responses import (
    error_response,
    get_request_id,
    json_response,
    resolve_cors_origin,
)
from services.draw_service import DrawService
from services.event_service import EventServiceError

_LOGGER = get_logger("santasync.draw")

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


def _parse_body(event: dict[str, Any]) -> dict[str, Any]:
    raw_body = event.get("body")
    if not raw_body:
        return {}
    if isinstance(raw_body, dict):
        return raw_body
    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise EventServiceError("Request body must be valid JSON.") from exc
    if not isinstance(parsed, dict):
        raise EventServiceError("Request body must be a JSON object.")
    return parsed


def lambda_handler(
    event: dict[str, Any], context: Any, service: DrawService | None = None
) -> dict[str, Any]:
    """Handle POST /events/{eventId}/draw and POST /events/{eventId}/reassign."""
    settings = get_settings()
    origin = resolve_cors_origin(event, settings.allowed_origin)
    request_id = get_request_id(event, context)
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or "POST"
    ).upper()

    if method == "OPTIONS":
        return json_response(200, {"ok": True}, allowed_origin=origin)

    raw_path = (event.get("rawPath") or event.get("path") or "").rstrip("/")
    path_params = event.get("pathParameters") or {}
    event_id = str(path_params.get("eventId", ""))
    svc = service or _get_service()

    try:
        user = extract_request_user(event)
        if not event_id:
            return error_response(
                400, "eventId is required.", allowed_origin=origin, request_id=request_id
            )

        body = _parse_body(event)
        log_event(
            _LOGGER,
            logging.INFO,
            "Draw request",
            requestId=request_id,
            method=method,
            eventId=event_id,
            path=raw_path,
            userId=user.user_id,
        )

        if method == "POST" and raw_path.endswith("/reassign"):
            withdrawn_id = body.get("withdrawnParticipantId")
            expected_version = body.get("expectedAssignmentVersion")
            result = svc.handle_dropout_reassignment(
                event_id=event_id,
                caller=user,
                withdrawn_user_id=str(withdrawn_id) if withdrawn_id else None,
                expected_version=(
                    int(expected_version) if expected_version is not None else None
                ),
            )
            return json_response(200, result, allowed_origin=origin)

        if method == "POST":
            summary = svc.generate_draw(event_id, user)
            return json_response(201, summary, allowed_origin=origin)

        return error_response(
            404, "Route not found.", allowed_origin=origin, request_id=request_id
        )
    except UnauthorizedError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Unauthorized draw request",
            requestId=request_id,
            eventId=event_id,
        )
        return error_response(
            401, str(exc), allowed_origin=origin, request_id=request_id
        )
    except EventServiceError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Draw domain error",
            requestId=request_id,
            statusCode=exc.status_code,
            eventId=event_id,
        )
        return error_response(
            exc.status_code, exc.message, allowed_origin=origin, request_id=request_id
        )
    except Exception:
        _LOGGER.exception(
            "Unhandled error in draw handler",
            extra={"extra_fields": {"requestId": request_id, "eventId": event_id}},
        )
        return error_response(
            500,
            "Internal server error.",
            allowed_origin=origin,
            request_id=request_id,
        )
