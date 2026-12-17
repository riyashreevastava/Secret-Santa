"""Health check Lambda handler for API Gateway verification."""

from typing import Any

from common.config import get_settings
from common.responses import json_response


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Return service health metadata for the configured deployment stage."""
    settings = get_settings()
    return json_response(
        status_code=200,
        body={
            "service": "SantaSync API",
            "status": "ok",
            "stage": settings.stage,
            "region": settings.aws_region,
        },
        allowed_origin=settings.allowed_origin,
    )
