"""Secret Santa draw orchestration with DynamoDB conditional write locking."""

from datetime import datetime, timezone
from typing import Any

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from common.auth import RequestUser
from services.event_service import EventServiceError
from services.matching_engine import (
    MatchingError,
    filter_active_participants,
    generate_secret_santa_matching,
)


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class DrawService:
    """Orchestrates organizer-triggered draws without exposing confidential pairings."""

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

    def _list_participants(self, event_id: str) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("PARTICIPANT#")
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
            existing = (
                self._table.get_item(
                    Key={"PK": f"EVENT#{event_id}", "SK": "DRAW#METADATA"}
                ).get("Item")
                or {}
            )
            if existing.get("drawStatus") == "completed":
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
                    },
                    ConditionExpression="attribute_not_exists(PK)",
                )

            self._table.put_item(
                Item={
                    "PK": f"EVENT#{event_id}",
                    "SK": "DRAW#METADATA",
                    "eventId": event_id,
                    "drawStatus": "completed",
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
                    "matchedParticipantCount = :cnt, #st = :status, updatedAt = :ts"
                ),
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={
                    ":done": True,
                    ":ts": completed_at,
                    ":cnt": len(assignments),
                    ":status": next_status,
                },
            )

            return {
                "drawCompleted": True,
                "drawCompletedAt": completed_at,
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
