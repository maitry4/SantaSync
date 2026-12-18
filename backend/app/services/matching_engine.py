from collections import deque
from collections.abc import Hashable, Mapping, Sequence
from dataclasses import dataclass
import random
import secrets
from typing import TypeVar

T = TypeVar("T", bound=Hashable)


class MatchingError(ValueError):
    """Raised when a valid Secret Santa assignment cannot be generated."""


@dataclass(frozen=True)
class RematchResult:
    assignments: dict
    preserved_count: int
    changed_count: int


def generate_secret_santa_assignments(
    participant_ids: Sequence[T],
    restrictions: Mapping[T, set[T]] | None = None,
    rng: random.Random | None = None,
) -> dict[T, T]:
    """Generate a randomized valid derangement respecting all pairing restrictions.

    Uses randomized backtracking with Minimum Remaining Values (MRV) and forward
    checking so that every participant gives to and receives from exactly one
    other participant, nobody gets themselves, and all restrictions are honored.
    """
    unique_participants = list(dict.fromkeys(participant_ids))
    if len(unique_participants) != len(participant_ids):
        raise MatchingError("Duplicate participants detected in event.")

    if len(unique_participants) < 3:
        raise MatchingError("At least 3 participants are required to start the Secret Santa draw.")

    restriction_map = restrictions or {}
    rand = rng or secrets.SystemRandom()

    allowed: dict[T, list[T]] = {}
    reachable_recipients: set[T] = set()

    for giver in unique_participants:
        blocked = set(restriction_map.get(giver, set()))
        blocked.add(giver)
        candidates = [p for p in unique_participants if p not in blocked]
        if not candidates:
            raise MatchingError(
                "A valid draw is impossible because a participant has no eligible recipients "
                "under the current pairing restrictions. Please adjust restrictions and try again."
            )
        rand.shuffle(candidates)
        allowed[giver] = candidates
        reachable_recipients.update(candidates)

    if len(reachable_recipients) < len(unique_participants):
        raise MatchingError(
            "A valid draw is impossible because one or more participants cannot be assigned "
            "as a recipient under the current pairing restrictions. Please adjust restrictions and try again."
        )

    assignments: dict[T, T] = {}
    used_recipients: set[T] = set()
    unassigned: set[T] = set(unique_participants)

    def _select_next_giver() -> T:
        # MRV: pick unassigned giver with fewest remaining valid recipients (random tie-break)
        best_giver: T | None = None
        best_count = len(unique_participants) + 1
        ties: list[T] = []
        for g in unassigned:
            count = sum(1 for r in allowed[g] if r not in used_recipients)
            if count < best_count:
                best_count = count
                ties = [g]
            elif count == best_count:
                ties.append(g)
        best_giver = rand.choice(ties)
        return best_giver

    def _backtrack() -> bool:
        if not unassigned:
            return True

        giver = _select_next_giver()
        candidates = [r for r in allowed[giver] if r not in used_recipients]
        if not candidates:
            return False

        unassigned.remove(giver)
        for recipient in candidates:
            used_recipients.add(recipient)

            # Forward check: ensure no remaining unassigned giver has 0 available recipients
            forward_ok = True
            for other in unassigned:
                if not any(r not in used_recipients for r in allowed[other]):
                    forward_ok = False
                    break

            if forward_ok:
                assignments[giver] = recipient
                if _backtrack():
                    return True
                del assignments[giver]

            used_recipients.remove(recipient)

        unassigned.add(giver)
        return False

    if not _backtrack():
        raise MatchingError(
            "The current pairing restrictions make a valid Secret Santa draw impossible. "
            "Please ask participants to adjust their restrictions and try again."
        )

    return assignments


def rematch_secret_santa_assignments(
    current_active_ids: Sequence[T],  # noqa: ARG001 - kept for explicit service contract
    target_active_ids: Sequence[T],
    previous_assignments: Mapping[T, T],
    restrictions: Mapping[T, set[T]] | None = None,
    rng: random.Random | None = None,
) -> RematchResult:
    """Compute a valid minimum-change matching for a changed participant set.

    Uses Minimum-Cost Maximum-Flow (SPFA) on a bipartite graph:
    - Cost 0 for preserving an existing valid assignment (previous_assignments[g] == r)
    - Cost 1 for any other valid assignment (g != r and r not in restrictions[g])
    Guarantees every participant gives once, receives once, never draws themselves,
    respects all restrictions, and minimizes changes to previous valid assignments.
    """
    unique_targets = list(dict.fromkeys(target_active_ids))
    if len(unique_targets) != len(target_active_ids):
        raise MatchingError("Duplicate participants detected in target participant set.")

    n = len(unique_targets)
    if n < 3:
        raise MatchingError("At least 3 active participants are required for a valid Secret Santa matching.")

    restriction_map = restrictions or {}
    rand = rng or secrets.SystemRandom()

    # Build flow network:
    # 0 = source, 1..n = givers, n+1..2n = recipients, 2n+1 = sink
    source = 0
    sink = 2 * n + 1
    num_nodes = sink + 1
    adj: list[list[list[int]]] = [[] for _ in range(num_nodes)]

    def _add_edge(u: int, v: int, cap: int, cost: int) -> None:
        fwd = [v, cap, cost, len(adj[v])]
        rev = [u, 0, -cost, len(adj[u])]
        adj[u].append(fwd)
        adj[v].append(rev)

    for i in range(n):
        _add_edge(source, 1 + i, 1, 0)
        _add_edge(n + 1 + i, sink, 1, 0)

    for i, giver in enumerate(unique_targets):
        blocked = set(restriction_map.get(giver, set()))
        blocked.add(giver)
        prev_recipient = previous_assignments.get(giver)

        candidate_indices = [j for j, rec in enumerate(unique_targets) if rec not in blocked]
        if not candidate_indices:
            raise MatchingError(
                "A valid rematch is impossible because a participant has no eligible recipients "
                "under the current pairing restrictions."
            )

        # Put preserved edge first (cost 0), shuffle remaining edges (cost 1)
        preserved_idx = [j for j in candidate_indices if unique_targets[j] == prev_recipient]
        other_idx = [j for j in candidate_indices if unique_targets[j] != prev_recipient]
        rand.shuffle(other_idx)

        for j in preserved_idx:
            _add_edge(1 + i, n + 1 + j, 1, 0)
        for j in other_idx:
            _add_edge(1 + i, n + 1 + j, 1, 1)

    # Min-Cost Max-Flow via SPFA
    inf = 10**9
    total_flow = 0
    while total_flow < n:
        dist = [inf] * num_nodes
        parent_node = [-1] * num_nodes
        parent_edge = [-1] * num_nodes
        in_queue = [False] * num_nodes

        dist[source] = 0
        q: deque[int] = deque([source])
        in_queue[source] = True

        while q:
            u = q.popleft()
            in_queue[u] = False
            for edge_idx, edge in enumerate(adj[u]):
                v, cap, cost, _ = edge
                if cap > 0 and dist[u] + cost < dist[v]:
                    dist[v] = dist[u] + cost
                    parent_node[v] = u
                    parent_edge[v] = edge_idx
                    if not in_queue[v]:
                        q.append(v)
                        in_queue[v] = True

        if dist[sink] == inf:
            break

        # Augment 1 unit of flow along shortest path
        curr = sink
        while curr != source:
            p = parent_node[curr]
            e_idx = parent_edge[curr]
            edge = adj[p][e_idx]
            rev_idx = edge[3]
            edge[1] -= 1
            adj[curr][rev_idx][1] += 1
            curr = p
        total_flow += 1

    if total_flow < n:
        raise MatchingError(
            "A valid rematch is impossible under the current pairing restrictions. "
            "The previous draw has been kept unchanged."
        )

    new_assignments: dict[T, T] = {}
    preserved_count = 0
    for i, giver in enumerate(unique_targets):
        for edge in adj[1 + i]:
            v, cap, _cost, _rev = edge
            if n + 1 <= v <= 2 * n and cap == 0:
                recipient = unique_targets[v - (n + 1)]
                new_assignments[giver] = recipient
                if previous_assignments.get(giver) == recipient:
                    preserved_count += 1
                break

    if len(new_assignments) != n or len(set(new_assignments.values())) != n:
        raise MatchingError("Failed to construct a complete 1-to-1 Secret Santa rematch.")

    changed_count = n - preserved_count
    return RematchResult(
        assignments=new_assignments,
        preserved_count=preserved_count,
        changed_count=changed_count,
    )
