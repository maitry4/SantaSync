from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO
import uuid

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.delivery_address import DeliveryAddress
from app.models.secret_santa import EventParticipant, SecretSantaAssignment
from app.models.user import User, UserRole
from app.schemas.event import EventCreateRequest
from app.services import event_service
from app.services.auth_provider import AuthIdentity, DevAuthProvider


def _create_user(name: str) -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"mem-test-{uuid.uuid4()}",
            name=name,
            email=f"mem-{uuid.uuid4()}@example.com",
            role=UserRole.USER.value,
        )
        db.add(user)
        db.flush()
        db.add(
            DeliveryAddress(
                user_id=user.id,
                recipient_name=name,
                address_line1="789 North Pole Ave, Bengaluru",
                phone="+91 98765 00003",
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


def _make_image_bytes(fmt: str = "PNG", color: tuple[int, int, int] = (200, 48, 43)) -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (120, 120), color=color)
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_memories_end_to_end_privacy_permissions_and_mapping() -> None:
    host = _create_user("Alice Host")
    bob = _create_user("Bob")
    charlie = _create_user("Charlie")
    removed_user = _create_user("Dana Removed")
    outsider = _create_user("Eve Outsider")
    client = TestClient(app)

    try:
        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Christmas Memories 2026",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            event_service.join_event_by_code(db, bob, ev.invite_code)
            event_service.join_event_by_code(db, charlie, ev.invite_code)
            event_service.join_event_by_code(db, removed_user, ev.invite_code)

            # Soft-remove Dana before the draw
            participants = event_service.list_event_participants(db, ev.id, host.id)
            dana_part = next(p for p in participants if p.user_id == removed_user.id)
            event_service.remove_participant(db, ev.id, dana_part.id, host)

            # Run draw with Alice, Bob, Charlie
            event_service.run_event_draw(db, ev.id, host)

            original_assignments = {
                (a.giver_participant_id, a.recipient_participant_id)
                for a in db.scalars(
                    select(SecretSantaAssignment).where(SecretSantaAssignment.event_id == ev.id)
                ).all()
            }
            assert len(original_assignments) == 3

        # Non-host cannot mark event completed
        non_host_complete = client.post(
            f"/api/events/{ev.id}/complete",
            headers=_auth_headers_for(bob),
        )
        assert non_host_complete.status_code == 403

        # Host marks event completed
        host_complete = client.post(
            f"/api/events/{ev.id}/complete",
            headers=_auth_headers_for(host),
        )
        assert host_complete.status_code == 200
        assert host_complete.json()["status"] == "completed"

        # Invalid file is rejected
        bad_upload = client.post(
            f"/api/events/{ev.id}/memories/upload/self",
            headers=_auth_headers_for(bob),
            files={"file": ("evil.txt", b"not an image", "text/plain")},
        )
        assert bad_upload.status_code == 400

        # Invalid image bytes with image/png mime type is rejected by Pillow
        corrupt_upload = client.post(
            f"/api/events/{ev.id}/memories/upload/self",
            headers=_auth_headers_for(bob),
            files={"file": ("fake.png", b"corrupted-bytes", "image/png")},
        )
        assert corrupt_upload.status_code == 400

        # Alice & Bob upload both photos, Charlie has not uploaded yet
        png_bytes = _make_image_bytes("PNG")
        jpg_bytes = _make_image_bytes("JPEG")
        for user in (host, bob):
            r1 = client.post(
                f"/api/events/{ev.id}/memories/upload/self",
                headers=_auth_headers_for(user),
                files={"file": ("me.png", png_bytes, "image/png")},
            )
            assert r1.status_code == 200
            r2 = client.post(
                f"/api/events/{ev.id}/memories/upload/gift",
                headers=_auth_headers_for(user),
                files={"file": ("gift.jpg", jpg_bytes, "image/jpeg")},
            )
            assert r2.status_code == 200
            assert r2.json()["uploads_complete"] is True

        # Organizer readiness shows 2 completed, 1 pending (removed Dana excluded!)
        readiness = client.get(
            f"/api/events/{ev.id}/memories/readiness",
            headers=_auth_headers_for(host),
        )
        assert readiness.status_code == 200
        r_data = readiness.json()
        assert r_data["total_active_participants"] == 3
        assert r_data["completed_uploads_count"] == 2
        assert r_data["pending_uploads_count"] == 1
        assert r_data["ready_to_generate"] is False

        # Cannot generate while Charlie is pending
        premature_gen = client.post(
            f"/api/events/{ev.id}/memories/generate",
            headers=_auth_headers_for(host),
        )
        assert premature_gen.status_code == 400

        # Participant cannot access memory before generation
        pre_mem = client.get(
            f"/api/events/{ev.id}/memories",
            headers=_auth_headers_for(bob),
        )
        assert pre_mem.status_code == 403

        # Participant cannot fetch another participant's photo before generation
        with SessionLocal() as db:
            host_part = db.scalar(
                select(EventParticipant).where(
                    EventParticipant.event_id == ev.id,
                    EventParticipant.user_id == host.id,
                )
            )
            assert host_part is not None

        snooping = client.get(
            f"/api/events/{ev.id}/memories/photos/{host_part.id}/self",
            headers=_auth_headers_for(bob),
        )
        assert snooping.status_code == 403

        # Charlie uploads both photos (WebP & PNG)
        webp_bytes = _make_image_bytes("WEBP")
        assert (
            client.post(
                f"/api/events/{ev.id}/memories/upload/self",
                headers=_auth_headers_for(charlie),
                files={"file": ("charlie.webp", webp_bytes, "image/webp")},
            ).status_code
            == 200
        )
        assert (
            client.post(
                f"/api/events/{ev.id}/memories/upload/gift",
                headers=_auth_headers_for(charlie),
                files={"file": ("charlie_gift.png", png_bytes, "image/png")},
            ).status_code
            == 200
        )

        # Non-host cannot generate memory
        bob_gen = client.post(
            f"/api/events/{ev.id}/memories/generate",
            headers=_auth_headers_for(bob),
        )
        assert bob_gen.status_code == 403

        # Host previews and then generates memory
        preview = client.get(
            f"/api/events/{ev.id}/memories/preview",
            headers=_auth_headers_for(host),
        )
        assert preview.status_code == 200
        assert preview.json()["is_preview"] is True
        assert len(preview.json()["cards"]) == 3

        generated = client.post(
            f"/api/events/{ev.id}/memories/generate",
            headers=_auth_headers_for(host),
        )
        assert generated.status_code == 200
        gen_data = generated.json()
        assert gen_data["is_preview"] is False
        assert len(gen_data["cards"]) == 3

        # Verify card mapping matches actual SecretSantaAssignment rows
        card_pairs = {
            (uuid.UUID(c["santa_participant_id"]), uuid.UUID(c["recipient_participant_id"]))
            for c in gen_data["cards"]
        }
        assert card_pairs == original_assignments

        # Active participant can now view memory and download photos
        bob_mem = client.get(
            f"/api/events/{ev.id}/memories",
            headers=_auth_headers_for(bob),
        )
        assert bob_mem.status_code == 200
        assert len(bob_mem.json()["cards"]) == 3

        photo_res = client.get(
            bob_mem.json()["cards"][0]["gift_photo_url"],
            headers=_auth_headers_for(bob),
        )
        assert photo_res.status_code == 200

        # Outsider & removed participant cannot access memory or photos
        for unauthorized in (outsider, removed_user):
            assert (
                client.get(
                    f"/api/events/{ev.id}/memories",
                    headers=_auth_headers_for(unauthorized),
                ).status_code
                == 403
            )
            assert (
                client.get(
                    bob_mem.json()["cards"][0]["gift_photo_url"],
                    headers=_auth_headers_for(unauthorized),
                ).status_code
                == 403
            )

        # Assignments remain unchanged after memory generation
        with SessionLocal() as db:
            final_assignments = {
                (a.giver_participant_id, a.recipient_participant_id)
                for a in db.scalars(
                    select(SecretSantaAssignment).where(SecretSantaAssignment.event_id == ev.id)
                ).all()
            }
            assert final_assignments == original_assignments
    finally:
        _delete_users(host.id, bob.id, charlie.id, removed_user.id, outsider.id)
