"""Authorization and validation tests for SantaSync private wishlists and matching restrictions."""

import json

import boto3
from moto import mock_aws
import pytest

from common.auth import RequestUser
from handlers.restrictions import lambda_handler as restrictions_handler
from handlers.wishlists import lambda_handler as wishlists_handler
from services.event_service import EventService, EventServiceError
from services.restriction_service import RestrictionService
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


def _seed_exchange_with_three_members(table):
    event_svc = EventService(table)
    org = _make_user("org-1", "Avery", "avery@example.com")
    bob = _make_user("usr-2", "Bob", "bob@example.com")
    carol = _make_user("usr-3", "Carol", "carol@example.com")

    created = event_svc.create_exchange(
        org,
        {
            "name": "Winter Secret Santa",
            "description": "Confidential test exchange",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1500,
            "currency": "INR",
            "participantLimit": 10,
            "rules": [],
        },
    )
    event_svc.join_exchange(bob, created["inviteCode"])
    event_svc.join_exchange(carol, created["inviteCode"])
    return created["eventId"], org, bob, carol


@mock_aws
def test_wishlist_crud_validation_and_strict_authorization() -> None:
    table = _create_table()
    event_id, org, bob, carol = _seed_exchange_with_three_members(table)
    wishlist_svc = WishlistService(table)

    # Confidential assignments: org -> bob, bob -> carol, carol -> org
    table.put_item(
        Item={
            "PK": f"EVENT#{event_id}",
            "SK": f"ASSIGNMENT#{org.user_id}",
            "giverId": org.user_id,
            "recipientId": bob.user_id,
            "recipientName": bob.display_name,
        }
    )
    table.put_item(
        Item={
            "PK": f"EVENT#{event_id}",
            "SK": f"ASSIGNMENT#{bob.user_id}",
            "giverId": bob.user_id,
            "recipientId": carol.user_id,
            "recipientName": carol.display_name,
        }
    )

    # Carol adds, edits, and updates preferences on her own wishlist
    added = wishlist_svc.add_item(
        event_id,
        carol.user_id,
        carol,
        {
            "giftName": "Pour-Over Kettle",
            "category": "Home & Living",
            "estimatedPrice": 1250,
            "productLink": "https://example.com/kettle",
        },
    )
    assert len(added["items"]) == 1
    item_id = added["items"][0]["itemId"]

    edited = wishlist_svc.update_item(
        event_id,
        carol.user_id,
        item_id,
        carol,
        {
            "giftName": "Gooseneck Kettle",
            "category": "Home & Living",
            "estimatedPrice": 1400,
            "productLink": "https://example.com/gooseneck",
        },
    )
    assert edited["items"][0]["giftName"] == "Gooseneck Kettle"

    prefs = wishlist_svc.update_preferences(
        event_id,
        carol.user_id,
        carol,
        {
            "hobbies": ["Coffee brewing"],
            "interests": ["Ceramics"],
            "preferredBrands": ["Hario"],
            "dislikes": ["Strong fragrances"],
        },
    )
    assert prefs["hobbies"] == ["Coffee brewing"]

    # Invalid product link is rejected
    with pytest.raises(EventServiceError, match="http:// or https://"):
        wishlist_svc.add_item(
            event_id,
            carol.user_id,
            carol,
            {
                "giftName": "Invalid Link Gift",
                "category": "Other",
                "estimatedPrice": 500,
                "productLink": "javascript:alert(1)",
            },
        )

    # Assigned giver (Bob) can read Carol's wishlist, but cannot modify or delete it
    bobs_view = wishlist_svc.get_wishlist(event_id, carol.user_id, bob)
    assert bobs_view["items"][0]["giftName"] == "Gooseneck Kettle"

    with pytest.raises(EventServiceError, match="Only the wishlist owner"):
        wishlist_svc.delete_item(event_id, carol.user_id, item_id, bob)

    # Organizer (org) is NOT assigned to Carol, so org CANNOT view Carol's wishlist
    with pytest.raises(EventServiceError, match="Forbidden"):
        wishlist_svc.get_wishlist(event_id, carol.user_id, org)

    # Organizer CANNOT access confidential assignments endpoint
    forbidden_event = {
        "rawPath": f"/events/{event_id}/assignments",
        "pathParameters": {"eventId": event_id},
        "requestContext": {
            "http": {"method": "GET"},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": org.user_id,
                        "email": org.email,
                        "name": org.display_name,
                    }
                }
            },
        },
    }
    resp = wishlists_handler(forbidden_event, None, service=wishlist_svc)
    assert resp["statusCode"] == 403
    assert "cannot access confidential assignments" in json.loads(resp["body"])["error"].lower()

    # Carol deletes her item
    after_delete = wishlist_svc.delete_item(event_id, carol.user_id, item_id, carol)
    assert after_delete["items"] == []


@mock_aws
def test_matching_restrictions_and_feasibility_validation() -> None:
    table = _create_table()
    event_id, org, bob, carol = _seed_exchange_with_three_members(table)
    rst_svc = RestrictionService(table)

    # Non-organizer cannot add exclusions
    with pytest.raises(EventServiceError, match="Only the organizer"):
        rst_svc.add_exclusion(
            event_id,
            bob,
            {
                "sourceParticipantId": bob.user_id,
                "targetParticipantId": carol.user_id,
                "direction": "mutual",
                "category": "couple",
            },
        )

    # Self-assignment prevention cannot be disabled or added as manual exclusion
    with pytest.raises(EventServiceError, match="mandatory"):
        rst_svc.update_settings(
            event_id,
            org,
            {"noSelfAssignment": False, "excludePreviousYear": False, "previousYearPairs": []},
        )

    with pytest.raises(EventServiceError, match="Self-assignment"):
        rst_svc.add_exclusion(
            event_id,
            org,
            {
                "sourceParticipantId": org.user_id,
                "targetParticipantId": org.user_id,
                "direction": "one-way",
                "category": "excluded_pair",
            },
        )

    # Adding mutual couple exclusion (org <-> bob) leaves org->carol, bob->carol, wait:
    # With 3 people and org <-> bob mutual excluded, org can only give to carol AND bob can only give to carol!
    # Feasibility check detects no valid cycle exists!
    after_couple = rst_svc.add_exclusion(
        event_id,
        org,
        {
            "sourceParticipantId": org.user_id,
            "targetParticipantId": bob.user_id,
            "direction": "mutual",
            "category": "couple",
            "reason": "Married couple",
        },
    )
    assert len(after_couple["exclusions"]) == 1
    assert after_couple["feasibility"]["feasible"] is False

    # Duplicate/overlapping exclusion is rejected with 409
    with pytest.raises(EventServiceError, match="already covers"):
        rst_svc.add_exclusion(
            event_id,
            org,
            {
                "sourceParticipantId": bob.user_id,
                "targetParticipantId": org.user_id,
                "direction": "one-way",
                "category": "family",
            },
        )

    # Remove mutual rule, add one-way previous-year exclusion (org -> bob) -> still feasible!
    rst_id = after_couple["exclusions"][0]["restrictionId"]
    rst_svc.remove_exclusion(event_id, rst_id, org)

    one_way = rst_svc.add_exclusion(
        event_id,
        org,
        {
            "sourceParticipantId": org.user_id,
            "targetParticipantId": bob.user_id,
            "direction": "one-way",
            "category": "previous_year",
        },
    )
    # Valid cycle: org -> carol -> bob -> org
    assert one_way["feasibility"]["feasible"] is True

    # Lambda route GET /restrictions returns expected state
    get_event = {
        "rawPath": f"/events/{event_id}/restrictions",
        "pathParameters": {"eventId": event_id},
        "requestContext": {
            "http": {"method": "GET"},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": org.user_id,
                        "email": org.email,
                        "name": org.display_name,
                    }
                }
            },
        },
    }
    resp = restrictions_handler(get_event, None, service=rst_svc)
    assert resp["statusCode"] == 200
    payload = json.loads(resp["body"])
    assert payload["noSelfAssignment"] is True
    assert payload["feasibility"]["feasible"] is True
