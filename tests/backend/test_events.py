"""Unit tests for SantaSync event service and Lambda handler."""

import json

import boto3
from moto import mock_aws
import pytest

from common.auth import RequestUser
from handlers.events import lambda_handler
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


@mock_aws
def test_create_join_prevent_duplicate_and_closed() -> None:
    table = _create_table()
    svc = EventService(table)

    organizer = _make_user("org-1", "Avery", "avery@example.com")
    guest = _make_user("usr-2", "Jordan", "jordan@example.com")

    created = svc.create_exchange(
        organizer,
        {
            "name": "Winter Swap",
            "description": "Office gift exchange",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1500,
            "currency": "INR",
            "participantLimit": 5,
            "rules": ["Wrap gifts nicely"],
        },
    )
    assert created["currency"] == "INR"
    assert created["participantCount"] == 1

    # Duplicate registration by organizer is blocked
    with pytest.raises(EventServiceError, match="already registered"):
        svc.join_exchange(organizer, created["inviteCode"])

    # Guest joins cleanly
    joined = svc.join_exchange(guest, created["inviteCode"])
    assert joined["participantCount"] == 2

    # Duplicate registration by guest is blocked
    with pytest.raises(EventServiceError, match="already registered"):
        svc.join_exchange(guest, created["inviteCode"])

    # Organizer closes registration -> new guest cannot join
    svc.update_exchange(organizer.user_id, created["eventId"], {"status": "closed"})
    late_guest = _make_user("usr-3", "Riya", "riya@example.com")
    with pytest.raises(EventServiceError, match="closed"):
        svc.join_exchange(late_guest, created["inviteCode"])

    # Organizer removes guest, cannot remove self
    svc.remove_participant(created["eventId"], organizer.user_id, guest.user_id)
    detail = svc.get_exchange_detail(created["eventId"], organizer.user_id)
    assert detail["event"]["participantCount"] == 1
    assert len(detail["participants"]) == 1

    with pytest.raises(EventServiceError, match="cannot be removed"):
        svc.remove_participant(created["eventId"], organizer.user_id, organizer.user_id)


@mock_aws
def test_events_lambda_handler_routes() -> None:
    table = _create_table()
    svc = EventService(table)

    event = {
        "rawPath": "/events",
        "requestContext": {
            "http": {"method": "POST"},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": "org-1",
                        "email": "avery@example.com",
                        "name": "Avery",
                    }
                }
            },
        },
        "body": json.dumps(
            {
                "name": "Lambda Swap",
                "eventDate": "2099-12-25",
                "registrationDeadline": "2099-12-20",
                "minBudget": 500,
                "maxBudget": 1000,
                "currency": "INR",
                "participantLimit": 10,
                "rules": [],
            }
        ),
    }

    resp = lambda_handler(event, None, service=svc)
    assert resp["statusCode"] == 201
    body = json.loads(resp["body"])
    assert body["event"]["name"] == "Lambda Swap"
