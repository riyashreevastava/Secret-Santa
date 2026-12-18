"""Tests for anonymous messaging, gift delivery tracking, and anonymous organizer participation stats."""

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


@mock_aws
def test_anonymous_messaging_delivery_tracking_and_participation_stats() -> None:
    table = _create_table()
    event_svc = EventService(table)
    wishlist_svc = WishlistService(table)
    draw_svc = DrawService(table)

    org = _make_user("usr-01", "Avery Organizer", "avery@example.com")
    bob = _make_user("usr-02", "Bob Member", "bob@example.com")
    carol = _make_user("usr-03", "Carol Member", "carol@example.com")

    created = event_svc.create_exchange(
        org,
        {
            "name": "Enhancement Exchange",
            "description": "Testing anonymous messages & delivery",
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

    # Carol fills her wishlist
    wishlist_svc.add_item(
        event_id,
        carol.user_id,
        carol,
        {
            "giftName": "Coffee Grinder",
            "category": "Home & Living",
            "estimatedPrice": 1200,
            "productLink": "",
        },
    )

    # Seed deterministic assignments: org -> bob, bob -> carol, carol -> org
    for giver, rec, rec_name in [
        (org.user_id, bob.user_id, bob.display_name),
        (bob.user_id, carol.user_id, carol.display_name),
        (carol.user_id, org.user_id, org.display_name),
    ]:
        table.put_item(
            Item={
                "PK": f"EVENT#{event_id}",
                "SK": f"ASSIGNMENT#{giver}",
                "eventId": event_id,
                "giverId": giver,
                "recipientId": rec,
                "recipientName": rec_name,
                "assignedAt": "2026-12-17T10:00:00+00:00",
                "giftPurchased": False,
                "giftDeliveryStatus": "not_started",
                "assignmentVersion": 1,
            }
        )
    table.update_item(
        Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"},
        UpdateExpression="SET drawCompleted = :t, drawBlocked = :f",
        ExpressionAttributeValues={":t": True, ":f": False},
    )

    # 1) Bob marks gift shipped for Carol via PATCH /my-assignment
    patch_resp = wishlists_handler(
        {
            "rawPath": f"/events/{event_id}/my-assignment",
            "pathParameters": {"eventId": event_id},
            "requestContext": {
                "http": {"method": "PATCH"},
                "authorizer": {
                    "jwt": {
                        "claims": {
                            "sub": bob.user_id,
                            "email": bob.email,
                            "name": bob.display_name,
                        }
                    }
                },
            },
            "body": json.dumps({"giftDeliveryStatus": "shipped"}),
        },
        None,
        service=wishlist_svc,
    )
    assert patch_resp["statusCode"] == 200
    assert json.loads(patch_resp["body"])["giftDeliveryStatus"] == "shipped"

    # Carol sees incomingGiftStatus == "shipped" anonymously (never Bob's ID)
    carol_reveal = wishlist_svc.get_my_reveal(event_id, carol)
    assert carol_reveal["incomingGiftStatus"] == "shipped"
    assert bob.user_id not in json.dumps(carol_reveal)

    # 2) Anonymous messaging: Bob (as_giver) -> Carol, Carol replies (as_recipient) -> Bob
    wishlist_svc.send_anonymous_message(
        event_id, bob, "as_giver", "Do you prefer dark roast?"
    )
    carol_threads = wishlist_svc.get_anonymous_threads(event_id, carol)
    assert carol_threads["asRecipient"]["otherPartyLabel"] == "Your Secret Santa (Anonymous)"
    assert carol_threads["asRecipient"]["messages"][0]["senderAlias"] == "Your Secret Santa"
    # Bob's identity never leaks in Carol's thread response
    assert bob.user_id not in json.dumps(carol_threads)
    assert bob.display_name not in json.dumps(carol_threads)

    wishlist_svc.send_anonymous_message(
        event_id, carol, "as_recipient", "Medium roast please!"
    )
    bob_threads = wishlist_svc.get_anonymous_threads(event_id, bob)
    assert len(bob_threads["asGiver"]["messages"]) == 2
    assert bob_threads["asGiver"]["messages"][1]["body"] == "Medium roast please!"

    # 3) Organizer participation stats are aggregate-only (non-organizer gets None)
    org_detail = event_svc.get_exchange_detail(event_id, org.user_id)
    stats = org_detail["participationStats"]
    assert stats["activeParticipants"] == 3
    assert stats["wishlistCompletedCount"] == 1
    assert stats["giftsPurchasedCount"] == 1
    assert stats["giftsShippedCount"] == 1
    assert stats["giftsDeliveredCount"] == 0
    assert "assignments" not in org_detail

    bob_detail = event_svc.get_exchange_detail(event_id, bob.user_id)
    assert bob_detail["participationStats"] is None

    # Keep draw_svc import valid
    assert DrawService is not None
