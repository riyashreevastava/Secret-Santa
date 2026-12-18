"""API Gateway Lambda handler for SantaSync exchange management endpoints."""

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
from services.event_service import EventService, EventServiceError

_LOGGER = get_logger("santasync.events")

_SERVICE: EventService | None = None
_DRAW_SERVICE: DrawService | None = None


def _get_service() -> EventService:
    global _SERVICE
    if _SERVICE is None:
        settings = get_settings()
        table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(
            settings.dynamodb_table_name
        )
        _SERVICE = EventService(table)
    return _SERVICE


def _get_draw_service() -> DrawService:
    global _DRAW_SERVICE
    if _DRAW_SERVICE is None:
        settings = get_settings()
        table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(
            settings.dynamodb_table_name
        )
        _DRAW_SERVICE = DrawService(table)
    return _DRAW_SERVICE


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
    event: dict[str, Any],
    context: Any,
    service: EventService | None = None,
    draw_service: DrawService | None = None,
) -> dict[str, Any]:
    """Route /events* API Gateway requests to EventService."""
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
    query_params = event.get("queryStringParameters") or {}
    svc = service or _get_service()

    try:
        user = extract_request_user(event)
        body = _parse_body(event)
        log_event(
            _LOGGER,
            logging.INFO,
            "Events request",
            requestId=request_id,
            method=method,
            path=raw_path,
            userId=user.user_id,
        )

        if method == "GET" and raw_path.endswith("/events/lookup"):
            code = str(query_params.get("code", ""))
            return json_response(
                200,
                svc.lookup_by_invite_code(code, user_id=user.user_id),
                allowed_origin=origin,
            )

        if method == "POST" and raw_path.endswith("/events/join"):
            invite_code = str(body.get("inviteCode", ""))
            display_name = body.get("displayName")
            joined = svc.join_exchange(
                user,
                invite_code,
                str(display_name) if display_name is not None else None,
            )
            return json_response(200, {"event": joined}, allowed_origin=origin)

        if method == "GET" and raw_path.endswith("/events"):
            return json_response(
                200, svc.list_user_exchanges(user.user_id), allowed_origin=origin
            )

        if method == "POST" and raw_path.endswith("/events"):
            created = svc.create_exchange(user, body)
            return json_response(201, {"event": created}, allowed_origin=origin)

        event_id = path_params.get("eventId")
        participant_id = path_params.get("participantId")

        if event_id and participant_id and method == "PATCH":
            next_status = str(body.get("registrationStatus", "")).strip().lower()
            if next_status == "withdrawn":
                detail = svc.get_exchange_detail(event_id, user.user_id)
                if detail["event"].get("drawCompleted"):
                    dsvc = draw_service or _get_draw_service()
                    expected_ver = body.get("expectedAssignmentVersion")
                    reassignment = dsvc.handle_dropout_reassignment(
                        event_id=event_id,
                        caller=user,
                        withdrawn_user_id=participant_id,
                        expected_version=(
                            int(expected_ver)
                            if expected_ver is not None
                            else None
                        ),
                    )
                    updated = svc.update_participant_status(
                        event_id=event_id,
                        organizer_id=user.user_id,
                        target_user_id=participant_id,
                        registration_status=next_status,
                    )
                    return json_response(
                        200,
                        {"participant": updated, "reassignment": reassignment},
                        allowed_origin=origin,
                    )

            updated = svc.update_participant_status(
                event_id=event_id,
                organizer_id=user.user_id,
                target_user_id=participant_id,
                registration_status=next_status,
            )
            return json_response(200, {"participant": updated}, allowed_origin=origin)

        if event_id and participant_id and method == "DELETE":
            result = svc.remove_participant(
                event_id=event_id,
                organizer_id=user.user_id,
                target_user_id=participant_id,
            )
            return json_response(200, result, allowed_origin=origin)

        if event_id and method == "GET":
            return json_response(
                200,
                svc.get_exchange_detail(event_id, user.user_id),
                allowed_origin=origin,
            )

        if event_id and method == "PUT":
            updated = svc.update_exchange(event_id, user.user_id, body)
            return json_response(200, {"event": updated}, allowed_origin=origin)

        return error_response(
            404, "Route not found.", allowed_origin=origin, request_id=request_id
        )
    except UnauthorizedError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Unauthorized events request",
            requestId=request_id,
            path=raw_path,
        )
        return error_response(
            401, str(exc), allowed_origin=origin, request_id=request_id
        )
    except EventServiceError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Events domain error",
            requestId=request_id,
            statusCode=exc.status_code,
            path=raw_path,
        )
        return error_response(
            exc.status_code, exc.message, allowed_origin=origin, request_id=request_id
        )
    except Exception:
        _LOGGER.exception(
            "Unhandled error in events handler",
            extra={"extra_fields": {"requestId": request_id, "path": raw_path}},
        )
        return error_response(
            500,
            "Internal server error.",
            allowed_origin=origin,
            request_id=request_id,
        )
