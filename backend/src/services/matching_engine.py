"""Core Secret Santa matching engine using randomized bipartite graph matching with augmenting paths."""

import random
from typing import Any, Iterable

WITHDRAWN_STATUSES = {"withdrawn", "removed"}


class MatchingError(Exception):
    """Raised when no complete valid Secret Santa matching exists or validation fails."""


def build_prohibited_map(
    exclusions: Iterable[dict[str, Any]],
    previous_year_pairs: Iterable[dict[str, str]] = (),
    exclude_previous_year: bool = False,
) -> dict[str, set[str]]:
    """Build directional prohibited-recipient sets for each participant."""
    blocked: dict[str, set[str]] = {}

    def add_edge(src: str, dst: str) -> None:
        blocked.setdefault(src, set()).add(dst)

    for rule in exclusions:
        src = str(rule.get("sourceParticipantId", "")).strip()
        dst = str(rule.get("targetParticipantId", "")).strip()
        if not src or not dst:
            continue
        add_edge(src, dst)
        if str(rule.get("direction", "mutual")).lower() == "mutual":
            add_edge(dst, src)

    if exclude_previous_year:
        for pair in previous_year_pairs:
            giver = str(pair.get("giverId", "")).strip()
            recipient = str(pair.get("recipientId", "")).strip()
            if giver and recipient:
                add_edge(giver, recipient)

    return blocked


def filter_active_participants(
    participants: Iterable[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Exclude withdrawn or removed participants while preserving deterministic identity order."""
    active: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for participant in participants:
        pid = str(
            participant.get("userId") or participant.get("participantId") or ""
        ).strip()
        if not pid or pid in seen_ids:
            continue
        status = str(participant.get("registrationStatus", "confirmed")).strip().lower()
        if status in WITHDRAWN_STATUSES or participant.get("withdrawn") is True:
            continue
        seen_ids.add(pid)
        active.append(participant)
    return active


def _find_augmenting_path(
    giver: str,
    adjacency: dict[str, list[str]],
    visited_recipients: set[str],
    recipient_to_giver: dict[str, str],
) -> bool:
    """DFS search for an augmenting path in the bipartite giver->recipient graph."""
    for recipient in adjacency[giver]:
        if recipient in visited_recipients:
            continue
        visited_recipients.add(recipient)
        current_giver = recipient_to_giver.get(recipient)
        if current_giver is None or _find_augmenting_path(
            current_giver, adjacency, visited_recipients, recipient_to_giver
        ):
            recipient_to_giver[recipient] = giver
            return True
    return False


def validate_matching_result(
    active_ids: list[str],
    assignments: dict[str, str],
    blocked: dict[str, set[str]],
) -> None:
    """Verify every matching invariant before any assignment is persisted."""
    active_set = set(active_ids)
    if len(active_set) != len(active_ids):
        raise MatchingError("Duplicate active participant IDs detected.")

    if set(assignments.keys()) != active_set:
        raise MatchingError(
            "Invalid matching: not every active participant was assigned as a giver."
        )

    recipients = list(assignments.values())
    if len(set(recipients)) != len(active_ids) or set(recipients) != active_set:
        raise MatchingError(
            "Invalid matching: duplicate or missing gift recipients detected."
        )

    for giver, recipient in assignments.items():
        if giver == recipient:
            raise MatchingError(
                f"Invalid matching: self-assignment detected for {giver}."
            )
        if recipient in blocked.get(giver, set()):
            raise MatchingError(
                f"Invalid matching: prohibited pair {giver} -> {recipient} violated."
            )


def generate_secret_santa_matching(
    participants: Iterable[dict[str, Any]],
    exclusions: Iterable[dict[str, Any]] = (),
    previous_year_pairs: Iterable[dict[str, str]] = (),
    exclude_previous_year: bool = False,
    seed: int | None = None,
) -> dict[str, str]:
    """
    Generate a complete valid Secret Santa matching via randomized bipartite
    graph matching (Kuhn's augmenting-path algorithm).

    Returns a mapping of giver_id -> recipient_id.
    Raises MatchingError when fewer than 2 active participants exist or no complete
    valid matching is possible under the given restrictions.
    """
    active = filter_active_participants(participants)
    active_ids = [
        str(p.get("userId") or p.get("participantId")).strip() for p in active
    ]

    if len(active_ids) < 2:
        raise MatchingError(
            "At least 2 active (non-withdrawn) participants are required to generate a draw."
        )

    blocked = build_prohibited_map(
        exclusions=exclusions,
        previous_year_pairs=previous_year_pairs,
        exclude_previous_year=exclude_previous_year,
    )

    rng = random.Random(seed) if seed is not None else random.SystemRandom()

    adjacency: dict[str, list[str]] = {}
    for giver in active_ids:
        giver_blocked = blocked.get(giver, set())
        eligible = [
            target
            for target in active_ids
            if target != giver and target not in giver_blocked
        ]
        if not eligible:
            raise MatchingError(
                f"No complete valid matching exists: participant {giver} has no eligible recipients."
            )
        rng.shuffle(eligible)
        adjacency[giver] = eligible

    givers = list(active_ids)
    rng.shuffle(givers)

    recipient_to_giver: dict[str, str] = {}
    for giver in givers:
        visited: set[str] = set()
        if not _find_augmenting_path(giver, adjacency, visited, recipient_to_giver):
            raise MatchingError(
                "No complete valid Secret Santa matching exists under the current exclusions."
            )

    assignments = {
        giver: recipient for recipient, giver in recipient_to_giver.items()
    }
    validate_matching_result(active_ids, assignments, blocked)
    return assignments
