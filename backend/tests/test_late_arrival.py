from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
import uuid

from fastapi import HTTPException
import pytest

from app.db.session import SessionLocal
from app.models.delivery_address import DeliveryAddress
from app.models.secret_santa import EventStatus, SecretSantaEvent
from app.models.user import User, UserRole
from app.schemas.event import EventCreateRequest, WishlistItemCreateRequest
from app.services import event_service


def _create_user(name: str) -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"arrival-test-{uuid.uuid4()}",
            name=name,
            email=f"arrival-{uuid.uuid4()}@example.com",
            role=UserRole.USER.value,
        )
        db.add(user)
        db.flush()
        db.add(
            DeliveryAddress(
                user_id=user.id,
                recipient_name=name,
                address_line1="456 Winter Lane, Bengaluru",
                phone="+91 98765 00002",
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


def test_late_arrival_lifecycle_permissions_and_matching() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    late_user = _create_user("Dana Late")
    too_late_user = _create_user("Eve TooLate")

    try:
        with SessionLocal() as db:
            original_deadline = date.today() + timedelta(days=1)
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Late Arrival Test Event",
                    description="Testing late participant arrival",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=original_deadline,
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            assert ev.late_joining_enabled is False

            # Normal joining before deadline works (joined_late=False)
            event_service.join_event_by_code(db, bob, ev.invite_code)
            event_service.join_event_by_code(db, charlie, ev.invite_code)

            # Host cannot join twice
            with pytest.raises(HTTPException) as host_dup_exc:
                event_service.join_event_by_code(db, host, ev.invite_code)
            assert host_dup_exc.value.status_code == 409

            # Simulate deadline having passed
            past_deadline = date.today() - timedelta(days=1)
            ev_row = db.get(SecretSantaEvent, ev.id)
            assert ev_row is not None
            ev_row.joining_deadline = past_deadline
            db.commit()

            # Joining after deadline fails when late_joining_enabled is False
            preview_disabled = event_service.get_invite_preview(db, ev.invite_code, late_user)
            assert preview_disabled.can_join is False
            with pytest.raises(HTTPException) as closed_exc:
                event_service.join_event_by_code(db, late_user, ev.invite_code)
            assert closed_exc.value.status_code == 400

            # Non-organizer cannot enable late joining
            with pytest.raises(HTTPException) as non_host_exc:
                event_service.update_late_joining(db, ev.id, True, bob)
            assert non_host_exc.value.status_code == 403

            # Organizer enables late joining; original deadline must remain unchanged
            updated_ev = event_service.update_late_joining(db, ev.id, True, host)
            assert updated_ev.late_joining_enabled is True
            assert updated_ev.joining_deadline == past_deadline

            # Late participant can now preview & join
            preview_enabled = event_service.get_invite_preview(db, ev.invite_code, late_user)
            assert preview_enabled.can_join is True
            event_service.join_event_by_code(db, late_user, ev.invite_code)

            # Duplicate participation is prevented for late participant
            with pytest.raises(HTTPException) as late_dup_exc:
                event_service.join_event_by_code(db, late_user, ev.invite_code)
            assert late_dup_exc.value.status_code == 409

            # Verify joined_late flag on participants
            parts = event_service.list_event_participants(db, ev.id, host.id)
            part_map = {p.user_id: p for p in parts}
            assert part_map[bob.id].joined_late is False
            assert part_map[charlie.id].joined_late is False
            assert part_map[late_user.id].joined_late is True

            # Late participant can add wishlist & pairing restriction
            event_service.add_wishlist_item(
                db, ev.id, late_user.id, WishlistItemCreateRequest(item_name="Late Mug")
            )
            event_service.add_restriction(db, ev.id, late_user.id, bob.id)

            # Organizer disables late joining again; too_late_user is blocked
            disabled_ev = event_service.update_late_joining(db, ev.id, False, host)
            assert disabled_ev.late_joining_enabled is False
            with pytest.raises(HTTPException) as disabled_exc:
                event_service.join_event_by_code(db, too_late_user, ev.invite_code)
            assert disabled_exc.value.status_code == 400

            # Re-enable late joining, then run draw: late participant must be included!
            event_service.update_late_joining(db, ev.id, True, host)
            draw_res = event_service.run_event_draw(db, ev.id, host)
            assert draw_res.participant_count == 4

            recipients = set()
            for giver in [host, bob, charlie, late_user]:
                assign = event_service.get_my_assignment(db, ev.id, giver.id)
                assert assign.recipient_user_id != giver.id
                if giver.id == late_user.id:
                    assert assign.recipient_user_id != bob.id
                recipients.add(assign.recipient_user_id)
            assert recipients == {host.id, bob.id, charlie.id, late_user.id}

            # Joining after draw is rejected even when late_joining_enabled is True
            with pytest.raises(HTTPException) as post_draw_join_exc:
                event_service.join_event_by_code(db, too_late_user, ev.invite_code)
            assert post_draw_join_exc.value.status_code == 400

            # Organizer cannot change late-joining settings after draw
            with pytest.raises(HTTPException) as post_draw_toggle_exc:
                event_service.update_late_joining(db, ev.id, False, host)
            assert post_draw_toggle_exc.value.status_code == 409

            # Joining after completion is rejected
            ev_row = db.get(SecretSantaEvent, ev.id)
            assert ev_row is not None
            ev_row.status = EventStatus.COMPLETED.value
            db.commit()
            with pytest.raises(HTTPException) as completed_join_exc:
                event_service.join_event_by_code(db, too_late_user, ev.invite_code)
            assert completed_join_exc.value.status_code == 400
    finally:
        _delete_users(host.id, bob.id, charlie.id, late_user.id, too_late_user.id)


def test_concurrent_late_join_and_draw_stays_consistent() -> None:
    host = _create_user("Concurrent Host")
    u1 = _create_user("U1")
    u2 = _create_user("U2")
    late_u3 = _create_user("Late U3")
    try:
        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Concurrent Arrival Event",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            event_service.join_event_by_code(db, u1, ev.invite_code)
            event_service.join_event_by_code(db, u2, ev.invite_code)
            ev_row = db.get(SecretSantaEvent, ev.id)
            assert ev_row is not None
            ev_row.joining_deadline = date.today() - timedelta(days=1)
            ev_row.late_joining_enabled = True
            db.commit()

        def do_join():
            with SessionLocal() as db:
                try:
                    return ("joined", event_service.join_event_by_code(db, late_u3, ev.invite_code))
                except HTTPException as exc:
                    return ("join_blocked", exc.status_code)

        def do_draw():
            with SessionLocal() as db:
                try:
                    return ("drawn", event_service.run_event_draw(db, ev.id, host))
                except HTTPException as exc:
                    return ("draw_blocked", exc.status_code)

        with ThreadPoolExecutor(max_workers=2) as pool:
            f_join = pool.submit(do_join)
            f_draw = pool.submit(do_draw)
            join_res = f_join.result()
            draw_res = f_draw.result()

        assert draw_res[0] == "drawn"
        with SessionLocal() as db:
            active_parts = event_service.list_event_participants(db, ev.id, host.id)
            expected_count = 4 if join_res[0] == "joined" else 3
            assert len(active_parts) == expected_count
            assert draw_res[1].participant_count == expected_count
    finally:
        _delete_users(host.id, u1.id, u2.id, late_u3.id)
