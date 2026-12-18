"""API Gateway Lambda handler for private SantaSync wishlists and confidential assignments."""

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
from services.wishlist_service import WishlistService

_LOGGER = get_logger("santasync.wishlists")

_SERVICE: WishlistService | None = None


def _get_service() -> WishlistService:
    global _SERVICE
    if _SERVICE is None:
        settings = get_settings()
        table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(
            settings.dynamodb_table_name
        )
        _SERVICE = WishlistService(table)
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
    event: dict[str, Any], context: Any, service: WishlistService | None = None
) -> dict[str, Any]:
    """Route /events/{eventId}/wishlists* and assignment routes."""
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
    svc = service or _get_service()

    try:
        user = extract_request_user(event)
        body = _parse_body(event)
        log_event(
            _LOGGER,
            logging.INFO,
            "Wishlists/reveal request",
            requestId=request_id,
            method=method,
            eventId=event_id,
            userId=user.user_id,
        )

        if not event_id:
            return error_response(400, "eventId is required.", allowed_origin=origin)

        if raw_path.endswith("/assignments"):
            svc.forbid_all_assignments_access(event_id, user)

        if method == "GET" and raw_path.endswith("/my-assignment"):
            return json_response(
                200, svc.get_my_reveal(event_id, user), allowed_origin=origin
            )

        if method == "PATCH" and raw_path.endswith("/my-assignment"):
            if "giftDeliveryStatus" not in body and "giftPurchased" not in body:
                return error_response(
                    400,
                    "giftDeliveryStatus or giftPurchased is required.",
                    allowed_origin=origin,
                    request_id=request_id,
                )
            return json_response(
                200,
                svc.mark_gift_purchased(
                    event_id,
                    user,
                    purchased=(
                        bool(body.get("giftPurchased"))
                        if "giftPurchased" in body
                        else None
                    ),
                    delivery_status=(
                        str(body.get("giftDeliveryStatus"))
                        if "giftDeliveryStatus" in body
                        else None
                    ),
                ),
                allowed_origin=origin,
            )

        if method == "GET" and raw_path.endswith("/messages"):
            return json_response(
                200, svc.get_anonymous_threads(event_id, user), allowed_origin=origin
            )

        if method == "POST" and raw_path.endswith("/messages"):
            return json_response(
                201,
                svc.send_anonymous_message(
                    event_id=event_id,
                    caller=user,
                    thread_role=str(body.get("threadRole", "")),
                    body_text=str(body.get("body", "")),
                ),
                allowed_origin=origin,
            )

        if method == "GET" and raw_path.endswith("/assignment"):
            return json_response(
                200, svc.get_my_assignment(event_id, user), allowed_origin=origin
            )

        item_id = path_params.get("itemId")
        owner_id = path_params.get("ownerId")

        if raw_path.endswith("/wishlists/me") and method == "GET":
            return json_response(
                200,
                {"wishlist": svc.get_wishlist(event_id, user.user_id, user)},
                allowed_origin=origin,
            )

        if raw_path.endswith("/wishlists/me") and method == "PUT":
            return json_response(
                200,
                {
                    "wishlist": svc.update_preferences(
                        event_id, user.user_id, user, body
                    )
                },
                allowed_origin=origin,
            )

        if raw_path.endswith("/wishlists/me/items") and method == "POST":
            return json_response(
                201,
                {"wishlist": svc.add_item(event_id, user.user_id, user, body)},
                allowed_origin=origin,
            )

        if item_id and "/wishlists/me/items/" in raw_path and method == "PUT":
            return json_response(
                200,
                {
                    "wishlist": svc.update_item(
                        event_id, user.user_id, str(item_id), user, body
                    )
                },
                allowed_origin=origin,
            )

        if item_id and "/wishlists/me/items/" in raw_path and method == "DELETE":
            return json_response(
                200,
                {
                    "wishlist": svc.delete_item(
                        event_id, user.user_id, str(item_id), user
                    )
                },
                allowed_origin=origin,
            )

        if owner_id and method == "GET":
            return json_response(
                200,
                {"wishlist": svc.get_wishlist(event_id, str(owner_id), user)},
                allowed_origin=origin,
            )

        return error_response(
            404, "Route not found.", allowed_origin=origin, request_id=request_id
        )
    except UnauthorizedError as exc:
        log_event(
            _LOGGER,
            logging.WARNING,
            "Unauthorized wishlists request",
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
            "Wishlists domain error",
            requestId=request_id,
            statusCode=exc.status_code,
            eventId=event_id,
        )
        return error_response(
            exc.status_code, exc.message, allowed_origin=origin, request_id=request_id
        )
    except Exception:
        _LOGGER.exception(
            "Unhandled error in wishlists handler",
            extra={"extra_fields": {"requestId": request_id, "eventId": event_id}},
        )
        return error_response(
            500,
            "Internal server error.",
            allowed_origin=origin,
            request_id=request_id,
        )
