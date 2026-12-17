"""Initial unit tests for the SantaSync health Lambda handler."""

import json

from handlers.health import lambda_handler


def test_health_handler_returns_ok(monkeypatch) -> None:
    """Verify the health handler returns status 200 and expected service metadata."""
    monkeypatch.setenv("STAGE", "test")
    monkeypatch.setenv("AWS_REGION", "us-east-1")

    response = lambda_handler({}, None)
    payload = json.loads(response["body"])

    assert response["statusCode"] == 200
    assert payload["service"] == "SantaSync API"
    assert payload["status"] == "ok"
    assert payload["stage"] == "test"
