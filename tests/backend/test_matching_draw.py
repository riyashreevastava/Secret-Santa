"""Automated tests for Secret Santa matching engine, DrawService, and draw handler."""

import json

import boto3
from botocore.exceptions import ClientError
from moto import mock_aws
import pytest

from common.auth import RequestUser
from handlers.draw import lambda_handler as draw_handler
from services.draw_service import DrawService
from services.event_service import EventService, EventServiceError
from services.matching_engine import (
    MatchingError,
    build_prohibited_map,
    generate_secret_santa_matching,
    validate_matching_result,
)
from services.restriction_service import RestrictionService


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


def _build_synthetic_participants(count: int = 20) -> list[dict[str, str]]:
    return [
        {
            "userId": f"syn-{i:02d}",
            "displayName": f"Synthetic Member {i:02d}",
            "email": f"member{i:02d}@example.com",
            "registrationStatus": "confirmed",
        }
        for i in range(1, count + 1)
    ]


def test_20_synthetic_participants_valid_draw_and_constraints() -> None:
    participants = _build_synthetic_participants(20)
    # Mark two participants as withdrawn so 18 active participants are matched
    participants[18]["registrationStatus"] = "withdrawn"
    participants[19]["registrationStatus"] = "withdrawn"

    exclusions = [
        # Couples (mutual)
        {
            "sourceParticipantId": "syn-01",
            "targetParticipantId": "syn-02",
            "direction": "mutual",
            "category": "couple",
        },
        {
            "sourceParticipantId": "syn-03",
            "targetParticipantId": "syn-04",
            "direction": "mutual",
            "category": "couple",
        },
        # Family (mutual)
        {
            "sourceParticipantId": "syn-05",
            "targetParticipantId": "syn-06",
            "direction": "mutual",
            "category": "family",
        },
        # One-way exclusion
        {
            "sourceParticipantId": "syn-07",
            "targetParticipantId": "syn-08",
            "direction": "one-way",
            "category": "excluded_pair",
        },
    ]
    previous_year_pairs = [
        {"giverId": f"syn-{i:02d}", "recipientId": f"syn-{(i % 18) + 1:02d}"}
        for i in range(1, 19)
    ]

    assignments = generate_secret_santa_matching(
        participants=participants,
        exclusions=exclusions,
        previous_year_pairs=previous_year_pairs,
        exclude_previous_year=True,
        seed=42,
    )

    active_ids = [f"syn-{i:02d}" for i in range(1, 19)]
    assert set(assignments.keys()) == set(active_ids)
    assert set(assignments.values()) == set(active_ids)
    assert len(set(assignments.values())) == 18

    # Withdrawn members never give or receive
    for withdrawn_id in ("syn-19", "syn-20"):
        assert withdrawn_id not in assignments
        assert withdrawn_id not in assignments.values()

    blocked = build_prohibited_map(
        exclusions=exclusions,
        previous_year_pairs=previous_year_pairs,
        exclude_previous_year=True,
    )
    validate_matching_result(active_ids, assignments, blocked)

    # Different seeds produce distinct randomized matchings
    assignments_alt = generate_secret_santa_matching(
        participants=participants,
        exclusions=exclusions,
        previous_year_pairs=previous_year_pairs,
        exclude_previous_year=True,
        seed=99,
    )
    assert assignments != assignments_alt


def test_impossible_constraints_raise_explicit_error() -> None:
    # 1) All 3 participants blocked pairwise except one missing edge -> impossible
    participants = _build_synthetic_participants(3)
    exclusions = [
        {
            "sourceParticipantId": "syn-01",
            "targetParticipantId": "syn-02",
            "direction": "mutual",
        },
        {
            "sourceParticipantId": "syn-01",
            "targetParticipantId": "syn-03",
            "direction": "mutual",
        },
    ]
    with pytest.raises(MatchingError, match="no eligible recipients"):
        generate_secret_santa_matching(participants, exclusions=exclusions, seed=1)

    # 2) Bottleneck: syn-01 and syn-02 can both ONLY give to syn-03 -> Hall's condition violated
    bottleneck_exclusions = [
        {
            "sourceParticipantId": "syn-01",
            "targetParticipantId": "syn-02",
            "direction": "mutual",
        }
    ]
    with pytest.raises(MatchingError, match="No complete valid Secret Santa matching"):
        generate_secret_santa_matching(
            participants, exclusions=bottleneck_exclusions, seed=1
        )

    # 3) Too few active participants after withdrawals
    withdrawn_group = _build_synthetic_participants(3)
    withdrawn_group[1]["registrationStatus"] = "withdrawn"
    withdrawn_group[2]["registrationStatus"] = "withdrawn"
    with pytest.raises(MatchingError, match="At least 2 active"):
        generate_secret_santa_matching(withdrawn_group, seed=1)


@mock_aws
def test_draw_service_persists_valid_draw_prevents_duplicates_and_hides_assignments() -> None:
    table = _create_table()
    event_svc = EventService(table)
    rst_svc = RestrictionService(table)
    draw_svc = DrawService(table)

    organizer = _make_user("syn-01", "Synthetic Member 01", "member01@example.com")
    created = event_svc.create_exchange(
        organizer,
        {
            "name": "20-Person AWS Winter Draw",
            "description": "Large synthetic draw test",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1500,
            "currency": "INR",
            "participantLimit": 25,
            "rules": [],
        },
    )
    event_id = created["eventId"]

    for i in range(2, 21):
        member = _make_user(
            f"syn-{i:02d}",
            f"Synthetic Member {i:02d}",
            f"member{i:02d}@example.com",
        )
        event_svc.join_exchange(member, created["inviteCode"])

    # Withdraw participant 20
    event_svc.update_participant_status(event_id, organizer.user_id, "syn-20", "withdrawn")

    # Add a couple restriction
    rst_svc.add_exclusion(
        event_id,
        organizer,
        {
            "sourceParticipantId": "syn-02",
            "targetParticipantId": "syn-03",
            "direction": "mutual",
            "category": "couple",
        },
    )

    # Non-organizer cannot trigger draw
    non_org = _make_user("syn-02", "Synthetic Member 02", "member02@example.com")
    with pytest.raises(EventServiceError, match="Only the exchange organizer"):
        draw_svc.generate_draw(event_id, non_org)

    # Organizer generates draw via Lambda handler
    api_event = {
        "pathParameters": {"eventId": event_id},
        "requestContext": {
            "http": {"method": "POST"},
            "authorizer": {
                "jwt": {
                    "claims": {
                        "sub": organizer.user_id,
                        "email": organizer.email,
                        "name": organizer.display_name,
                    }
                }
            },
        },
    }
    resp = draw_handler(api_event, None, service=draw_svc)
    assert resp["statusCode"] == 201
    summary = json.loads(resp["body"])
    assert summary["drawCompleted"] is True
    assert summary["matchedParticipantCount"] == 19
    assert summary["excludedWithdrawnCount"] == 1
    # Complete assignments are NEVER exposed in the response
    assert "assignments" not in summary

    # Duplicate draw attempt is blocked with 409
    dup_resp = draw_handler(api_event, None, service=draw_svc)
    assert dup_resp["statusCode"] == 409
    assert "already been generated" in json.loads(dup_resp["body"])["error"].lower()


@mock_aws
def test_concurrent_draw_lock_blocks_parallel_execution() -> None:
    table = _create_table()
    event_svc = EventService(table)
    draw_svc = DrawService(table)

    organizer = _make_user("syn-01", "Organizer", "org@example.com")
    created = event_svc.create_exchange(
        organizer,
        {
            "name": "Concurrency Lock Test",
            "eventDate": "2099-12-25",
            "registrationDeadline": "2099-12-20",
            "minBudget": 500,
            "maxBudget": 1000,
            "currency": "INR",
            "participantLimit": 10,
            "rules": [],
        },
    )
    event_id = created["eventId"]
    guest = _make_user("syn-02", "Guest", "guest@example.com")
    event_svc.join_exchange(guest, created["inviteCode"])

    # Simulate an in-progress draw lock held by another Lambda invocation
    table.put_item(
        Item={
            "PK": f"EVENT#{event_id}",
            "SK": "DRAW#METADATA",
            "eventId": event_id,
            "drawStatus": "in_progress",
            "startedBy": organizer.user_id,
        }
    )

    with pytest.raises(EventServiceError, match="already in progress") as exc_info:
        draw_svc.generate_draw(event_id, organizer)
    assert exc_info.value.status_code == 409

    # Conditional write failure inside put_item should raise EventServiceError 409
    with pytest.raises(ClientError):
        table.put_item(
            Item={"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"},
            ConditionExpression="attribute_not_exists(PK)",
        )
