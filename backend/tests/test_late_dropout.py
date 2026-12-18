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
            cognito_sub=f"dropout-test-{uuid.uuid4()}",
            name=name,
            email=f"dropout-{uuid.uuid4()}@example.com",
            role=UserRole.USER.value,
        )
        db.add(user)
        db.flush()
        db.add(
            DeliveryAddress(
                user_id=user.id,
                recipient_name=name,
                address_line1="123 Festive Street, Bengaluru",
                phone="+91 98765 00001",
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


def _create_event_with_members(host: User, members: list[User]):
    with SessionLocal() as db:
        ev = event_service.create_event(
            db=db,
            host_user=host,
            payload=EventCreateRequest(
                name="Dropout Test Event",
                description="Testing late participant dropout",
                budget=Decimal("1000.00"),
                currency="INR",
                joining_deadline=date.today() + timedelta(days=1),
                exchange_date=date.today() + timedelta(days=5),
            ),
        )
        for m in members:
            event_service.join_event_by_code(db=db, user=m, invite_code=ev.invite_code)
        parts = event_service.list_event_participants(db=db, event_id=ev.id, user_id=host.id)
        return ev, parts


def test_late_dropout_lifecycle_authorization_and_matching() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    dana = _create_user("Dana")
    outsider_host = _create_user("Outsider Host")
    outsider = _create_user("Outsider")

    try:
        ev, parts = _create_event_with_members(host, [bob, charlie, dana])
        ev_other, parts_other = _create_event_with_members(outsider_host, [outsider])

        part_by_uid = {p.user_id: p for p in parts}
        bob_part = part_by_uid[bob.id]
        host_part = part_by_uid[host.id]
        outsider_part = next(p for p in parts_other if p.user_id == outsider.id)

        with SessionLocal() as db:
            # Add wishlist & restriction for Bob, plus a restriction from Charlie -> Bob
            event_service.add_wishlist_item(
                db, ev.id, bob.id, WishlistItemCreateRequest(item_name="Bob Scarf")
            )
            event_service.add_restriction(db, ev.id, bob.id, charlie.id)
            event_service.add_restriction(db, ev.id, charlie.id, bob.id)
            # Active restriction between Charlie and Dana (must remain respected!)
            event_service.add_restriction(db, ev.id, charlie.id, dana.id)

            # Non-organizer cannot remove a participant
            with pytest.raises(HTTPException) as non_host_exc:
                event_service.remove_participant(db, ev.id, bob_part.id, charlie)
            assert non_host_exc.value.status_code == 403

            # Organizer cannot remove participant from another event
            with pytest.raises(HTTPException) as other_ev_exc:
                event_service.remove_participant(db, ev.id, outsider_part.id, host)
            assert other_ev_exc.value.status_code == 404

            # Organizer cannot remove themselves
            with pytest.raises(HTTPException) as self_exc:
                event_service.remove_participant(db, ev.id, host_part.id, host)
            assert self_exc.value.status_code == 400

            # Simulate joining deadline having already passed: removal must still work before draw
            ev_row = db.get(SecretSantaEvent, ev.id)
            assert ev_row is not None
            ev_row.joining_deadline = date.today() - timedelta(days=1)
            db.commit()

            # Host removes Bob
            res = event_service.remove_participant(db, ev.id, bob_part.id, host)
            assert res.remaining_participant_count == 3

            # Removing Bob again fails with 409
            with pytest.raises(HTTPException) as dup_exc:
                event_service.remove_participant(db, ev.id, bob_part.id, host)
            assert dup_exc.value.status_code == 409

            # Bob can no longer access protected event info or see the event
            assert all(e.id != ev.id for e in event_service.list_user_events(db, bob.id))
            for fn in (
                lambda: event_service.get_event_details(db, ev.id, bob.id),
                lambda: event_service.list_event_participants(db, ev.id, bob.id),
                lambda: event_service.list_my_wishlist(db, ev.id, bob.id),
                lambda: event_service.list_my_restrictions(db, ev.id, bob.id),
            ):
                with pytest.raises(HTTPException) as access_exc:
                    fn()
                assert access_exc.value.status_code == 403

            # Run draw for remaining 3 participants (Alice, Charlie, Dana)
            draw_res = event_service.run_event_draw(db, ev.id, host)
            assert draw_res.participant_count == 3

            # Verify valid assignments & Charlie did NOT get Dana
            active_users = [host, charlie, dana]
            recipients = set()
            for giver in active_users:
                assign = event_service.get_my_assignment(db, ev.id, giver.id)
                assert assign.recipient_user_id != giver.id
                assert assign.recipient_user_id != bob.id
                if giver.id == charlie.id:
                    assert assign.recipient_user_id != dana.id
                recipients.add(assign.recipient_user_id)
            assert recipients == {host.id, charlie.id, dana.id}

            # Cannot withdraw a participant after draw if fewer than 3 would remain
            charlie_part = part_by_uid[charlie.id]
            with pytest.raises(HTTPException) as after_draw_exc:
                event_service.remove_participant(db, ev.id, charlie_part.id, host)
            assert after_draw_exc.value.status_code == 400

            # Cannot remove a participant after event completion
            ev_row = db.get(SecretSantaEvent, ev.id)
            assert ev_row is not None
            ev_row.status = EventStatus.COMPLETED.value
            db.commit()
            with pytest.raises(HTTPException) as completed_exc:
                event_service.remove_participant(db, ev.id, charlie_part.id, host)
            assert completed_exc.value.status_code == 409
    finally:
        _delete_users(host.id, bob.id, charlie.id, dana.id, outsider_host.id, outsider.id)


def test_removal_leaving_fewer_than_3_participants_blocks_draw() -> None:
    host = _create_user("Host")
    u1 = _create_user("User 1")
    u2 = _create_user("User 2")
    try:
        ev, parts = _create_event_with_members(host, [u1, u2])
        u2_part = next(p for p in parts if p.user_id == u2.id)
        with SessionLocal() as db:
            res = event_service.remove_participant(db, ev.id, u2_part.id, host)
            assert res.remaining_participant_count == 2
            assert "at least 3" in res.message.lower()

            with pytest.raises(HTTPException) as draw_exc:
                event_service.run_event_draw(db, ev.id, host)
            assert draw_exc.value.status_code == 400
    finally:
        _delete_users(host.id, u1.id, u2.id)


def test_concurrent_removal_and_draw_stays_consistent() -> None:
    host = _create_user("Concurrent Host")
    u1 = _create_user("U1")
    u2 = _create_user("U2")
    u3 = _create_user("U3")
    try:
        ev, parts = _create_event_with_members(host, [u1, u2, u3])
        u3_part = next(p for p in parts if p.user_id == u3.id)

        def do_remove():
            with SessionLocal() as db:
                try:
                    return ("removed", event_service.remove_participant(db, ev.id, u3_part.id, host))
                except HTTPException as exc:
                    return ("remove_blocked", exc.status_code)

        def do_draw():
            with SessionLocal() as db:
                try:
                    return ("drawn", event_service.run_event_draw(db, ev.id, host))
                except HTTPException as exc:
                    return ("draw_blocked", exc.status_code)

        with ThreadPoolExecutor(max_workers=2) as pool:
            f_rem = pool.submit(do_remove)
            f_draw = pool.submit(do_draw)
            rem_res = f_rem.result()
            draw_res = f_draw.result()

        # Draw must have succeeded; either before removal (4 participants) or after removal (3 participants)
        assert draw_res[0] == "drawn"
        with SessionLocal() as db:
            active_parts = event_service.list_event_participants(db, ev.id, host.id)
            expected_count = 4 if rem_res[0] == "remove_blocked" else 3
            assert len(active_parts) == expected_count
            assert draw_res[1].participant_count == expected_count
    finally:
        _delete_users(host.id, u1.id, u2.id, u3.id)
