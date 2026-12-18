"""Business logic and DynamoDB persistence for SantaSync gift exchanges."""

from datetime import datetime, timezone
import secrets
from typing import Any
import uuid

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from common.auth import RequestUser

VALID_CURRENCIES = {"INR", "USD", "EUR", "GBP"}
VALID_EVENT_STATUSES = {"upcoming", "active", "closed", "completed"}
VALID_REGISTRATION_STATUSES = {"confirmed", "pending", "withdrawn"}
INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class EventServiceError(Exception):
    """Domain error with an HTTP status code."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_iso() -> str:
    return _utc_now().isoformat()


def _parse_iso_date(value: str, field_name: str) -> datetime:
    if not value or not isinstance(value, str):
        raise EventServiceError(f"{field_name} is required.")
    normalized = value.strip()
    if len(normalized) == 10:
        normalized = f"{normalized}T23:59:59+00:00"
    elif normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError as exc:
        raise EventServiceError(f"Invalid {field_name} format.") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _generate_invite_code(length: int = 8) -> str:
    token = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(length))
    return f"{token[:4]}-{token[4:]}"


def _clean_reassignment_stats(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    return {
        "strategy": str(raw.get("strategy", "")),
        "assignmentVersion": int(raw.get("assignmentVersion", 1)),
        "totalActiveParticipants": int(raw.get("totalActiveParticipants", 0)),
        "unchangedAssignmentsCount": int(raw.get("unchangedAssignmentsCount", 0)),
        "changedAssignmentsCount": int(raw.get("changedAssignmentsCount", 0)),
        "assignmentPreservationPercent": float(
            raw.get("assignmentPreservationPercent", 0.0)
        ),
        "purchasedGiftsPreservedCount": int(
            raw.get("purchasedGiftsPreservedCount", 0)
        ),
        "purchasedGiftsChangedCount": int(raw.get("purchasedGiftsChangedCount", 0)),
        "notifiedParticipantsCount": int(raw.get("notifiedParticipantsCount", 0)),
        "interventionRequired": bool(raw.get("interventionRequired", False)),
        "reason": str(raw.get("reason", "")),
        "reassignedAt": str(raw.get("reassignedAt", "")),
    }


def _clean_event_payload(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "eventId": item["eventId"],
        "name": item["name"],
        "description": item.get("description", ""),
        "eventDate": item["eventDate"],
        "registrationDeadline": item["registrationDeadline"],
        "minBudget": int(item["minBudget"]),
        "maxBudget": int(item["maxBudget"]),
        "currency": item.get("currency", "INR"),
        "participantLimit": int(item["participantLimit"]),
        "participantCount": int(item.get("participantCount", 1)),
        "rules": list(item.get("rules", [])),
        "inviteCode": item["inviteCode"],
        "status": item.get("status", "upcoming"),
        "organizerId": item["organizerId"],
        "organizerName": item.get("organizerName", ""),
        "drawCompleted": bool(item.get("drawCompleted", False)),
        "drawCompletedAt": item.get("drawCompletedAt", ""),
        "drawBlocked": bool(item.get("drawBlocked", False)),
        "drawBlockedReason": str(item.get("drawBlockedReason", "")),
        "assignmentVersion": int(item.get("assignmentVersion", 0)),
        "matchedParticipantCount": int(item.get("matchedParticipantCount", 0)),
        "reassignmentStats": _clean_reassignment_stats(item.get("reassignmentStats")),
        "createdAt": item.get("createdAt", ""),
        "updatedAt": item.get("updatedAt", ""),
    }


def _clean_participant(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "participantId": item["userId"],
        "eventId": item["eventId"],
        "displayName": item["displayName"],
        "email": item.get("email", ""),
        "role": item.get("role", "participant"),
        "registrationStatus": item.get("registrationStatus", "confirmed"),
        "joinedAt": item.get("joinedAt", ""),
    }


def _validate_event_fields(
    payload: dict[str, Any],
    existing: dict[str, Any] | None = None,
) -> dict[str, Any]:
    name = str(payload.get("name", existing["name"] if existing else "")).strip()
    if len(name) < 3:
        raise EventServiceError("Event name must be at least 3 characters.")

    description = str(
        payload.get("description", existing.get("description", "") if existing else "")
    ).strip()

    event_date_raw = str(
        payload.get("eventDate", existing["eventDate"] if existing else "")
    ).strip()
    deadline_raw = str(
        payload.get(
            "registrationDeadline",
            existing["registrationDeadline"] if existing else "",
        )
    ).strip()

    event_dt = _parse_iso_date(event_date_raw, "eventDate")
    deadline_dt = _parse_iso_date(deadline_raw, "registrationDeadline")
    if deadline_dt > event_dt:
        raise EventServiceError(
            "Registration deadline cannot be after the event date."
        )

    currency = str(
        payload.get("currency", existing.get("currency", "INR") if existing else "INR")
    ).upper()
    if currency not in VALID_CURRENCIES:
        raise EventServiceError(f"Unsupported currency: {currency}.")

    try:
        min_budget = int(
            payload.get("minBudget", existing["minBudget"] if existing else 0)
        )
        max_budget = int(
            payload.get("maxBudget", existing["maxBudget"] if existing else 0)
        )
        participant_limit = int(
            payload.get(
                "participantLimit",
                existing["participantLimit"] if existing else 20,
            )
        )
    except (TypeError, ValueError) as exc:
        raise EventServiceError("Budgets and participant limit must be numbers.") from exc

    if min_budget < 0 or max_budget < min_budget:
        raise EventServiceError(
            "Maximum budget must be greater than or equal to minimum budget."
        )
    if participant_limit < 2 or participant_limit > 500:
        raise EventServiceError("Participant limit must be between 2 and 500.")

    if existing and participant_limit < int(existing.get("participantCount", 1)):
        raise EventServiceError(
            "Participant limit cannot be lower than current participant count."
        )

    raw_rules = payload.get("rules", existing.get("rules", []) if existing else [])
    if not isinstance(raw_rules, list):
        raise EventServiceError("Rules must be a list of strings.")
    rules = [str(rule).strip() for rule in raw_rules if str(rule).strip()]

    status = str(
        payload.get("status", existing.get("status", "upcoming") if existing else "upcoming")
    ).lower()
    if status not in VALID_EVENT_STATUSES:
        raise EventServiceError(f"Invalid event status: {status}.")

    return {
        "name": name,
        "description": description,
        "eventDate": event_date_raw,
        "registrationDeadline": deadline_raw,
        "minBudget": min_budget,
        "maxBudget": max_budget,
        "currency": currency,
        "participantLimit": participant_limit,
        "rules": rules,
        "status": status,
    }


class EventService:
    """Manages Secret Santa events and participant registrations in DynamoDB."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def create_exchange(self, user: RequestUser, payload: dict[str, Any]) -> dict[str, Any]:
        validated = _validate_event_fields(payload)
        event_id = f"evt-{uuid.uuid4().hex[:10]}"
        now = _utc_iso()

        invite_code = ""
        for _ in range(5):
            candidate = _generate_invite_code()
            try:
                self._table.put_item(
                    Item={
                        "PK": f"INVITE#{candidate}",
                        "SK": "METADATA",
                        "inviteCode": candidate,
                        "eventId": event_id,
                        "createdAt": now,
                    },
                    ConditionExpression="attribute_not_exists(PK)",
                )
                invite_code = candidate
                break
            except ClientError as exc:
                if exc.response["Error"]["Code"] != "ConditionalCheckFailedException":
                    raise
        if not invite_code:
            raise EventServiceError("Could not allocate a unique invite code.", 500)

        event_item = {
            "PK": f"EVENT#{event_id}",
            "SK": "METADATA",
            "eventId": event_id,
            "inviteCode": invite_code,
            "organizerId": user.user_id,
            "organizerName": user.display_name,
            "participantCount": 1,
            "createdAt": now,
            "updatedAt": now,
            **validated,
        }
        self._table.put_item(Item=event_item)

        self._table.put_item(
            Item={
                "PK": f"EVENT#{event_id}",
                "SK": f"PARTICIPANT#{user.user_id}",
                "eventId": event_id,
                "userId": user.user_id,
                "email": user.email,
                "displayName": user.display_name,
                "role": "organizer",
                "registrationStatus": "confirmed",
                "joinedAt": now,
            }
        )
        self._table.put_item(
            Item={
                "PK": f"USER#{user.user_id}",
                "SK": f"EVENT#{event_id}",
                "eventId": event_id,
                "role": "organizer",
                "joinedAt": now,
            }
        )
        return _clean_event_payload(event_item)

    def _get_event_item(self, event_id: str) -> dict[str, Any]:
        resp = self._table.get_item(Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"})
        item = resp.get("Item")
        if not item:
            raise EventServiceError("Exchange not found.", 404)
        return item

    def _get_participant_item(
        self, event_id: str, user_id: str
    ) -> dict[str, Any] | None:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"PARTICIPANT#{user_id}"}
        )
        return resp.get("Item")

    def _join_block_reason(
        self, event_item: dict[str, Any], user_id: str | None = None
    ) -> str | None:
        if user_id and self._get_participant_item(event_item["eventId"], user_id):
            return "You are already registered in this exchange."

        status = str(event_item.get("status", "upcoming")).lower()
        if status == "completed":
            return "This exchange has already been completed."
        if status == "closed":
            return "Registration is closed for this exchange."

        deadline_dt = _parse_iso_date(
            event_item["registrationDeadline"], "registrationDeadline"
        )
        if _utc_now() > deadline_dt:
            return "The registration deadline for this exchange has passed."

        if int(event_item.get("participantCount", 0)) >= int(
            event_item["participantLimit"]
        ):
            return "This exchange has reached its participant limit."

        return None

    def lookup_by_invite_code(
        self, code: str, user_id: str | None = None
    ) -> dict[str, Any]:
        normalized = code.strip().upper()
        if not normalized:
            raise EventServiceError("Invitation code is required.")

        invite_resp = self._table.get_item(
            Key={"PK": f"INVITE#{normalized}", "SK": "METADATA"}
        )
        invite_item = invite_resp.get("Item")
        if not invite_item:
            raise EventServiceError("No exchange found for that invitation code.", 404)

        event_item = self._get_event_item(invite_item["eventId"])
        block_reason = self._join_block_reason(event_item, user_id=user_id)
        return {
            "event": _clean_event_payload(event_item),
            "canJoin": block_reason is None,
            "joinBlockedReason": block_reason,
        }

    def join_exchange(
        self, user: RequestUser, invite_code: str, display_name: str | None = None
    ) -> dict[str, Any]:
        lookup = self.lookup_by_invite_code(invite_code, user_id=user.user_id)
        if not lookup["canJoin"]:
            reason = lookup["joinBlockedReason"] or "Cannot join this exchange."
            status = 409 if "already registered" in reason.lower() else 400
            raise EventServiceError(reason, status)

        event_id = lookup["event"]["eventId"]
        now = _utc_iso()
        resolved_name = (display_name or user.display_name).strip() or user.display_name

        try:
            self._table.put_item(
                Item={
                    "PK": f"EVENT#{event_id}",
                    "SK": f"PARTICIPANT#{user.user_id}",
                    "eventId": event_id,
                    "userId": user.user_id,
                    "email": user.email,
                    "displayName": resolved_name,
                    "role": "participant",
                    "registrationStatus": "confirmed",
                    "joinedAt": now,
                },
                ConditionExpression="attribute_not_exists(PK)",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise EventServiceError(
                    "You are already registered in this exchange.", 409
                ) from exc
            raise

        self._table.put_item(
            Item={
                "PK": f"USER#{user.user_id}",
                "SK": f"EVENT#{event_id}",
                "eventId": event_id,
                "role": "participant",
                "joinedAt": now,
            }
        )
        updated = self._table.update_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"},
            UpdateExpression="SET participantCount = if_not_exists(participantCount, :zero) + :inc, updatedAt = :now",
            ExpressionAttributeValues={":zero": 0, ":inc": 1, ":now": now},
            ReturnValues="ALL_NEW",
        )
        return _clean_event_payload(updated["Attributes"])

    def list_user_exchanges(self, user_id: str) -> dict[str, Any]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"USER#{user_id}")
            & Key("SK").begins_with("EVENT#")
        )
        items = resp.get("Items", [])

        exchanges: list[dict[str, Any]] = []
        for pointer in items:
            try:
                event_item = self._get_event_item(pointer["eventId"])
            except EventServiceError:
                continue
            cleaned = _clean_event_payload(event_item)
            cleaned["userRole"] = pointer.get("role", "participant")
            exchanges.append(cleaned)

        exchanges.sort(key=lambda item: item["eventDate"])

        notif_resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"USER#{user_id}")
            & Key("SK").begins_with("NOTIFICATION#")
        )
        notifications = [
            {
                "id": row.get("notificationId", row.get("SK", "")),
                "eventId": row.get("eventId", ""),
                "eventName": row.get("eventName", ""),
                "type": row.get("type", "info"),
                "message": row.get("message", ""),
                "timestamp": row.get("createdAt", ""),
            }
            for row in notif_resp.get("Items", [])
        ]
        notifications.sort(key=lambda n: n["timestamp"], reverse=True)

        return {
            "exchanges": exchanges,
            "notifications": notifications,
        }

    def _compute_anonymous_participation_stats(
        self, event_id: str, participants: list[dict[str, Any]]
    ) -> dict[str, Any]:
        """Compute strictly aggregate participation & fulfillment stats (zero assignment leakage)."""
        confirmed = sum(
            1 for p in participants if p["registrationStatus"] == "confirmed"
        )
        pending = sum(1 for p in participants if p["registrationStatus"] == "pending")
        withdrawn = sum(
            1 for p in participants if p["registrationStatus"] == "withdrawn"
        )
        active_ids = {
            p["participantId"]
            for p in participants
            if p["registrationStatus"] != "withdrawn"
        }

        wishlist_resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("WISHLIST#")
        )
        wishlist_completed = 0
        for wl in wishlist_resp.get("Items", []):
            owner_id = wl.get("ownerId")
            if owner_id not in active_ids:
                continue
            has_content = bool(
                wl.get("items")
                or wl.get("hobbies")
                or wl.get("interests")
                or wl.get("preferredBrands")
            )
            if has_content:
                wishlist_completed += 1

        assign_resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("ASSIGNMENT#")
        )
        gifts_purchased = 0
        gifts_shipped = 0
        gifts_delivered = 0
        active_assignments = 0
        for row in assign_resp.get("Items", []):
            if row.get("giverId") not in active_ids:
                continue
            active_assignments += 1
            status = str(row.get("giftDeliveryStatus", "")).strip().lower()
            if not status:
                status = "purchased" if bool(row.get("giftPurchased", False)) else "not_started"
            if status in {"purchased", "shipped", "delivered"}:
                gifts_purchased += 1
            if status in {"shipped", "delivered"}:
                gifts_shipped += 1
            if status == "delivered":
                gifts_delivered += 1

        active_count = len(active_ids)
        wishlist_pct = (
            round((wishlist_completed / active_count) * 100.0, 1)
            if active_count > 0
            else 0.0
        )
        fulfillment_pct = (
            round((gifts_purchased / active_assignments) * 100.0, 1)
            if active_assignments > 0
            else 0.0
        )

        return {
            "totalParticipants": len(participants),
            "activeParticipants": active_count,
            "confirmedCount": confirmed,
            "pendingCount": pending,
            "withdrawnCount": withdrawn,
            "wishlistCompletedCount": wishlist_completed,
            "wishlistCompletionPercent": wishlist_pct,
            "giftsPurchasedCount": gifts_purchased,
            "giftsShippedCount": gifts_shipped,
            "giftsDeliveredCount": gifts_delivered,
            "fulfillmentPercent": fulfillment_pct,
        }

    def get_exchange_detail(self, event_id: str, user_id: str) -> dict[str, Any]:
        event_item = self._get_event_item(event_id)
        if (
            event_item["organizerId"] != user_id
            and not self._get_participant_item(event_id, user_id)
        ):
            raise EventServiceError("You do not have access to this exchange.", 403)

        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"EVENT#{event_id}")
            & Key("SK").begins_with("PARTICIPANT#")
        )
        participants = [_clean_participant(row) for row in resp.get("Items", [])]
        participants.sort(key=lambda row: (row["role"] != "organizer", row["joinedAt"]))
        is_organizer = event_item["organizerId"] == user_id
        return {
            "event": _clean_event_payload(event_item),
            "participants": participants,
            "isOrganizer": is_organizer,
            "participationStats": (
                self._compute_anonymous_participation_stats(event_id, participants)
                if is_organizer
                else None
            ),
        }

    def update_exchange(
        self, event_id: str, user_id: str, payload: dict[str, Any]
    ) -> dict[str, Any]:
        existing = self._get_event_item(event_id)
        if existing["organizerId"] != user_id:
            raise EventServiceError("Only the organizer can update settings.", 403)

        validated = _validate_event_fields(payload, existing=existing)
        now = _utc_iso()
        updated_item = {**existing, **validated, "updatedAt": now}
        self._table.put_item(Item=updated_item)
        return _clean_event_payload(updated_item)

    def update_participant_status(
        self,
        event_id: str,
        organizer_id: str,
        target_user_id: str,
        registration_status: str,
    ) -> dict[str, Any]:
        event_item = self._get_event_item(event_id)
        if event_item["organizerId"] != organizer_id:
            raise EventServiceError("Only the organizer can manage participants.", 403)

        status = registration_status.strip().lower()
        if status not in VALID_REGISTRATION_STATUSES:
            raise EventServiceError(f"Invalid registration status: {status}.")

        participant = self._get_participant_item(event_id, target_user_id)
        if not participant:
            raise EventServiceError("Participant not found.", 404)

        participant["registrationStatus"] = status
        self._table.put_item(Item=participant)
        return _clean_participant(participant)

    def remove_participant(
        self, event_id: str, organizer_id: str, target_user_id: str
    ) -> dict[str, Any]:
        event_item = self._get_event_item(event_id)
        if event_item["organizerId"] != organizer_id:
            raise EventServiceError("Only the organizer can remove participants.", 403)

        if target_user_id == organizer_id:
            raise EventServiceError("The exchange organizer cannot be removed.", 400)

        if bool(event_item.get("drawCompleted", False)):
            raise EventServiceError(
                "Cannot remove a participant after the draw is completed; mark them as withdrawn to rebalance assignments.",
                409,
            )

        participant = self._get_participant_item(event_id, target_user_id)
        if not participant:
            raise EventServiceError("Participant not found.", 404)

        self._table.delete_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"PARTICIPANT#{target_user_id}"}
        )
        self._table.delete_item(
            Key={"PK": f"USER#{target_user_id}", "SK": f"EVENT#{event_id}"}
        )
        now = _utc_iso()
        new_count = max(1, int(event_item.get("participantCount", 1)) - 1)
        event_item["participantCount"] = new_count
        event_item["updatedAt"] = now
        self._table.put_item(Item=event_item)
        return {"removedUserId": target_user_id, "participantCount": new_count}
