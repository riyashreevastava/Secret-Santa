"""Core Secret Santa matching engine using randomized bipartite graph matching with augmenting paths."""

from collections import deque
import random
from typing import Any, Iterable

WITHDRAWN_STATUSES = {"withdrawn", "removed"}
PURCHASED_BREAK_PENALTY = 1000
UNPURCHASED_CHANGE_COST = 1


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


def _min_cost_perfect_bipartite_matching(
    active_ids: list[str],
    previous_assignments: dict[str, str],
    purchased_givers: set[str],
    blocked: dict[str, set[str]],
) -> dict[str, str]:
    """
    Find a minimum-cost complete valid matching using Successive Shortest Augmenting Path (SPFA).

    Costs:
    - Keeping previous_assignments[giver] == recipient: 0
    - Changing a giver who marked giftPurchased=True (and whose prior recipient is still active): 1000
    - Changing an unpurchased assignment (or reassigning a giver whose prior recipient withdrew): 1
    """
    n = len(active_ids)
    active_set = set(active_ids)
    source = 0
    sink = 2 * n + 1
    num_nodes = sink + 1

    # Graph adjacency list: [to, rev_idx, cap, cost]
    graph: list[list[list[int]]] = [[] for _ in range(num_nodes)]

    def add_edge(u: int, v: int, cap: int, cost: int) -> None:
        fwd = [v, len(graph[v]), cap, cost]
        rev = [u, len(graph[u]), 0, -cost]
        graph[u].append(fwd)
        graph[v].append(rev)

    for i in range(n):
        add_edge(source, 1 + i, 1, 0)
        add_edge(1 + n + i, sink, 1, 0)

    for i, giver in enumerate(active_ids):
        giver_blocked = blocked.get(giver, set())
        prev_recipient = previous_assignments.get(giver)
        prior_still_active = prev_recipient in active_set
        has_purchased_prior = giver in purchased_givers and prior_still_active

        for j, recipient in enumerate(active_ids):
            if giver == recipient or recipient in giver_blocked:
                continue
            if prev_recipient == recipient:
                cost = 0
            elif has_purchased_prior:
                cost = PURCHASED_BREAK_PENALTY
            else:
                cost = UNPURCHASED_CHANGE_COST
            add_edge(1 + i, 1 + n + j, 1, cost)

    inf = 10**12
    total_flow = 0

    while total_flow < n:
        dist = [inf] * num_nodes
        parent_node = [-1] * num_nodes
        parent_edge = [-1] * num_nodes
        in_queue = [False] * num_nodes

        dist[source] = 0
        queue: deque[int] = deque([source])
        in_queue[source] = True

        while queue:
            u = queue.popleft()
            in_queue[u] = False
            for edge_idx, edge in enumerate(graph[u]):
                v, _, cap, cost = edge
                if cap > 0 and dist[u] + cost < dist[v]:
                    dist[v] = dist[u] + cost
                    parent_node[v] = u
                    parent_edge[v] = edge_idx
                    if not in_queue[v]:
                        queue.append(v)
                        in_queue[v] = True

        if dist[sink] >= inf:
            raise MatchingError(
                "No complete valid reassignment exists under the current restrictions."
            )

        # Push 1 unit along the shortest augmenting path
        curr = sink
        while curr != source:
            p = parent_node[curr]
            e_idx = parent_edge[curr]
            edge = graph[p][e_idx]
            edge[2] -= 1
            graph[curr][edge[1]][2] += 1
            curr = p
        total_flow += 1

    assignments: dict[str, str] = {}
    for i, giver in enumerate(active_ids):
        u = 1 + i
        for edge in graph[u]:
            v, _, cap, _ = edge
            if 1 + n <= v <= 2 * n and cap == 0:
                assignments[giver] = active_ids[v - (1 + n)]
                break

    validate_matching_result(active_ids, assignments, blocked)
    return assignments


def _try_direct_reassignment(
    active_ids: list[str],
    previous_assignments: dict[str, str],
    blocked: dict[str, set[str]],
) -> dict[str, str] | None:
    """
    Attempt direct chain closure for withdrawn participants without disturbing other matches.

    For any active giver whose previous recipient withdrew, follow the previous assignment
    chain until reaching an active recipient. Valid only if every active participant still
    gives and receives once with no self-assignment or restricted pairs.
    """
    active_set = set(active_ids)
    candidate: dict[str, str] = {}

    for giver in active_ids:
        target = previous_assignments.get(giver)
        visited: set[str] = set()
        while target is not None and target not in active_set:
            if target in visited:
                return None
            visited.add(target)
            target = previous_assignments.get(target)
        if not target or target not in active_set:
            return None
        candidate[giver] = target

    try:
        validate_matching_result(active_ids, candidate, blocked)
        return candidate
    except MatchingError:
        return None


def rebalance_matching_after_dropout(
    active_participants: Iterable[dict[str, Any]],
    previous_assignments: dict[str, str],
    purchased_givers: set[str] | None = None,
    exclusions: Iterable[dict[str, Any]] = (),
    previous_year_pairs: Iterable[dict[str, str]] = (),
    exclude_previous_year: bool = False,
) -> dict[str, Any]:
    """
    Rebalance Secret Santa assignments after one or more participants withdraw:
    1. Try direct reassignment (preserving all unrelated matches).
    2. Fall back to minimum-cost bipartite matching (preserving purchased-gift matches).
    3. Raise MatchingError if no complete valid matching exists.
    """
    active = filter_active_participants(active_participants)
    active_ids = [
        str(p.get("userId") or p.get("participantId")).strip() for p in active
    ]

    if len(active_ids) < 2:
        raise MatchingError(
            "At least 2 active participants are required for Secret Santa reassignment."
        )

    blocked = build_prohibited_map(
        exclusions=exclusions,
        previous_year_pairs=previous_year_pairs,
        exclude_previous_year=exclude_previous_year,
    )
    purchased = set(purchased_givers or set())
    active_set = set(active_ids)

    direct = _try_direct_reassignment(active_ids, previous_assignments, blocked)
    if direct is not None:
        strategy = "direct"
        assignments = direct
    else:
        strategy = "min_cost_matching"
        assignments = _min_cost_perfect_bipartite_matching(
            active_ids=active_ids,
            previous_assignments=previous_assignments,
            purchased_givers=purchased,
            blocked=blocked,
        )

    changed_givers = [
        giver
        for giver in active_ids
        if previous_assignments.get(giver) != assignments[giver]
    ]
    unchanged_count = len(active_ids) - len(changed_givers)
    changed_count = len(changed_givers)
    preservation_percent = round((unchanged_count / len(active_ids)) * 100.0, 1)

    purchased_preserved_count = sum(
        1
        for giver in active_ids
        if giver in purchased and previous_assignments.get(giver) == assignments[giver]
    )
    purchased_changed_count = sum(
        1
        for giver in active_ids
        if giver in purchased
        and previous_assignments.get(giver) in active_set
        and previous_assignments.get(giver) != assignments[giver]
    )

    return {
        "assignments": assignments,
        "strategy": strategy,
        "totalActiveParticipants": len(active_ids),
        "unchangedAssignmentsCount": unchanged_count,
        "changedAssignmentsCount": changed_count,
        "changedGivers": changed_givers,
        "assignmentPreservationPercent": preservation_percent,
        "purchasedGiftsPreservedCount": purchased_preserved_count,
        "purchasedGiftsChangedCount": purchased_changed_count,
    }
