"""Tests for smart dropout reassignment, min-cost matching, purchased gift preservation, and atomic versioning."""

import json

import boto3
from moto import mock_aws
import pytest

from common.auth import RequestUser
from handlers.draw import lambda_handler as draw_handler
from handlers.events import lambda_handler as events_handler
from handlers.wishlists import lambda_handler as wishlists_handler
from services.draw_service import DrawService
from services.event_service import EventService, EventServiceError
from services.matching_engine import rebalance_matching_after_dropout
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


def _setup_exchange_with_members(table, count: int = 5):
    event_svc = EventService(table)
    org = _make_user("usr-01", "Member 01", "m01@example.com")
    created = event_svc.create_exchange(
        org,
        {
            "name": "Dropout Reassignment Exchange",
            "description": "Testing smart dropout recovery",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1500,
            "currency": "INR",
            "participantLimit": 30,
            "rules": [],
        },
    )
    event_id = created["eventId"]
    users = [org]
    for i in range(2, count + 1):
        u = _make_user(f"usr-{i:02d}", f"Member {i:02d}", f"m{i:02d}@example.com")
        users.append(u)
        event_svc.join_exchange(u, created["inviteCode"])
    return event_id, users


def _seed_assignments(table, event_id: str, mapping: dict[str, str], version: int = 1):
    table.put_item(
        Item={
            "PK": f"EVENT#{event_id}",
            "SK": "DRAW#METADATA",
            "eventId": event_id,
            "drawStatus": "completed",
            "drawBlocked": False,
            "drawBlockedReason": "",
            "assignmentVersion": version,
            "matchedParticipantCount": len(mapping),
        }
    )
    table.update_item(
        Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"},
        UpdateExpression="SET drawCompleted = :t, drawBlocked = :f, assignmentVersion = :v",
        ExpressionAttributeValues={":t": True, ":f": False, ":v": version},
    )
    for giver, recipient in mapping.items():
        table.put_item(
            Item={
                "PK": f"EVENT#{event_id}",
                "SK": f"ASSIGNMENT#{giver}",
                "eventId": event_id,
                "giverId": giver,
                "recipientId": recipient,
                "recipientName": f"Member {recipient[-2:]}",
                "assignedAt": "2026-12-17T10:00:00+00:00",
                "giftPurchased": False,
                "assignmentVersion": version,
            }
        )


def test_min_cost_matching_preserves_purchased_gift_assignments() -> None:
    # 5 participants: u1->u2, u2->u1 (2-cycle), u3->u4, u4->u5, u5->u3
    # u2 withdraws -> direct reassignment would make u1->u1 (self-assignment, invalid).
    # Min-cost matching must reassign u1 into the cycle (u3,u4,u5).
    # Mark u4 as having purchased gift for u5 -> u4->u5 MUST stay unchanged,
    # while u3 or u5 absorbs the change cleanly.
    active = [{"userId": uid, "registrationStatus": "confirmed"} for uid in ("u1", "u3", "u4", "u5")]
    previous = {"u1": "u2", "u2": "u1", "u3": "u4", "u4": "u5", "u5": "u3"}
    result = rebalance_matching_after_dropout(
        active_participants=active,
        previous_assignments=previous,
        purchased_givers={"u4"},
    )
    assert result["strategy"] == "min_cost_matching"
    assert result["assignments"]["u4"] == "u5"
    assert result["purchasedGiftsPreservedCount"] == 1
    assert result["purchasedGiftsChangedCount"] == 0


@mock_aws
def test_successful_direct_dropout_reassignment_and_affected_only_notifications() -> None:
    table = _create_table()
    event_id, users = _setup_exchange_with_members(table, count=5)
    event_svc = EventService(table)
    draw_svc = DrawService(table)

    # Ring: 01 -> 02 -> 03 -> 04 -> 05 -> 01
    _seed_assignments(
        table,
        event_id,
        {
            "usr-01": "usr-02",
            "usr-02": "usr-03",
            "usr-03": "usr-04",
            "usr-04": "usr-05",
            "usr-05": "usr-01",
        },
        version=1,
    )

    # usr-03 withdraws -> direct reassignment makes usr-02 -> usr-04; all others unchanged!
    # Trigger via PATCH /events/{eventId}/participants/usr-03
    patch_event = {
        "rawPath": f"/events/{event_id}/participants/usr-03",
        "pathParameters": {"eventId": event_id, "participantId": "usr-03"},
        "requestContext": {
            "http": {"method": "PATCH"},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": users[0].user_id,
                        "email": users[0].email,
                        "name": users[0].display_name,
                    }
                }
            },
        },
        "body": json.dumps({"registrationStatus": "withdrawn"}),
    }
    resp = events_handler(
        patch_event, None, service=event_svc, draw_service=draw_svc
    )
    assert resp["statusCode"] == 200
    payload = json.loads(resp["body"])
    reassignment = payload["reassignment"]
    assert reassignment["reassigned"] is True
    assert reassignment["assignmentVersion"] == 2
    assert reassignment["stats"]["strategy"] == "direct"
    assert reassignment["stats"]["unchangedAssignmentsCount"] == 3
    assert reassignment["stats"]["changedAssignmentsCount"] == 1
    assert reassignment["stats"]["assignmentPreservationPercent"] == 75.0
    assert reassignment["stats"]["notifiedParticipantsCount"] == 1

    # Only usr-02 received a reassignment notification; usr-01, usr-04, usr-05 did not!
    assert len(event_svc.list_user_exchanges("usr-02")["notifications"]) == 1
    assert len(event_svc.list_user_exchanges("usr-01")["notifications"]) == 0
    assert len(event_svc.list_user_exchanges("usr-04")["notifications"]) == 0
    assert len(event_svc.list_user_exchanges("usr-05")["notifications"]) == 0


@mock_aws
def test_restricted_pair_fallback_and_concurrent_version_check() -> None:
    table = _create_table()
    event_id, users = _setup_exchange_with_members(table, count=5)
    rst_svc = RestrictionService(table)
    draw_svc = DrawService(table)
    wishlist_svc = WishlistService(table)

    # Ring: 01 -> 02 -> 03 -> 04 -> 05 -> 01
    _seed_assignments(
        table,
        event_id,
        {
            "usr-01": "usr-02",
            "usr-02": "usr-03",
            "usr-03": "usr-04",
            "usr-04": "usr-05",
            "usr-05": "usr-01",
        },
        version=1,
    )

    # Restrict usr-02 -> usr-04 (blocks direct reassignment when usr-03 drops out!)
    rst_svc.add_exclusion(
        event_id,
        users[0],
        {
            "sourceParticipantId": "usr-02",
            "targetParticipantId": "usr-04",
            "direction": "one-way",
            "category": "couple",
        },
    )

    # usr-04 marks gift purchased for usr-05
    wishlist_svc.mark_gift_purchased(event_id, users[3], True)

    # Concurrent stale version check fails with 409 before mutating state
    with pytest.raises(EventServiceError, match="version mismatch") as exc_info:
        draw_svc.handle_dropout_reassignment(
            event_id, users[0], withdrawn_user_id="usr-03", expected_version=99
        )
    assert exc_info.value.status_code == 409

    # Valid version triggers min-cost matching, avoids usr-02 -> usr-04, and preserves usr-04 -> usr-05!
    res = draw_svc.handle_dropout_reassignment(
        event_id, users[0], withdrawn_user_id="usr-03", expected_version=1
    )
    assert res["reassigned"] is True
    assert res["stats"]["strategy"] == "min_cost_matching"
    assert res["stats"]["purchasedGiftsPreservedCount"] == 1

    u2_assign = wishlist_svc.get_my_assignment(event_id, users[1])["assignment"]
    u4_assign = wishlist_svc.get_my_assignment(event_id, users[3])["assignment"]
    assert u2_assign["recipientId"] != "usr-04"
    assert u4_assign["recipientId"] == "usr-05"


@mock_aws
def test_impossible_reassignment_preserves_draw_blocks_active_use_and_recovers() -> None:
    table = _create_table()
    event_id, users = _setup_exchange_with_members(table, count=4)
    rst_svc = RestrictionService(table)
    draw_svc = DrawService(table)
    wishlist_svc = WishlistService(table)

    # 4 members: 01 -> 02 -> 03 -> 04 -> 01
    _seed_assignments(
        table,
        event_id,
        {
            "usr-01": "usr-02",
            "usr-02": "usr-03",
            "usr-03": "usr-04",
            "usr-04": "usr-01",
        },
        version=1,
    )

    # Add mutual couple restriction usr-01 <-> usr-02
    couple = rst_svc.add_exclusion(
        event_id,
        users[0],
        {
            "sourceParticipantId": "usr-01",
            "targetParticipantId": "usr-02",
            "direction": "mutual",
            "category": "couple",
        },
    )
    couple_id = couple["exclusions"][0]["restrictionId"]

    # If usr-04 withdraws, remaining active = {usr-01, usr-02, usr-03} with usr-01 <-> usr-02 blocked -> IMPOSSIBLE!
    blocked_res = draw_svc.handle_dropout_reassignment(
        event_id, users[0], withdrawn_user_id="usr-04", expected_version=1
    )
    assert blocked_res["reassigned"] is False
    assert blocked_res["drawBlocked"] is True
    assert blocked_res["drawPreserved"] is True
    assert blocked_res["interventionRequired"] is True

    # Stored assignments are preserved intact in DynamoDB!
    stored_u1 = table.get_item(
        Key={"PK": f"EVENT#{event_id}", "SK": "ASSIGNMENT#usr-01"}
    ).get("Item")
    assert stored_u1 is not None and stored_u1["recipientId"] == "usr-02"

    # Active use (reveal + assignment + wishlist read by giver) is blocked!
    reveal_resp = wishlists_handler(
        {
            "rawPath": f"/events/{event_id}/my-assignment",
            "pathParameters": {"eventId": event_id},
            "requestContext": {
                "http": {"method": "GET"},
                "authorizer": {
                    "jwt": {
                        "claims": {
                            "sub": users[0].user_id,
                            "email": users[0].email,
                            "name": users[0].display_name,
                        }
                    }
                },
            },
        },
        None,
        service=wishlist_svc,
    )
    assert reveal_resp["statusCode"] == 200
    reveal_payload = json.loads(reveal_resp["body"])
    assert reveal_payload["drawBlocked"] is True
    assert reveal_payload["assigned"] is False

    # Organizer intervenes: removes the blocking couple restriction and retries POST /events/{eventId}/reassign
    rst_svc.remove_exclusion(event_id, couple_id, users[0])
    retry_resp = draw_handler(
        {
            "rawPath": f"/events/{event_id}/reassign",
            "pathParameters": {"eventId": event_id},
            "requestContext": {
                "http": {"method": "POST"},
                "authorizer": {
                    "jwt": {
                        "claims": {
                            "sub": users[0].user_id,
                            "email": users[0].email,
                            "name": users[0].display_name,
                        }
                    }
                },
            },
            "body": json.dumps({"expectedAssignmentVersion": 2}),
        },
        None,
        service=draw_svc,
    )
    assert retry_resp["statusCode"] == 200
    retry_payload = json.loads(retry_resp["body"])
    assert retry_payload["reassigned"] is True
    assert retry_payload["drawBlocked"] is False

    # Reveal works again once unblocked!
    unblocked_reveal = wishlist_svc.get_my_reveal(event_id, users[0])
    assert unblocked_reveal["drawBlocked"] is False
    assert unblocked_reveal["assigned"] is True
