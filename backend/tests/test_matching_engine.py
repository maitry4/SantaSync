import random
import pytest

from app.services.matching_engine import MatchingError, generate_secret_santa_assignments


def _assert_valid_matching(participants: list[str], restrictions: dict[str, set[str]], assignments: dict[str, str]) -> None:
    assert set(assignments.keys()) == set(participants)
    assert set(assignments.values()) == set(participants)
    for giver, recipient in assignments.items():
        assert giver != recipient
        assert recipient not in restrictions.get(giver, set())


def test_matching_3_participants() -> None:
    participants = ["alice", "bob", "charlie"]
    assignments = generate_secret_santa_assignments(participants, rng=random.Random(42))
    _assert_valid_matching(participants, {}, assignments)


def test_matching_4_participants() -> None:
    participants = ["alice", "bob", "charlie", "dana"]
    assignments = generate_secret_santa_assignments(participants, rng=random.Random(7))
    _assert_valid_matching(participants, {}, assignments)


def test_matching_10_participants_with_multiple_restrictions() -> None:
    participants = [f"user_{i}" for i in range(10)]
    restrictions = {
        "user_0": {"user_1", "user_2", "user_3"},
        "user_1": {"user_0", "user_4"},
        "user_2": {"user_5", "user_6"},
        "user_7": {"user_8", "user_9"},
        "user_9": {"user_0"},
    }
    assignments = generate_secret_santa_assignments(participants, restrictions, rng=random.Random(123))
    _assert_valid_matching(participants, restrictions, assignments)


def test_matching_requires_at_least_3_participants() -> None:
    with pytest.raises(MatchingError, match="At least 3 participants"):
        generate_secret_santa_assignments(["alice", "bob"])


def test_matching_participant_with_no_possible_recipient() -> None:
    participants = ["alice", "bob", "charlie"]
    restrictions = {
        "alice": {"bob", "charlie"},
    }
    with pytest.raises(MatchingError, match="no eligible recipients"):
        generate_secret_santa_assignments(participants, restrictions)


def test_matching_impossible_combination_hall_violation() -> None:
    # 4 participants: alice and bob can only give to charlie, so both need charlie -> impossible
    participants = ["alice", "bob", "charlie", "dana"]
    restrictions = {
        "alice": {"bob", "dana"},
        "bob": {"alice", "dana"},
    }
    with pytest.raises(MatchingError, match="impossible"):
        generate_secret_santa_assignments(participants, restrictions)
