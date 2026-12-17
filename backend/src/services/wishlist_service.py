"""Business logic, validation, and authorization for private SantaSync wishlists."""

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse
import uuid

from common.auth import RequestUser
from services.event_service import EventServiceError

VALID_GIFT_CATEGORIES = {
    "Electronics",
    "Books & Media",
    "Fashion & Accessories",
    "Home & Living",
    "Hobbies & Crafts",
    "Food & Beverages",
    "Experiences",
    "Other",
}


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_string_list(values: Any, field_name: str) -> list[str]:
    if values is None:
        return []
    if not isinstance(values, list):
        raise EventServiceError(f"{field_name} must be a list of text items.")
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in values:
        text = str(raw).strip()
        if text and text.lower() not in seen:
            cleaned.append(text)
            seen.add(text.lower())
    return cleaned


def _validate_product_link(link: str) -> str:
    trimmed = link.strip()
    if not trimmed:
        return ""
    parsed = urlparse(trimmed)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise EventServiceError(
            "Product link must be a valid http:// or https:// URL."
        )
    return trimmed


def _validate_item_payload(payload: dict[str, Any]) -> dict[str, Any]:
    gift_name = str(payload.get("giftName", "")).strip()
    if len(gift_name) < 2 or len(gift_name) > 120:
        raise EventServiceError(
            "Gift name must be between 2 and 120 characters."
        )

    category = str(payload.get("category", "Other")).strip() or "Other"
    if category not in VALID_GIFT_CATEGORIES:
        raise EventServiceError(f"Unsupported gift category: {category}.")

    try:
        estimated_price = float(payload.get("estimatedPrice", 0))
    except (TypeError, ValueError) as exc:
        raise EventServiceError("Estimated price must be a valid number.") from exc

    if estimated_price < 0 or estimated_price > 1_000_000:
        raise EventServiceError(
            "Estimated price must be between 0 and 1,000,000."
        )

    product_link = _validate_product_link(str(payload.get("productLink", "")))

    return {
        "giftName": gift_name,
        "category": category,
        "estimatedPrice": round(estimated_price, 2),
        "productLink": product_link,
    }


def _empty_wishlist(event_id: str, owner_id: str) -> dict[str, Any]:
    return {
        "eventId": event_id,
        "ownerId": owner_id,
        "hobbies": [],
        "interests": [],
        "preferredBrands": [],
        "dislikes": [],
        "items": [],
        "updatedAt": "",
    }


def _clean_wishlist_record(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "eventId": item["eventId"],
        "ownerId": item["ownerId"],
        "hobbies": list(item.get("hobbies", [])),
        "interests": list(item.get("interests", [])),
        "preferredBrands": list(item.get("preferredBrands", [])),
        "dislikes": list(item.get("dislikes", [])),
        "items": list(item.get("items", [])),
        "updatedAt": item.get("updatedAt", ""),
    }


class WishlistService:
    """Manages private wishlists with strict owner and assigned-giver authorization."""

    def __init__(self, table: Any) -> None:
        self._table = table

    def _ensure_event_member(self, event_id: str, user_id: str) -> dict[str, Any]:
        event_resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": "METADATA"}
        )
        event_item = event_resp.get("Item")
        if not event_item:
            raise EventServiceError("Exchange not found.", 404)

        participant_resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"PARTICIPANT#{user_id}"}
        )
        if not participant_resp.get("Item"):
            raise EventServiceError(
                "You must be a participant in this exchange.", 403
            )
        return event_item

    def _get_assignment_for_giver(
        self, event_id: str, giver_id: str
    ) -> dict[str, Any] | None:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"ASSIGNMENT#{giver_id}"}
        )
        return resp.get("Item")

    def get_my_assignment(self, event_id: str, caller: RequestUser) -> dict[str, Any]:
        """Return only the caller's own confidential assignment (never other users')."""
        event_item = self._ensure_event_member(event_id, caller.user_id)
        if bool(event_item.get("drawBlocked", False)):
            return {
                "assigned": False,
                "drawBlocked": True,
                "drawBlockedReason": event_item.get(
                    "drawBlockedReason",
                    "Draw is currently paused pending organizer intervention.",
                ),
                "assignment": None,
            }
        assignment = self._get_assignment_for_giver(event_id, caller.user_id)
        if not assignment:
            return {"assigned": False, "drawBlocked": False, "assignment": None}
        recipient_id = assignment["recipientId"]
        assigned_at = assignment.get("assignedAt", "")
        return {
            "assigned": True,
            "drawBlocked": False,
            "assignment": {
                "eventId": event_id,
                "giverId": assignment["giverId"],
                "recipientId": recipient_id,
                "recipientName": assignment.get("recipientName", "Assigned Recipient"),
                "assignedAt": assigned_at,
                "giftPurchased": bool(assignment.get("giftPurchased", False)),
                "assignmentVersion": f"{recipient_id}:{assigned_at}",
            },
        }

    def get_my_reveal(self, event_id: str, caller: RequestUser) -> dict[str, Any]:
        """
        Return the authenticated caller's private reveal payload:
        - Never returns who is giving a gift to the caller.
        - Never returns any other participant's assignment.
        - Blocks active use if the draw is marked drawBlocked pending intervention.
        - Includes event budget/date and the assigned recipient's authorized wishlist.
        """
        event_item = self._ensure_event_member(event_id, caller.user_id)
        draw_blocked = bool(event_item.get("drawBlocked", False))
        draw_blocked_reason = str(event_item.get("drawBlockedReason", ""))
        event_summary = {
            "eventId": event_item["eventId"],
            "name": event_item["name"],
            "eventDate": event_item["eventDate"],
            "minBudget": int(event_item["minBudget"]),
            "maxBudget": int(event_item["maxBudget"]),
            "currency": event_item.get("currency", "INR"),
            "status": event_item.get("status", "upcoming"),
            "drawBlocked": draw_blocked,
            "drawBlockedReason": draw_blocked_reason,
        }

        if draw_blocked:
            return {
                "assigned": False,
                "drawBlocked": True,
                "drawBlockedReason": draw_blocked_reason
                or "This exchange's draw is paused pending organizer intervention.",
                "event": event_summary,
                "assignment": None,
                "recipientWishlist": None,
            }

        assignment = self._get_assignment_for_giver(event_id, caller.user_id)
        if not assignment:
            return {
                "assigned": False,
                "drawBlocked": False,
                "drawBlockedReason": "",
                "event": event_summary,
                "assignment": None,
                "recipientWishlist": None,
            }

        recipient_id = assignment["recipientId"]
        assigned_at = assignment.get("assignedAt", "")
        wishlist_resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"WISHLIST#{recipient_id}"}
        )
        wishlist_record = wishlist_resp.get("Item")
        recipient_wishlist = (
            _clean_wishlist_record(wishlist_record)
            if wishlist_record
            else _empty_wishlist(event_id, recipient_id)
        )

        return {
            "assigned": True,
            "drawBlocked": False,
            "drawBlockedReason": "",
            "event": event_summary,
            "assignment": {
                "eventId": event_id,
                "recipientId": recipient_id,
                "recipientName": assignment.get("recipientName", "Assigned Recipient"),
                "assignedAt": assigned_at,
                "giftPurchased": bool(assignment.get("giftPurchased", False)),
                "assignmentVersion": f"{recipient_id}:{assigned_at}",
            },
            "recipientWishlist": recipient_wishlist,
        }

    def mark_gift_purchased(
        self, event_id: str, caller: RequestUser, purchased: bool
    ) -> dict[str, Any]:
        """Allow an active giver to mark whether they purchased a gift for their current match."""
        event_item = self._ensure_event_member(event_id, caller.user_id)
        if bool(event_item.get("drawBlocked", False)):
            raise EventServiceError(
                "Draw is paused pending organizer intervention.", 409
            )

        assignment = self._get_assignment_for_giver(event_id, caller.user_id)
        if not assignment:
            raise EventServiceError(
                "You do not have an active assignment in this exchange.", 404
            )

        now = _utc_iso()
        assignment["giftPurchased"] = bool(purchased)
        assignment["giftPurchasedAt"] = now
        self._table.put_item(Item=assignment)
        return {
            "eventId": event_id,
            "giftPurchased": bool(purchased),
            "giftPurchasedAt": now,
        }

    def forbid_all_assignments_access(
        self, event_id: str, caller: RequestUser
    ) -> None:
        """Organizers and participants are explicitly barred from viewing all assignments."""
        self._ensure_event_member(event_id, caller.user_id)
        raise EventServiceError(
            "Organizers and participants cannot access confidential assignments.",
            403,
        )

    def get_wishlist(
        self, event_id: str, owner_id: str, caller: RequestUser
    ) -> dict[str, Any]:
        """Fetch wishlist only if caller is the owner or the owner's assigned giver."""
        event_item = self._ensure_event_member(event_id, caller.user_id)

        is_owner = caller.user_id == owner_id
        is_assigned_giver = False
        if not is_owner:
            if bool(event_item.get("drawBlocked", False)):
                raise EventServiceError(
                    "Draw is currently paused pending organizer intervention.", 403
                )
            assignment = self._get_assignment_for_giver(event_id, caller.user_id)
            is_assigned_giver = bool(
                assignment and assignment.get("recipientId") == owner_id
            )

        if not is_owner and not is_assigned_giver:
            raise EventServiceError(
                "Forbidden: wishlists are private to their owner and assigned giver.",
                403,
            )

        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"WISHLIST#{owner_id}"}
        )
        record = resp.get("Item")
        if not record:
            return _empty_wishlist(event_id, owner_id)
        return _clean_wishlist_record(record)

    def _load_or_init_owner_wishlist(
        self, event_id: str, owner_id: str
    ) -> dict[str, Any]:
        resp = self._table.get_item(
            Key={"PK": f"EVENT#{event_id}", "SK": f"WISHLIST#{owner_id}"}
        )
        record = resp.get("Item")
        if record:
            return record
        return {
            "PK": f"EVENT#{event_id}",
            "SK": f"WISHLIST#{owner_id}",
            **_empty_wishlist(event_id, owner_id),
        }

    def update_preferences(
        self,
        event_id: str,
        owner_id: str,
        caller: RequestUser,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        self._ensure_event_member(event_id, caller.user_id)
        if caller.user_id != owner_id:
            raise EventServiceError(
                "Only the wishlist owner can edit their preferences.", 403
            )

        record = self._load_or_init_owner_wishlist(event_id, owner_id)
        record["hobbies"] = _clean_string_list(payload.get("hobbies"), "hobbies")
        record["interests"] = _clean_string_list(payload.get("interests"), "interests")
        record["preferredBrands"] = _clean_string_list(
            payload.get("preferredBrands"), "preferredBrands"
        )
        record["dislikes"] = _clean_string_list(payload.get("dislikes"), "dislikes")
        record["updatedAt"] = _utc_iso()
        self._table.put_item(Item=record)
        return _clean_wishlist_record(record)

    def add_item(
        self,
        event_id: str,
        owner_id: str,
        caller: RequestUser,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        self._ensure_event_member(event_id, caller.user_id)
        if caller.user_id != owner_id:
            raise EventServiceError(
                "Only the wishlist owner can add gift items.", 403
            )

        validated = _validate_item_payload(payload)
        record = self._load_or_init_owner_wishlist(event_id, owner_id)
        now = _utc_iso()
        new_item = {
            "itemId": f"witem-{uuid.uuid4().hex[:10]}",
            **validated,
            "createdAt": now,
            "updatedAt": now,
        }
        items = list(record.get("items", []))
        items.append(new_item)
        record["items"] = items
        record["updatedAt"] = now
        self._table.put_item(Item=record)
        return _clean_wishlist_record(record)

    def update_item(
        self,
        event_id: str,
        owner_id: str,
        item_id: str,
        caller: RequestUser,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        self._ensure_event_member(event_id, caller.user_id)
        if caller.user_id != owner_id:
            raise EventServiceError(
                "Only the wishlist owner can edit gift items.", 403
            )

        validated = _validate_item_payload(payload)
        record = self._load_or_init_owner_wishlist(event_id, owner_id)
        items = list(record.get("items", []))
        now = _utc_iso()
        found = False
        for idx, existing in enumerate(items):
            if existing.get("itemId") == item_id:
                items[idx] = {
                    **existing,
                    **validated,
                    "updatedAt": now,
                }
                found = True
                break
        if not found:
            raise EventServiceError("Wishlist item not found.", 404)

        record["items"] = items
        record["updatedAt"] = now
        self._table.put_item(Item=record)
        return _clean_wishlist_record(record)

    def delete_item(
        self,
        event_id: str,
        owner_id: str,
        item_id: str,
        caller: RequestUser,
    ) -> dict[str, Any]:
        self._ensure_event_member(event_id, caller.user_id)
        if caller.user_id != owner_id:
            raise EventServiceError(
                "Only the wishlist owner can delete gift items.", 403
            )

        record = self._load_or_init_owner_wishlist(event_id, owner_id)
        items = list(record.get("items", []))
        filtered = [item for item in items if item.get("itemId") != item_id]
        if len(filtered) == len(items):
            raise EventServiceError("Wishlist item not found.", 404)

        record["items"] = filtered
        record["updatedAt"] = _utc_iso()
        self._table.put_item(Item=record)
        return _clean_wishlist_record(record)
