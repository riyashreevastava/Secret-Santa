"""Matching restriction rules, validation, and DynamoDB persistence."""

from datetime import datetime, timezone
from typing import Any
import uuid

from boto3.dynamodb.conditions import Key

from common.auth import RequestUser
from services.event_service import EventServiceError

VALID_RESTRICTION_CATEGORIES = {
    "excluded_pair",
    "couple",
    "family",
    "previous_year",
}
VALID_DIRECTIONS = {"one-way", "mutual"}


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_exclusion(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "restrictionId": item["restrictionId"],
        "eventId": item["eventId"],
        "sourceParticipantId": item["sourceParticipantId"],
        "targetParticipantId": item["targetParticipantId"],
        "direction": item.get("direction", "mutual"),
        "category": item.get("category", "excluded_pair"),
        "reason": item.get("reason", ""),
        "createdBy": item.get("createdBy", ""),
        "createdAt": item.get("createdAt", ""),
    }


def _build_blocked_pairs(
    exclusions: list[dict[str, Any]],
    previous_year_pairs: list[dict[str, str]],
    exclude_previous_year: bool,
) -> dict[str, set[str]]:
    blocked: dict[str, set[str]] = {}

    def add_edge(src: str, dst: str) -> None:
        blocked.setdefault(src, set()).add(dst)

    for rule in exclusions:
        src = rule["sourceParticipantId"]
        dst = rule["targetParticipantId"]
        add_edge(src, dst)
        if rule.get("direction") == "mutual":
            add_edge(dst, src)

    if exclude_previous_year:
        for pair in previous_year_pairs:
            giver = str(pair.get("giverId", "")).strip()
            recipient = str(pair.get("recipientId", "")).strip()
            if giver and recipient:
                add_edge(giver, recipient)

    return blocked


def evaluate_restriction_feasibility(
    participant_ids: list[str],
    exclusions: list[dict[str, Any]],
    previous_year_pairs: list[dict[str, str]],
    exclude_previous_year: bool,
) -> dict[str, Any]:
    """Validate whether every participant has eligible targets and a valid cycle exists."""
    count = len(participant_ids)
    if count < 2:
        return {
            "feasible": False,
            "warnings": ["At least 2 participants are required for matching."],
        }

    blocked = _build_blocked_pairs(
        exclusions, previous_year_pairs, exclude_previous_year
    )
    warnings: list[str] = []

    allowed_map: dict[str, list[str]] = {}
    for giver in participant_ids:
        giver_blocked = blocked.get(giver, set())
        allowed = [
            target
            for target in participant_ids
            if target != giver and target not in giver_blocked
        ]
        allowed_map[giver] = allowed
        if not allowed:
            warnings.append(
                f"Participant {giver} has no eligible recipients left under current restrictions."
            )

    if warnings:
        return {"feasible": False, "warnings": warnings}

    # Check if at least one valid derangement exists via bounded backtracking
    if count <= 30:
        ordered = sorted(participant_ids, key=lambda pid: len(allowed_map[pid]))
        used_recipients: set[str] = set()

        def can_assign(idx: int) -> bool:
            if idx == len(ordered):
                return True
            giver = ordered[idx]
            for recipient in allowed_map[giver]:
                if recipient not in used_recipients:
                    used_recipients.add(recipient)
                    if can_assign(idx + 1):
                        return True
                    used_recipients.remove(recipient)
            return False

        if not can_assign(0):
            return {
                "feasible": False,
                "warnings": [
                    "Current exclusions leave no valid Secret Santa assignment combination."
                ],
            }

    return {"feasible": True, "warnings": []}


class RestrictionService:
    """Manages Secret Santa matching exclusions and previous-year rules."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def _get_event_and_check_member(
        self, event_id: str, user_id: str
    ) -> dict[str, Any]:
        event_resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"}
        )
        event_item = event_resp.get("Item")
        if not event_item:
            raise EventServiceError("Exchange not found.", 404)

        participant_resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"PARTICIPANT#{user_id}"}
        )
        if not participant_resp.get("Item") and event_item["organizerId"] != user_id:
            raise EventServiceError("You do not have access to this exchange.", 403)
        return event_item

    def _get_participant_ids(self, event_id: str) -> list[str]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("PARTICIPANT#")
        )
        return [row["userId"] for row in resp.get("Items", [])]

    def _get_settings_item(self, event_id: str) -> dict[str, Any]:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "RESTRICTIONS_SETTINGS"}
        )
        item = resp.get("Item")
        if item:
            return item
        return {
            "PK": f"EVENT#{event_id}",
            "SK": "RESTRICTIONS_SETTINGS",
            "eventId": event_id,
            "noSelfAssignment": True,
            "excludePreviousYear": False,
            "previousYearPairs": [],
            "updatedAt": "",
        }

    def _list_exclusions(self, event_id: str) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("RESTRICTION#")
        )
        exclusions = [_clean_exclusion(row) for row in resp.get("Items", [])]
        exclusions.sort(key=lambda item: item["createdAt"])
        return exclusions

    def get_restrictions(self, event_id: str, caller: RequestUser) -> dict[str, Any]:
        self._get_event_and_check_member(event_id, caller.user_id)
        settings = self._get_settings_item(event_id)
        exclusions = self._list_exclusions(event_id)
        participant_ids = self._get_participant_ids(event_id)
        previous_year_pairs = list(settings.get("previousYearPairs", []))
        exclude_previous_year = bool(settings.get("excludePreviousYear", False))
        feasibility = evaluate_restriction_feasibility(
            participant_ids,
            exclusions,
            previous_year_pairs,
            exclude_previous_year,
        )
        return {
            "eventId": event_id,
            "noSelfAssignment": True,
            "excludePreviousYear": exclude_previous_year,
            "previousYearPairs": previous_year_pairs,
            "exclusions": exclusions,
            "feasibility": feasibility,
        }

    def update_settings(
        self, event_id: str, caller: RequestUser, payload: dict[str, Any]
    ) -> dict[str, Any]:
        event_item = self._get_event_and_check_member(event_id, caller.user_id)
        if event_item["organizerId"] != caller.user_id:
            raise EventServiceError(
                "Only the organizer can update matching restriction settings.", 403
            )

        if payload.get("noSelfAssignment") is False:
            raise EventServiceError(
                "Self-assignment prevention is mandatory and cannot be disabled."
            )

        exclude_previous_year = bool(payload.get("excludePreviousYear", False))
        raw_pairs = payload.get("previousYearPairs", [])
        if not isinstance(raw_pairs, list):
            raise EventServiceError("previousYearPairs must be a list.")

        participant_ids = set(self._get_participant_ids(event_id))
        cleaned_pairs: list[dict[str, str]] = []
        for pair in raw_pairs:
            if not isinstance(pair, dict):
                raise EventServiceError("Each previous-year pair must be an object.")
            giver_id = str(pair.get("giverId", "")).strip()
            recipient_id = str(pair.get("recipientId", "")).strip()
            if not giver_id or not recipient_id:
                raise EventServiceError(
                    "Each previous-year pair requires giverId and recipientId."
                )
            if giver_id == recipient_id:
                raise EventServiceError(
                    "Previous-year pair cannot assign a participant to themselves."
                )
            if participant_ids and (
                giver_id not in participant_ids or recipient_id not in participant_ids
            ):
                raise EventServiceError(
                    "Previous-year pairs must reference registered participants."
                )
            cleaned_pairs.append({"giverId": giver_id, "recipientId": recipient_id})

        settings = {
            "PK": f"EVENT#{event_id}",
            "SK": "RESTRICTIONS_SETTINGS",
            "eventId": event_id,
            "noSelfAssignment": True,
            "excludePreviousYear": exclude_previous_year,
            "previousYearPairs": cleaned_pairs,
            "updatedAt": _utc_iso(),
        }
        self._table.put_item(Item=settings)
        return self.get_restrictions(event_id, caller)

    def add_exclusion(
        self, event_id: str, caller: RequestUser, payload: dict[str, Any]
    ) -> dict[str, Any]:
        event_item = self._get_event_and_check_member(event_id, caller.user_id)
        if event_item["organizerId"] != caller.user_id:
            raise EventServiceError(
                "Only the organizer can add matching exclusions.", 403
            )

        source_id = str(payload.get("sourceParticipantId", "")).strip()
        target_id = str(payload.get("targetParticipantId", "")).strip()
        if not source_id or not target_id:
            raise EventServiceError(
                "Both sourceParticipantId and targetParticipantId are required."
            )
        if source_id == target_id:
            raise EventServiceError(
                "Self-assignment is always prohibited automatically; select two different participants."
            )

        participant_ids = set(self._get_participant_ids(event_id))
        if source_id not in participant_ids or target_id not in participant_ids:
            raise EventServiceError(
                "Exclusions must reference participants registered in this exchange."
            )

        direction = str(payload.get("direction", "mutual")).strip().lower()
        if direction not in VALID_DIRECTIONS:
            raise EventServiceError(
                "Direction must be either 'one-way' or 'mutual'."
            )

        category = str(payload.get("category", "excluded_pair")).strip().lower()
        if category not in VALID_RESTRICTION_CATEGORIES:
            raise EventServiceError(f"Unsupported restriction category: {category}.")

        existing = self._list_exclusions(event_id)
        for rule in existing:
            same_pair = (
                rule["sourceParticipantId"] == source_id
                and rule["targetParticipantId"] == target_id
            )
            reverse_pair = (
                rule["sourceParticipantId"] == target_id
                and rule["targetParticipantId"] == source_id
            )
            if same_pair or (
                reverse_pair and (rule["direction"] == "mutual" or direction == "mutual")
            ):
                raise EventServiceError(
                    "An exclusion rule already covers this participant pair.", 409
                )

        restriction_id = f"rst-{uuid.uuid4().hex[:10]}"
        item = {
            "PK": f"EVENT#{event_id}",
            "SK": f"RESTRICTION#{restriction_id}",
            "restrictionId": restriction_id,
            "eventId": event_id,
            "sourceParticipantId": source_id,
            "targetParticipantId": target_id,
            "direction": direction,
            "category": category,
            "reason": str(payload.get("reason", "")).strip(),
            "createdBy": caller.user_id,
            "createdAt": _utc_iso(),
        }
        self._table.put_item(Item=item)
        return self.get_restrictions(event_id, caller)

    def remove_exclusion(
        self, event_id: str, restriction_id: str, caller: RequestUser
    ) -> dict[str, Any]:
        event_item = self._get_event_and_check_member(event_id, caller.user_id)
        if event_item["organizerId"] != caller.user_id:
            raise EventServiceError(
                "Only the organizer can remove matching exclusions.", 403
            )

        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"RESTRICTION#{restriction_id}"}
        )
        if not resp.get("Item"):
            raise EventServiceError("Restriction rule not found.", 404)

        self._table.delete_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"RESTRICTION#{restriction_id}"}
        )
        return self.get_restrictions(event_id, caller)
