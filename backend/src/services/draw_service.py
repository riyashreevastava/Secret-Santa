"""Secret Santa draw orchestration and smart dropout reassignment with atomic DynamoDB checks."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from boto3.dynamodb.conditions import Key
from boto3.dynamodb.types import TypeSerializer
from botocore.exceptions import ClientError

from common.auth import RequestUser
from services.event_service import EventServiceError
from services.matching_engine import (
    MatchingError,
    filter_active_participants,
    generate_secret_santa_matching,
    rebalance_matching_after_dropout,
)

_SERIALIZER = TypeSerializer()


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_ddb_value(value: Any) -> Any:
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_ddb_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_to_ddb_value(v) for v in value]
    return value


def _serialize_item(item: dict[str, Any]) -> dict[str, Any]:
    return {k: _SERIALIZER.serialize(_to_ddb_value(v)) for k, v in item.items()}


def _serialize_key(key: dict[str, Any]) -> dict[str, Any]:
    return {k: _SERIALIZER.serialize(v) for k, v in key.items()}


class DrawService:
    """Orchestrates organizer-triggered draws and smart dropout reassignment."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def _get_event(self, event_id: str) -> dict[str, Any]:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"}
        )
        item = resp.get("Item")
        if not item:
            raise EventServiceError("Exchange not found.", 404)
        return item

    def _get_draw_metadata(self, event_id: str) -> dict[str, Any] | None:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"}
        )
        return resp.get("Item")

    def _list_participants(self, event_id: str) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("PARTICIPANT#")
        )
        return list(resp.get("Items", []))

    def _list_assignments(self, event_id: str) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("ASSIGNMENT#")
        )
        return list(resp.get("Items", []))

    def _list_exclusions(self, event_id: str) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("RESTRICTION#")
        )
        return list(resp.get("Items", []))

    def _get_restriction_settings(self, event_id: str) -> dict[str, Any]:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "RESTRICTIONS_SETTINGS"}
        )
        return resp.get("Item") or {
            "excludePreviousYear": False,
            "previousYearPairs": [],
        }

    def _acquire_draw_lock(self, event_id: str, started_by: str, now: str) -> None:
        try:
            self._table.put_item(
                Item={
                    "PK": f"EVENT#{event_id}",
                    "SK": "DRAW#METADATA",
                    "eventId": event_id,
                    "drawStatus": "in_progress",
                    "startedBy": started_by,
                    "startedAt": now,
                },
                ConditionExpression="attribute_not_exists(PK)",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] != "ConditionalCheckFailedException":
                raise
            existing = self._get_draw_metadata(event_id) or {}
            if existing.get("drawStatus") in {"completed", "intervention_required"}:
                raise EventServiceError(
                    "Draw has already been generated for this exchange.", 409
                ) from exc
            raise EventServiceError(
                "A draw is already in progress for this exchange.", 409
            ) from exc

    def _release_draw_lock(self, event_id: str) -> None:
        self._table.delete_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"}
        )

    def _execute_transact_write(self, transact_items: list[dict[str, Any]]) -> None:
        client = self._table.meta.client
        try:
            client.transact_write_items(TransactItems=transact_items)
        except ClientError as exc:
            code = exc.response["Error"]["Code"]
            if code in {"TransactionCanceledException", "ConditionalCheckFailedException"}:
                raise EventServiceError(
                    "Concurrent assignment version mismatch; refresh and retry.",
                    409,
                ) from exc
            raise

    def generate_draw(
        self,
        event_id: str,
        caller: RequestUser,
        seed: int | None = None,
    ) -> dict[str, Any]:
        """
        Execute a randomized valid matching for an exchange.

        Uses DynamoDB conditional writes to prevent concurrent or duplicate draws,
        validates the matching before saving, and never returns complete assignments.
        """
        event_item = self._get_event(event_id)
        if event_item["organizerId"] != caller.user_id:
            raise EventServiceError(
                "Only the exchange organizer can generate the Secret Santa draw.", 403
            )

        if str(event_item.get("status", "")).lower() == "completed":
            raise EventServiceError(
                "Cannot generate a draw for a completed exchange.", 400
            )

        now = _utc_iso()
        self._acquire_draw_lock(event_id, caller.user_id, now)

        try:
            all_participants = self._list_participants(event_id)
            active_participants = filter_active_participants(all_participants)
            excluded_withdrawn_count = len(all_participants) - len(active_participants)

            exclusions = self._list_exclusions(event_id)
            settings = self._get_restriction_settings(event_id)

            assignments = generate_secret_santa_matching(
                participants=active_participants,
                exclusions=exclusions,
                previous_year_pairs=settings.get("previousYearPairs", []),
                exclude_previous_year=bool(settings.get("excludePreviousYear", False)),
                seed=seed,
            )

            name_by_id = {
                str(p.get("userId") or p.get("participantId")): str(
                    p.get("displayName", "Participant")
                )
                for p in active_participants
            }

            completed_at = _utc_iso()
            initial_version = 1
            for giver_id, recipient_id in assignments.items():
                self._table.put_item(
                    Item={
                        "PK": f"EVENT#{event_id}",
                        "SK": f"ASSIGNMENT#{giver_id}",
                        "eventId": event_id,
                        "giverId": giver_id,
                        "recipientId": recipient_id,
                        "recipientName": name_by_id.get(recipient_id, "Participant"),
                        "assignedAt": completed_at,
                        "giftPurchased": False,
                        "assignmentVersion": initial_version,
                    },
                    ConditionExpression="attribute_not_exists(PK)",
                )

            self._table.put_item(
                Item={
                    "PK": f"EVENT#{event_id}",
                    "SK": "DRAW#METADATA",
                    "eventId": event_id,
                    "drawStatus": "completed",
                    "drawBlocked": False,
                    "drawBlockedReason": "",
                    "assignmentVersion": initial_version,
                    "startedBy": caller.user_id,
                    "startedAt": now,
                    "completedAt": completed_at,
                    "matchedParticipantCount": len(assignments),
                    "excludedWithdrawnCount": excluded_withdrawn_count,
                },
                ConditionExpression="attribute_exists(PK) AND drawStatus = :in_progress",
                ExpressionAttributeValues={":in_progress": "in_progress"},
            )

            next_status = (
                "active"
                if str(event_item.get("status", "")).lower() in {"upcoming", "closed"}
                else event_item.get("status", "active")
            )
            self._table.update_item(
                Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"},
                UpdateExpression=(
                    "SET drawCompleted = :done, drawCompletedAt = :ts, "
                    "drawBlocked = :blocked, drawBlockedReason = :empty, "
                    "assignmentVersion = :ver, matchedParticipantCount = :cnt, "
                    "#st = :status, updatedAt = :ts"
                ),
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":done": True,
                    ":ts": completed_at,
                    ":blocked": False,
                    ":empty": "",
                    ":ver": initial_version,
                    ":cnt": len(assignments),
                    ":status": next_status,
                },
            )

            return {
                "drawCompleted": True,
                "drawCompletedAt": completed_at,
                "assignmentVersion": initial_version,
                "matchedParticipantCount": len(assignments),
                "excludedWithdrawnCount": excluded_withdrawn_count,
                "eventStatus": next_status,
                "message": "Secret Santa draw generated! Each participant can now view only their own confidential assignment.",
            }
        except MatchingError as exc:
            self._release_draw_lock(event_id)
            raise EventServiceError(str(exc), 422) from exc
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise EventServiceError(
                    "Concurrent or duplicate draw detected; draw aborted.", 409
                ) from exc
            self._release_draw_lock(event_id)
            raise
        except Exception:
            self._release_draw_lock(event_id)
            raise

    def handle_dropout_reassignment(
        self,
        event_id: str,
        caller: RequestUser,
        withdrawn_user_id: str | None = None,
        expected_version: int | None = None,
    ) -> dict[str, Any]:
        """
        Rebalance Secret Santa assignments after participant withdrawal after a draw.

        - Attempts direct reassignment first, then min-cost bipartite matching.
        - Preserves purchased-gift assignments where possible.
        - Saves atomically with assignmentVersion optimistic concurrency check.
        - Notifies only affected participants whose recipient changed.
        - If no valid matching exists, preserves the stored draw, blocks active use,
          and requires organizer intervention.
        """
        event_item = self._get_event(event_id)
        if event_item["organizerId"] != caller.user_id:
            raise EventServiceError(
                "Only the exchange organizer can run dropout reassignment.", 403
            )

        draw_meta = self._get_draw_metadata(event_id)
        if not draw_meta or draw_meta.get("drawStatus") not in {
            "completed",
            "intervention_required",
        }:
            raise EventServiceError(
                "Cannot rebalance assignments before a draw has been completed.", 400
            )

        current_version = int(draw_meta.get("assignmentVersion", 1))
        if expected_version is not None and int(expected_version) != current_version:
            raise EventServiceError(
                "Concurrent assignment version mismatch; refresh and retry.", 409
            )

        all_participants = self._list_participants(event_id)
        if withdrawn_user_id is not None:
            if withdrawn_user_id == event_item["organizerId"]:
                raise EventServiceError(
                    "The exchange organizer cannot be withdrawn.", 400
                )
            target_participant = next(
                (p for p in all_participants if p.get("userId") == withdrawn_user_id),
                None,
            )
            if not target_participant:
                raise EventServiceError("Participant not found.", 404)
            for row in all_participants:
                if row.get("userId") == withdrawn_user_id:
                    row["registrationStatus"] = "withdrawn"

        active_participants = filter_active_participants(all_participants)
        active_ids = [str(p["userId"]) for p in active_participants]
        active_set = set(active_ids)

        existing_assignment_rows = self._list_assignments(event_id)
        previous_assignments = {
            str(row["giverId"]): str(row["recipientId"])
            for row in existing_assignment_rows
        }
        purchased_givers = {
            str(row["giverId"])
            for row in existing_assignment_rows
            if bool(row.get("giftPurchased", False))
        }

        exclusions = self._list_exclusions(event_id)
        settings = self._get_restriction_settings(event_id)
        now = _utc_iso()
        next_version = current_version + 1
        table_name = self._table.name

        try:
            rebalance = rebalance_matching_after_dropout(
                active_participants=active_participants,
                previous_assignments=previous_assignments,
                purchased_givers=purchased_givers,
                exclusions=exclusions,
                previous_year_pairs=settings.get("previousYearPairs", []),
                exclude_previous_year=bool(settings.get("excludePreviousYear", False)),
            )
        except MatchingError as exc:
            # No valid reassignment exists: preserve stored assignments untouched,
            # atomically block active use, and require organizer intervention.
            reason = str(exc)
            blocked_stats = {
                "strategy": "blocked",
                "assignmentVersion": next_version,
                "totalActiveParticipants": len(active_ids),
                "unchangedAssignmentsCount": 0,
                "changedAssignmentsCount": 0,
                "assignmentPreservationPercent": 0.0,
                "purchasedGiftsPreservedCount": 0,
                "purchasedGiftsChangedCount": 0,
                "notifiedParticipantsCount": 0,
                "interventionRequired": True,
                "reason": reason,
                "reassignedAt": now,
            }

            transact_items: list[dict[str, Any]] = [
                {
                    "Update": {
                        "TableName": table_name,
                        "Key": _serialize_key(
                            {"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"}
                        ),
                        "UpdateExpression": (
                            "SET drawStatus = :st, drawBlocked = :blk, "
                            "drawBlockedReason = :rsn, assignmentVersion = :next_v, "
                            "reassignmentStats = :stats, updatedAt = :now"
                        ),
                        "ConditionExpression": "assignmentVersion = :curr_v",
                        "ExpressionAttributeValues": _serialize_item(
                            {
                                ":st": "intervention_required",
                                ":blk": True,
                                ":rsn": reason,
                                ":next_v": next_version,
                                ":curr_v": current_version,
                                ":stats": blocked_stats,
                                ":now": now,
                            }
                        ),
                    }
                },
                {
                    "Update": {
                        "TableName": table_name,
                        "Key": _serialize_key(
                            {"PK": f"EVENT#{event_id}", "SK": "METADATA"}
                        ),
                        "UpdateExpression": (
                            "SET drawBlocked = :blk, drawBlockedReason = :rsn, "
                            "assignmentVersion = :next_v, reassignmentStats = :stats, "
                            "updatedAt = :now"
                        ),
                        "ExpressionAttributeValues": _serialize_item(
                            {
                                ":blk": True,
                                ":rsn": reason,
                                ":next_v": next_version,
                                ":stats": blocked_stats,
                                ":now": now,
                            }
                        ),
                    }
                },
            ]

            if withdrawn_user_id is not None:
                transact_items.append(
                    {
                        "Update": {
                            "TableName": table_name,
                            "Key": _serialize_key(
                                {
                                    "PK": f"EVENT#{event_id}",
                                    "SK": f"PARTICIPANT#{withdrawn_user_id}",
                                }
                            ),
                            "UpdateExpression": "SET registrationStatus = :w",
                            "ExpressionAttributeValues": _serialize_item(
                                {":w": "withdrawn"}
                            ),
                        }
                    }
                )

            self._execute_transact_write(transact_items)
            return {
                "reassigned": False,
                "drawBlocked": True,
                "drawPreserved": True,
                "interventionRequired": True,
                "assignmentVersion": next_version,
                "stats": blocked_stats,
                "message": (
                    "No valid reassignment exists under current constraints. "
                    "The stored draw has been preserved and blocked pending organizer intervention."
                ),
            }

        # Valid reassignment succeeded: apply atomic transaction
        new_assignments: dict[str, str] = rebalance["assignments"]
        changed_givers = set(rebalance["changedGivers"])
        name_by_id = {
            str(p["userId"]): str(p.get("displayName", "Participant"))
            for p in active_participants
        }
        prior_row_by_giver = {
            str(row["giverId"]): row for row in existing_assignment_rows
        }

        stats = {
            "strategy": rebalance["strategy"],
            "assignmentVersion": next_version,
            "totalActiveParticipants": rebalance["totalActiveParticipants"],
            "unchangedAssignmentsCount": rebalance["unchangedAssignmentsCount"],
            "changedAssignmentsCount": rebalance["changedAssignmentsCount"],
            "assignmentPreservationPercent": rebalance[
                "assignmentPreservationPercent"
            ],
            "purchasedGiftsPreservedCount": rebalance["purchasedGiftsPreservedCount"],
            "purchasedGiftsChangedCount": rebalance["purchasedGiftsChangedCount"],
            "notifiedParticipantsCount": len(changed_givers),
            "interventionRequired": False,
            "reason": "",
            "reassignedAt": now,
        }

        transact_items = [
            {
                "Update": {
                    "TableName": table_name,
                    "Key": _serialize_key(
                        {"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"}
                    ),
                    "UpdateExpression": (
                        "SET drawStatus = :st, drawBlocked = :blk, "
                        "drawBlockedReason = :empty, assignmentVersion = :next_v, "
                        "matchedParticipantCount = :cnt, reassignmentStats = :stats, "
                        "updatedAt = :now"
                    ),
                    "ConditionExpression": "assignmentVersion = :curr_v",
                    "ExpressionAttributeValues": _serialize_item(
                        {
                            ":st": "completed",
                            ":blk": False,
                            ":empty": "",
                            ":next_v": next_version,
                            ":curr_v": current_version,
                            ":cnt": len(new_assignments),
                            ":stats": stats,
                            ":now": now,
                        }
                    ),
                }
            },
            {
                "Update": {
                    "TableName": table_name,
                    "Key": _serialize_key(
                        {"PK": f"EVENT#{event_id}", "SK": "METADATA"}
                    ),
                    "UpdateExpression": (
                        "SET drawBlocked = :blk, drawBlockedReason = :empty, "
                        "assignmentVersion = :next_v, matchedParticipantCount = :cnt, "
                        "reassignmentStats = :stats, updatedAt = :now"
                    ),
                    "ExpressionAttributeValues": _serialize_item(
                        {
                            ":blk": False,
                            ":empty": "",
                            ":next_v": next_version,
                            ":cnt": len(new_assignments),
                            ":stats": stats,
                            ":now": now,
                        }
                    ),
                }
            },
        ]

        if withdrawn_user_id is not None:
            transact_items.append(
                {
                    "Update": {
                        "TableName": table_name,
                        "Key": _serialize_key(
                            {
                                "PK": f"EVENT#{event_id}",
                                "SK": f"PARTICIPANT#{withdrawn_user_id}",
                            }
                        ),
                        "UpdateExpression": "SET registrationStatus = :w",
                        "ExpressionAttributeValues": _serialize_item(
                            {":w": "withdrawn"}
                        ),
                    }
                }
            )

        # Update changed assignments (reset giftPurchased=False) & preserve unchanged
        for giver_id in changed_givers:
            recipient_id = new_assignments[giver_id]
            transact_items.append(
                {
                    "Put": {
                        "TableName": table_name,
                        "Item": _serialize_item(
                            {
                                "PK": f"EVENT#{event_id}",
                                "SK": f"ASSIGNMENT#{giver_id}",
                                "eventId": event_id,
                                "giverId": giver_id,
                                "recipientId": recipient_id,
                                "recipientName": name_by_id.get(
                                    recipient_id, "Participant"
                                ),
                                "assignedAt": now,
                                "giftPurchased": False,
                                "assignmentVersion": next_version,
                            }
                        ),
                    }
                }
            )

        # Remove assignment entries belonging to inactive/withdrawn participants
        for giver_id in prior_row_by_giver:
            if giver_id not in active_set:
                transact_items.append(
                    {
                        "Delete": {
                            "TableName": table_name,
                            "Key": _serialize_key(
                                {
                                    "PK": f"EVENT#{event_id}",
                                    "SK": f"ASSIGNMENT#{giver_id}",
                                }
                            ),
                        }
                    }
                )

        # Notify ONLY affected participants whose recipient changed
        event_name = str(event_item.get("name", "Secret Santa Exchange"))
        notification_items: list[dict[str, Any]] = []
        for giver_id in sorted(changed_givers):
            notif_item = {
                "PK": f"USER#{giver_id}",
                "SK": f"NOTIFICATION#{event_id}#{next_version}",
                "notificationId": f"notif-reassign-{event_id}-{next_version}",
                "userId": giver_id,
                "eventId": event_id,
                "eventName": event_name,
                "type": "reassignment",
                "message": (
                    f"Your Secret Santa assignment for {event_name} was updated "
                    "due to a participant withdrawal. Open your Reveal page to view your new match."
                ),
                "assignmentVersion": next_version,
                "createdAt": now,
            }
            notification_items.append(notif_item)

        if len(transact_items) + len(notification_items) <= 95:
            for notif in notification_items:
                transact_items.append(
                    {"Put": {"TableName": table_name, "Item": _serialize_item(notif)}}
                )
            self._execute_transact_write(transact_items)
        else:
            # Split into bounded atomic batch if event exceeds 95 transaction items
            self._execute_transact_write(transact_items[:95])
            for notif in notification_items:
                self._table.put_item(Item=notif)

        return {
            "reassigned": True,
            "drawBlocked": False,
            "drawPreserved": False,
            "interventionRequired": False,
            "assignmentVersion": next_version,
            "stats": stats,
            "message": (
                f"Reassignment completed ({rebalance['strategy']}): "
                f"{stats['assignmentPreservationPercent']}% of assignments preserved, "
                f"{stats['notifiedParticipantsCount']} affected participant(s) notified."
            ),
        }
