"""Health check Lambda handler for API Gateway and CloudWatch verification."""

import logging
from typing import Any

from common.config import get_settings
from common.logger import get_logger, log_event
from common.responses import get_request_id, json_response, resolve_cors_origin

_LOGGER = get_logger("santasync.health")


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Return service health metadata for the configured deployment stage."""
    settings = get_settings()
    origin = resolve_cors_origin(event, settings.allowed_origin)
    request_id = get_request_id(event, context)

    log_event(
        _LOGGER,
        logging.INFO,
        "Health check invoked",
        requestId=request_id,
        stage=settings.stage,
        region=settings.aws_region,
    )
    return json_response(
        status_code=200,
        body={
            "service": "SantaSync API",
            "status": "ok",
            "stage": settings.stage,
            "region": settings.aws_region,
            "requestId": request_id,
        },
        allowed_origin=origin,
    )
