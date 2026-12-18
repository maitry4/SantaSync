from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.delivery_address import DeliveryAddress
from app.models.secret_santa import EventParticipant, ParticipantStatus, SecretSantaAssignment
from app.models.user import User, UserRole
from app.schemas.event import EventCreateRequest, RematchRequest, WishlistItemCreateRequest
from app.services import event_service
from app.services.auth_provider import AuthIdentity, DevAuthProvider
from app.services.matching_engine import MatchingError, rematch_secret_santa_assignments


def _create_user(name: str) -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"rematch-test-{uuid.uuid4()}",
            name=name,
            email=f"rematch-{uuid.uuid4()}@example.com",
            role=UserRole.USER.value,
        )
        db.add(user)
        db.flush()
        db.add(
            DeliveryAddress(
                user_id=user.id,
                recipient_name=name,
                address_line1="100 Rematch Lane, Bengaluru 560001",
                phone="+91 98765 55555",
            )
        )
        db.commit()
        db.refresh(user)
        return user


def _delete_users(*user_ids: uuid.UUID) -> None:
    with SessionLocal() as db:
        for uid in user_ids:
            user = db.get(User, uid)
            if user is not None:
                db.delete(user)
        db.commit()


def _auth_headers_for(user: User) -> dict[str, str]:
    settings = get_settings()
    provider = DevAuthProvider(secret=settings.DEV_AUTH_SECRET, expire_minutes=60)
    token = provider.issue_token(
        AuthIdentity(
            sub=user.cognito_sub or f"sub-{user.id}",
            email=user.email,
            name=user.name,
            email_verified=True,
        )
    )
    return {"Authorization": f"Bearer {token}"}


def test_unified_rematch_engine_minimizes_changes() -> None:
    # Initial 4-cycle: A -> B -> C -> D -> A
    prev = {"A": "B", "B": "C", "C": "D", "D": "A"}

    # 1. Withdrawal: D leaves -> A->B and B->C are preserved (2/3 preserved, only C->A changes)
    leave_res = rematch_secret_santa_assignments(
        current_active_ids=["A", "B", "C", "D"],
        target_active_ids=["A", "B", "C"],
        previous_assignments=prev,
    )
    assert leave_res.assignments["A"] == "B"
    assert leave_res.assignments["B"] == "C"
    assert leave_res.assignments["C"] == "A"
    assert leave_res.preserved_count == 2
    assert leave_res.changed_count == 1

    # 2. Joining: E joins -> 3 of 4 previous assignments are preserved!
    join_res = rematch_secret_santa_assignments(
        current_active_ids=["A", "B", "C", "D"],
        target_active_ids=["A", "B", "C", "D", "E"],
        previous_assignments=prev,
    )
    assert len(join_res.assignments) == 5
    assert len(set(join_res.assignments.values())) == 5
    assert all(g != r for g, r in join_res.assignments.items())
    assert join_res.preserved_count == 3
    assert join_res.changed_count == 2

    # 3. Simultaneous join (E) and leave (D) -> A->B and B->C preserved (2/4 preserved)
    both_res = rematch_secret_santa_assignments(
        current_active_ids=["A", "B", "C", "D"],
        target_active_ids=["A", "B", "C", "E"],
        previous_assignments=prev,
    )
    assert both_res.assignments["A"] == "B"
    assert both_res.assignments["B"] == "C"
    assert both_res.preserved_count == 2

    # 4. Impossible restrictions raise MatchingError
    with pytest.raises(MatchingError):
        rematch_secret_santa_assignments(
            current_active_ids=["A", "B", "C", "D"],
            target_active_ids=["A", "B", "C", "E"],
            previous_assignments=prev,
            restrictions={"E": {"A", "B", "C"}},
        )


def test_post_draw_joining_wishlist_restrictions_rematch_and_privacy() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    dana = _create_user("Dana")
    eve = _create_user("Eve LateJoiner")
    client = TestClient(app)

    try:
        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Post-Draw Join Event",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            for u in (bob, charlie, dana):
                event_service.join_event_by_code(db, u, ev.invite_code)
            event_service.run_event_draw(db, ev.id, host)

            initial_map = {
                u.id: event_service.get_my_assignment(db, ev.id, u.id).recipient_user_id
                for u in (host, bob, charlie, dana)
            }

        # Disabled by default -> Eve cannot join
        blocked_join = client.post(
            "/api/events/join",
            headers=_auth_headers_for(eve),
            json={"invite_code": ev.invite_code},
        )
        assert blocked_join.status_code == 400

        # Host enables post-draw joining
        enable_res = client.patch(
            f"/api/events/{ev.id}/post-draw-joining",
            headers=_auth_headers_for(host),
            json={"post_draw_joining_enabled": True},
        )
        assert enable_res.status_code == 200
        assert enable_res.json()["post_draw_joining_enabled"] is True

        # Eve joins -> status is pending_rematch
        join_res = client.post(
            "/api/events/join",
            headers=_auth_headers_for(eve),
            json={"invite_code": ev.invite_code},
        )
        assert join_res.status_code == 200
        assert join_res.json()["my_participant_status"] == "pending_rematch"

        # Before rematch, Eve cannot view any assignment
        pre_assign = client.get(
            f"/api/events/{ev.id}/my-assignment",
            headers=_auth_headers_for(eve),
        )
        assert pre_assign.status_code == 403

        # Eve submits wishlist and pairing restriction (exclude Bob) before finalizing
        wl_res = client.post(
            f"/api/events/{ev.id}/wishlist",
            headers=_auth_headers_for(eve),
            json={"item_name": "Ceramic Mug"},
        )
        assert wl_res.status_code == 201

        rest_res = client.post(
            f"/api/events/{ev.id}/restrictions",
            headers=_auth_headers_for(eve),
            json={"restricted_user_id": str(bob.id)},
        )
        assert rest_res.status_code == 201

        # Eve finalizes & triggers minimum-change rematch
        fin_res = client.post(
            f"/api/events/{ev.id}/post-draw-finalize",
            headers=_auth_headers_for(eve),
        )
        assert fin_res.status_code == 200
        fin_body = fin_res.json()
        assert fin_body["active_participant_count"] == 5
        assert fin_body["preserved_assignments_count"] == 3
        assert fin_body["updated_assignments_count"] == 2
        # Organizer/response never exposes assignment mappings
        assert "recipient_user_id" not in fin_body
        assert "assignments" not in fin_body

        # Verify all 5 participants have a valid 1-to-1 assignment and 3 of 4 were preserved
        with SessionLocal() as db:
            new_map = {
                u.id: event_service.get_my_assignment(db, ev.id, u.id).recipient_user_id
                for u in (host, bob, charlie, dana, eve)
            }
            assert len(set(new_map.values())) == 5
            assert all(g != r for g, r in new_map.items())
            assert new_map[eve.id] != bob.id
            preserved = sum(1 for uid, rec in initial_map.items() if new_map[uid] == rec)
            assert preserved == 3

            # Verify assignment history preserved (v1 is_current=False, v2 is_current=True)
            all_rows = db.scalars(
                select(SecretSantaAssignment).where(SecretSantaAssignment.event_id == ev.id)
            ).all()
            assert sum(1 for r in all_rows if r.version == 1 and not r.is_current) == 4
            assert sum(1 for r in all_rows if r.version == 2 and r.is_current) == 5

        # Completed event rejects further post-draw joining
        comp_res = client.post(f"/api/events/{ev.id}/complete", headers=_auth_headers_for(host))
        assert comp_res.status_code == 200

        frank = _create_user("Frank TooLate")
        try:
            comp_join = client.post(
                "/api/events/join",
                headers=_auth_headers_for(frank),
                json={"invite_code": ev.invite_code},
            )
            assert comp_join.status_code == 400
        finally:
            _delete_users(frank.id)
    finally:
        _delete_users(host.id, bob.id, charlie.id, dana.id, eve.id)


def test_combined_changes_impossible_rematch_rollback_and_withdrawal_privacy() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    dana = _create_user("Dana")
    eve = _create_user("Eve")
    frank = _create_user("Frank")
    client = TestClient(app)

    try:
        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Combined Rematch Event",
                    budget=Decimal("500.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            for u in (bob, charlie, dana):
                event_service.join_event_by_code(db, u, ev.invite_code)
            event_service.run_event_draw(db, ev.id, host)
            event_service.update_post_draw_joining(db, ev.id, True, host)

            before_map = {
                u.id: event_service.get_my_assignment(db, ev.id, u.id).recipient_user_id
                for u in (host, bob, charlie, dana)
            }

            # Eve joins post-draw and sets impossible restrictions (excludes Alice, Charlie, Dana; Bob is leaving)
            event_service.join_event_by_code(db, eve, ev.invite_code)
            for target in (host, charlie, dana):
                event_service.add_restriction(db, ev.id, eve.id, target.id)

            parts = event_service.list_event_participants(db, ev.id, host.id)
            bob_part = next(p for p in parts if p.user_id == bob.id)
            eve_part = next(p for p in parts if p.user_id == eve.id)

        # Simultaneous join (Eve) + withdraw (Bob) fails because Eve excluded everyone else -> old draw untouched!
        bad_rematch = client.post(
            f"/api/events/{ev.id}/rematch",
            headers=_auth_headers_for(host),
            json={"withdraw_participant_ids": [str(bob_part.id)], "include_pending": True},
        )
        assert bad_rematch.status_code == 400

        with SessionLocal() as db:
            still_map = {
                u.id: event_service.get_my_assignment(db, ev.id, u.id).recipient_user_id
                for u in (host, bob, charlie, dana)
            }
            assert still_map == before_map

            # Remove one restriction so Eve can gift Dana, and also let Frank join
            rests = event_service.list_my_restrictions(db, ev.id, eve.id)
            dana_rest = next(r for r in rests if r.restricted_user_id == dana.id)
            event_service.delete_restriction(db, ev.id, dana_rest.id, eve.id)
            event_service.join_event_by_code(db, frank, ev.invite_code)

        # Now combined rematch (Bob withdraws, Eve & Frank join) succeeds atomically!
        ok_rematch = client.post(
            f"/api/events/{ev.id}/rematch",
            headers=_auth_headers_for(host),
            json={"withdraw_participant_ids": [str(bob_part.id)], "include_pending": True},
        )
        assert ok_rematch.status_code == 200
        assert ok_rematch.json()["active_participant_count"] == 5

        # Withdrawn Bob loses access immediately
        bob_assign = client.get(
            f"/api/events/{ev.id}/my-assignment",
            headers=_auth_headers_for(bob),
        )
        assert bob_assign.status_code == 403

        # Charlie withdraws himself via /leave -> Dana, Eve, Frank, Alice remain (4 active)
        leave_res = client.post(f"/api/events/{ev.id}/leave", headers=_auth_headers_for(charlie))
        assert leave_res.status_code == 204

        charlie_assign = client.get(
            f"/api/events/{ev.id}/my-assignment",
            headers=_auth_headers_for(charlie),
        )
        assert charlie_assign.status_code == 403

        with SessionLocal() as db:
            active_now = {host, dana, eve, frank}
            final_map = {
                u.id: event_service.get_my_assignment(db, ev.id, u.id).recipient_user_id
                for u in active_now
            }
            assert set(final_map.values()) == {u.id for u in active_now}
            assert all(g != r for g, r in final_map.items())
    finally:
        _delete_users(host.id, bob.id, charlie.id, dana.id, eve.id, frank.id)


def test_concurrent_post_draw_join_and_withdrawal_serialization() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    dana = _create_user("Dana")
    eve = _create_user("Eve")

    try:
        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Concurrent Rematch Event",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            for u in (bob, charlie, dana):
                event_service.join_event_by_code(db, u, ev.invite_code)
            event_service.run_event_draw(db, ev.id, host)
            event_service.update_post_draw_joining(db, ev.id, True, host)
            event_service.join_event_by_code(db, eve, ev.invite_code)

        def _eve_finalize():
            with SessionLocal() as db:
                return event_service.finalize_post_draw_join(db, ev.id, eve.id)

        def _bob_leave():
            with SessionLocal() as db:
                event_service.leave_event(db, ev.id, bob.id)
                return "left"

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_eve_finalize)
            f2 = pool.submit(_bob_leave)
            f1.result()
            f2.result()

        with SessionLocal() as db:
            active_rows = db.scalars(
                select(EventParticipant).where(
                    EventParticipant.event_id == ev.id,
                    EventParticipant.status == ParticipantStatus.ACTIVE.value,
                )
            ).all()
            active_ids = {p.id for p in active_rows}
            assert len(active_ids) == 4  # Alice, Charlie, Dana, Eve

            current_assigns = db.scalars(
                select(SecretSantaAssignment).where(
                    SecretSantaAssignment.event_id == ev.id,
                    SecretSantaAssignment.is_current.is_(True),
                )
            ).all()
            assert {a.giver_participant_id for a in current_assigns} == active_ids
            assert {a.recipient_participant_id for a in current_assigns} == active_ids
            assert all(a.giver_participant_id != a.recipient_participant_id for a in current_assigns)
    finally:
        _delete_users(host.id, bob.id, charlie.id, dana.id, eve.id)
