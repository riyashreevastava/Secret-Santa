"""Tests for AWS integration helpers: CORS resolution, CloudWatch JSON logging, and sanitized errors."""

import io
import json
import logging

from common.logger import get_logger, log_event
from common.responses import error_response, resolve_cors_origin
from handlers.events import lambda_handler as events_handler
from handlers.health import lambda_handler as health_handler


def test_cors_origin_resolution_supports_multi_origin_and_wildcard() -> None:
    assert resolve_cors_origin({}, "*") == "*"

    allowed = "http://localhost:5173,https://main.demo.amplifyapp.com"
    event_match = {"headers": {"Origin": "https://main.demo.amplifyapp.com"}}
    assert (
        resolve_cors_origin(event_match, allowed)
        == "https://main.demo.amplifyapp.com"
    )

    event_other = {"headers": {"origin": "https://untrusted.example.com"}}
    assert resolve_cors_origin(event_other, allowed) == "http://localhost:5173"


def test_cloudwatch_json_logger_emits_structured_json(monkeypatch) -> None:
    monkeypatch.setenv("LOG_LEVEL", "INFO")
    logger = get_logger("santasync.test.cloudwatch")
    stream = io.StringIO()
    logger.handlers[0].stream = stream

    log_event(logger, logging.INFO, "Test event", requestId="req-123", eventId="evt-1")
    output = stream.getvalue().strip()
    parsed = json.loads(output)

    assert parsed["level"] == "INFO"
    assert parsed["message"] == "Test event"
    assert parsed["requestId"] == "req-123"
    assert parsed["eventId"] == "evt-1"


def test_health_and_unhandled_error_sanitization(monkeypatch) -> None:
    monkeypatch.setenv("STAGE", "prod")
    monkeypatch.setenv("AWS_REGION", "us-east-1")
    monkeypatch.setenv("ALLOWED_ORIGIN", "https://main.demo.amplifyapp.com")

    health_resp = health_handler(
        {
            "headers": {"origin": "https://main.demo.amplifyapp.com"},
            "requestContext": {"requestId": "req-health-1"},
        },
        None,
    )
    assert health_resp["statusCode"] == 200
    assert (
        health_resp["headers"]["Access-Control-Allow-Origin"]
        == "https://main.demo.amplifyapp.com"
    )
    assert health_resp["headers"]["Vary"] == "Origin"
    assert json.loads(health_resp["body"])["requestId"] == "req-health-1"

    class _ExplodingService:
        def list_user_exchanges(self, user_id: str):
            raise RuntimeError("internal secret details")

    err_resp = events_handler(
        {
            "rawPath": "/events",
            "headers": {"origin": "https://main.demo.amplifyapp.com"},
            "requestContext": {
                "requestId": "req-err-500",
                "http": {"method": "GET"},
                "authorizer": {"jwt": {"claims": {"sub": "usr-1"}}},
            },
        },
        None,
        service=_ExplodingService(),  # type: ignore[arg-type]
    )
    assert err_resp["statusCode"] == 500
    err_body = json.loads(err_resp["body"])
    assert err_body["error"] == "Internal server error."
    assert err_body["requestId"] == "req-err-500"
    assert "internal secret details" not in err_resp["body"]

    custom_err = error_response(400, "Bad input", allowed_origin="*", request_id="req-1")
    assert json.loads(custom_err["body"]) == {"error": "Bad input", "requestId": "req-1"}
