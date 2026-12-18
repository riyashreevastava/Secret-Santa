"""API Gateway Lambda handler for SantaSync matching restrictions."""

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
from services.event_service import EventServiceError
from services.restriction_service import RestrictionService

_LOGGER = get_logger("santasync.restrictions")

_SERVICE: RestrictionService | None = None


def _get_service() -> RestrictionService:
    global _SERVICE
    if _SERVICE is None:
        settings = get_settings()
        table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(
            settings.dynamodb_table_name
        )
        _SERVICE = RestrictionService(table)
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
    event: dict[str, Any], context: Any, service: RestrictionService | None = None
) -> dict[str, Any]:
    """Route /events/{eventId}/restrictions* endpoints."""
    settings = get_settings()
    origin = resolve_cors_origin(event, settings.allowed_origin)
    request_id = get_request_id(event, context)
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or "GET"
    ).upper()

    if method == "OPTIONS":
        return json_response(200, {"ok": True}, allowed_origin=origin)

    raw_path = (event.get("rawPath") or event.get("path") or "").rstrip("/")
    path_params = event.get("pathParameters") or {}
    event_id = str(path_params.get("eventId", ""))
    restriction_id = path_params.get("restrictionId")
    svc = service or _get_service()

    try:
        user = extract_request_user(event)
        body = _parse_body(event)
        log_event(
            _LOGGER,
            logging.INFO,
            "Restrictions request",
            requestId=request_id,
            method=method,
            eventId=event_id,
            userId=user.user_id,
        )

        if not event_id:
            return error_response(400, "eventId is required.", allowed_origin=origin)

        if method == "GET" and raw_path.endswith("/restrictions"):
            return json_response(
                200, svc.get_restrictions(event_id, user), allowed_origin=origin
            )

        if method == "PUT" and raw_path.endswith("/restrictions/settings"):
            return json_response(
                200,
                svc.update_settings(event_id, user, body),
                allowed_origin=origin,
            )

        if method == "POST" and raw_path.endswith("/restrictions"):
            return json_response(
                201,
                svc.add_exclusion(event_id, user, body),
                allowed_origin=origin,
            )

        if method == "DELETE" and restriction_id:
            return json_response(
                200,
                svc.remove_exclusion(event_id, str(restriction_id), user),
                allowed_origin=origin,
            )

        return error_response(
            404, "Route not found.", allowed_origin=origin, request_id=request_id
        )
    except UnauthorizedError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Unauthorized restrictions request",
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
            "Restrictions domain error",
            requestId=request_id,
            statusCode=exc.status_code,
            eventId=event_id,
        )
        return error_response(
            exc.status_code, exc.message, allowed_origin=origin, request_id=request_id
        )
    except Exception:
        _LOGGER.exception(
            "Unhandled error in restrictions handler",
            extra={"extra_fields": {"requestId": request_id, "eventId": event_id}},
        )
        return error_response(
            500,
            "Internal server error.",
            allowed_origin=origin,
            request_id=request_id,
        )
