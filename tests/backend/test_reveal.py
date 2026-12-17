"""Tests for GET /events/{eventId}/my-assignment reveal endpoint and confidentiality."""

import json

import boto3
from moto import mock_aws

from common.auth import RequestUser
from handlers.wishlists import lambda_handler as wishlists_handler
from services.draw_service import DrawService
from services.event_service import EventService
from services.wishlist_service import WishlistService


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


def _api_event(event_id: str, user: RequestUser | None, path_suffix: str):
    authorizer = (
        {
            "jwt": {
                "claims": {
                    "sub": user.user_id,
                    "email": user.email,
                    "name": user.display_name,
                }
            }
        }
        if user is not None
        else {}
    )
    return {
        "rawPath": f"/events/{event_id}/{path_suffix}",
        "pathParameters": {"eventId": event_id},
        "requestContext": {
            "http": {"method": "GET"},
            "authorizer": authorizer,
        },
    }


@mock_aws
def test_my_assignment_reveal_security_and_edge_states() -> None:
    table = _create_table()
    event_svc = EventService(table)
    wishlist_svc = WishlistService(table)
    draw_svc = DrawService(table)

    org = _make_user("org-1", "Avery", "avery@example.com")
    bob = _make_user("usr-2", "Bob", "bob@example.com")
    carol = _make_user("usr-3", "Carol", "carol@example.com")
    outsider = _make_user("outsider-9", "Eve", "eve@example.com")

    created = event_svc.create_exchange(
        org,
        {
            "name": "Reveal Test Exchange",
            "description": "Testing my-assignment reveal",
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

    # 1) Unauthenticated request -> 401
    unauth_resp = wishlists_handler(
        _api_event(event_id, None, "my-assignment"), None, service=wishlist_svc
    )
    assert unauth_resp["statusCode"] == 401

    # 2) Non-participant (outsider) -> 403
    outsider_resp = wishlists_handler(
        _api_event(event_id, outsider, "my-assignment"), None, service=wishlist_svc
    )
    assert outsider_resp["statusCode"] == 403

    # 3) Before draw -> assigned=False, no assignment leaked
    before_draw = wishlists_handler(
        _api_event(event_id, bob, "my-assignment"), None, service=wishlist_svc
    )
    assert before_draw["statusCode"] == 200
    before_payload = json.loads(before_draw["body"])
    assert before_payload["assigned"] is False
    assert before_payload["assignment"] is None
    assert before_payload["recipientWishlist"] is None

    # Carol updates her wishlist and Bob updates his wishlist
    wishlist_svc.add_item(
        event_id,
        carol.user_id,
        carol,
        {
            "giftName": "Artisan Tea Box",
            "category": "Food & Beverages",
            "estimatedPrice": 900,
            "productLink": "https://example.com/tea",
        },
    )
    wishlist_svc.update_preferences(
        event_id,
        carol.user_id,
        carol,
        {
            "hobbies": ["Tea tasting"],
            "interests": ["Ceramics"],
            "preferredBrands": ["Vahdam"],
            "dislikes": ["Coffee"],
        },
    )

    # Generate draw
    draw_svc.generate_draw(event_id, org, seed=7)

    # 4) Bob fetches GET /events/{eventId}/my-assignment
    bob_resp = wishlists_handler(
        _api_event(event_id, bob, "my-assignment"), None, service=wishlist_svc
    )
    assert bob_resp["statusCode"] == 200
    bob_payload = json.loads(bob_resp["body"])
    assert bob_payload["assigned"] is True
    assignment = bob_payload["assignment"]
    assert assignment["recipientId"] in {org.user_id, carol.user_id}
    assert assignment["recipientId"] != bob.user_id
    assert "giverId" not in assignment
    assert "assignments" not in bob_payload
    assert bob_payload["event"]["minBudget"] == 500
    assert bob_payload["event"]["maxBudget"] == 1500
    assert bob_payload["event"]["currency"] == "INR"
    assert bob_payload["recipientWishlist"]["ownerId"] == assignment["recipientId"]

    # 5) Organizer cannot view all assignments
    org_all_resp = wishlists_handler(
        _api_event(event_id, org, "assignments"), None, service=wishlist_svc
    )
    assert org_all_resp["statusCode"] == 403
