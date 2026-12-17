from collections.abc import Hashable, Mapping, Sequence
import random
import secrets
from typing import TypeVar

T = TypeVar("T", bound=Hashable)


class MatchingError(ValueError):
    """Raised when a valid Secret Santa assignment cannot be generated."""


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
