"""Part 10 security & audit tests for post-draw protection, trailing slashes, and auth hygiene."""

import json

import boto3
from moto import mock_aws
import pytest

from common.auth import RequestUser, UnauthorizedError, extract_request_user
from handlers.events import lambda_handler as events_handler
from services.draw_service import DrawService
from services.event_service import EventService, EventServiceError


def _make_user(user_id: str, name: str, email: str) -> RequestUser:
    return RequestUser(user_id=user_id, email=email, display_name=name)


def _create_table():
    ddb = boto3.resource("dynamodb", region_name="us-east-1")
    return ddb.create_table(
        TableName="SantaSyncTable-test",
        BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[
            {"AttributeName": "PK", "AttributeType": "S"},
            {"AttributeName": "SK", "AttributeType": "S"},
        ],
        KeySchema=[
            {"AttributeName": "PK", "KeyType": "HASH"},
            {"AttributeName": "SK", "KeyType": "RANGE"},
        ],
    )


def test_whitespace_claims_rejected_by_extract_request_user() -> None:
    with pytest.raises(UnauthorizedError):
        extract_request_user(
            {
                "requestContext": {
                    "authorizer": {"jwt": {"claims": {"sub": "   "}}}
                }
            }
        )


@mock_aws
def test_post_draw_delete_blocked_and_stage_prefixed_paths_routed() -> None:
    table = _create_table()
    event_svc = EventService(table)
    draw_svc = DrawService(table)

    org = _make_user("usr-01", "Avery", "avery@example.com")
    bob = _make_user("usr-02", "Bob", "bob@example.com")
    carol = _make_user("usr-03", "Carol", "carol@example.com")

    created = event_svc.create_exchange(
        org,
        {
            "name": "Audit Stage Route Test",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1500,
            "currency": "INR",
            "participantLimit": 10,
            "rules": [],
        },
    )
    event_id = created["eventId"]
    event_svc.join_exchange(bob, created["inviteCode"])
    event_svc.join_exchange(carol, created["inviteCode"])

    # Stage-prefixed path with trailing slash works cleanly
    list_resp = events_handler(
        {
            "rawPath": "/dev/events/",
            "requestContext": {
                "http": {"method": "GET"},
                "authorizer": {"jwt": {"claims": {"sub": org.user_id}}},
            },
        },
        None,
        service=event_svc,
        draw_service=draw_svc,
    )
    assert list_resp["statusCode"] == 200
    assert len(json.loads(list_resp["body"])["exchanges"]) == 1

    # Generate draw, then confirm participant removal is blocked with 409
    draw_svc.generate_draw(event_id, org, seed=11)
    with pytest.raises(EventServiceError, match="withdrawn") as exc_info:
        event_svc.remove_participant(event_id, org.user_id, carol.user_id)
    assert exc_info.value.status_code == 409
