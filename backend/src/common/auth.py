"""Authentication claim extraction helpers for API Gateway Lambda events."""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class RequestUser:
    """Authenticated caller identity extracted from Cognito JWT claims."""

    user_id: str
    email: str
    display_name: str


class UnauthorizedError(Exception):
    """Raised when an API Gateway event lacks valid caller claims."""


def extract_request_user(event: dict[str, Any]) -> RequestUser:
    """Extract caller identity from API Gateway HTTP API v2 or REST authorizer claims."""
    authorizer = event.get("requestContext", {}).get("authorizer", {})
    claims = authorizer.get("jwt", {}).get("claims") or authorizer.get("claims") or {}

    user_id = str(claims.get("sub") or claims.get("cognito:username") or "").strip()
    if not user_id:
        raise UnauthorizedError("Authentication required.")

    email = str(claims.get("email", "")).strip().lower()
    display_name = str(
        claims.get("name") or claims.get("cognito:username") or email or "SantaSync Member"
    ).strip()
    return RequestUser(
        user_id=str(user_id),
        email=email,
        display_name=display_name,
    )
