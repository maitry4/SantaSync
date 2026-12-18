from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO
import uuid
import zipfile

from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.delivery_address import DeliveryAddress
from app.models.user import User, UserRole
from app.schemas.event import EventCreateRequest
from app.services import event_service
from app.services.auth_provider import AuthIdentity, DevAuthProvider


def _create_user(role: UserRole = UserRole.USER, name: str = "Test User") -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"ux-test-{uuid.uuid4()}",
            name=name,
            email=f"ux-{uuid.uuid4()}@example.com",
            role=role.value,
        )
        db.add(user)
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


def _make_image_bytes(color: tuple[int, int, int] = (200, 48, 43)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (120, 120), color=color).save(buf, format="PNG")
    return buf.getvalue()


def test_simplified_address_and_event_creation_join_blocking() -> None:
    host = _create_user(UserRole.USER, "Host NoAddr")
    guest = _create_user(UserRole.USER, "Guest NoAddr")
    client = TestClient(app)

    try:
        event_payload = {
            "name": "Blocked Without Address",
            "budget": 1000,
            "currency": "INR",
            "joining_deadline": (date.today() + timedelta(days=1)).isoformat(),
            "exchange_date": (date.today() + timedelta(days=5)).isoformat(),
        }

        # Creating event without a saved address is blocked
        create_res = client.post("/api/events", headers=_auth_headers_for(host), json=event_payload)
        assert create_res.status_code == 400
        assert "address" in create_res.json()["detail"].lower()

        # Save simplified 3-field address for host
        addr_res = client.put(
            "/api/addresses/me",
            headers=_auth_headers_for(host),
            json={
                "recipient_name": "Host Full Name",
                "address_line1": "123 Festive Road, Indiranagar, Bengaluru 560038",
                "phone": "+91 98765 43210",
            },
        )
        assert addr_res.status_code == 200
        assert addr_res.json()["recipient_name"] == "Host Full Name"

        # Now host can create event
        create_ok = client.post("/api/events", headers=_auth_headers_for(host), json=event_payload)
        assert create_ok.status_code == 201
        invite_code = create_ok.json()["invite_code"]

        # Guest without saved address is blocked from joining
        join_blocked = client.post(
            "/api/events/join",
            headers=_auth_headers_for(guest),
            json={"invite_code": invite_code},
        )
        assert join_blocked.status_code == 400
        assert "address" in join_blocked.json()["detail"].lower()

        # Save simplified 3-field address for guest, then join succeeds
        guest_addr = client.put(
            "/api/addresses/me",
            headers=_auth_headers_for(guest),
            json={
                "recipient_name": "Guest Full Name",
                "address_line1": "456 Snowfall Lane, Koramangala, Bengaluru 560034",
                "phone": "+91 91234 56789",
            },
        )
        assert guest_addr.status_code == 200

        join_ok = client.post(
            "/api/events/join",
            headers=_auth_headers_for(guest),
            json={"invite_code": invite_code},
        )
        assert join_ok.status_code == 200
    finally:
        _delete_users(host.id, guest.id)


def test_org_saved_address_fallback_and_wish_pagination() -> None:
    org = _create_user(UserRole.ORGANIZATION, "Hope Shelter")
    supporter = _create_user(UserRole.USER, "Kind Supporter")
    client = TestClient(app)

    try:
        # Save organization's 3-field address
        save_addr = client.put(
            "/api/addresses/me",
            headers=_auth_headers_for(org),
            json={
                "recipient_name": "Priya Volunteer",
                "address_line1": "Hope Shelter, 42 MG Road, Bengaluru 560001",
                "phone": "+91 99887 76655",
            },
        )
        assert save_addr.status_code == 200

        # Create 8 wishes without passing address in form — should auto-use org's saved address
        created_ids: list[str] = []
        for idx in range(8):
            res = client.post(
                "/api/organization/wishlists",
                headers=_auth_headers_for(org),
                data={
                    "title": f"Warm Kit {idx + 1}",
                    "approximate_price": "750",
                },
            )
            assert res.status_code == 201
            body = res.json()
            assert "42 MG Road" in body["address"]
            assert body["recipient_name"] == "Priya Volunteer"
            created_ids.append(body["id"])

        # Update org address — historical wishes keep old address, new wish gets updated address
        client.put(
            "/api/addresses/me",
            headers=_auth_headers_for(org),
            json={
                "recipient_name": "Rahul Coordinator",
                "address_line1": "New Annex, 88 Residency Road, Bengaluru 560025",
                "phone": "+91 99887 00000",
            },
        )
        new_wish = client.post(
            "/api/organization/wishlists",
            headers=_auth_headers_for(org),
            data={"title": "School Bags", "approximate_price": "900"},
        )
        assert new_wish.status_code == 201
        assert "88 Residency Road" in new_wish.json()["address"]

        # Organization pagination (page 1 & page 2, page_size=5)
        page1 = client.get(
            "/api/organization/wishlists/paginated?page=1&page_size=5",
            headers=_auth_headers_for(org),
        )
        assert page1.status_code == 200
        p1_data = page1.json()
        assert len(p1_data["items"]) == 5
        assert p1_data["total"] == 9
        assert p1_data["total_pages"] == 2
        assert p1_data["counts"]["all"] == 9
        assert p1_data["counts"]["available"] == 9
        # Historical wish on page 2 still has old address
        page2 = client.get(
            "/api/organization/wishlists/paginated?page=2&page_size=5",
            headers=_auth_headers_for(org),
        )
        assert page2.status_code == 200
        p2_data = page2.json()
        assert len(p2_data["items"]) == 4
        assert any("42 MG Road" in item["address"] for item in p2_data["items"])

        # Public available wishes pagination
        pub_p1 = client.get(
            "/api/wishes/available/paginated?page=1&page_size=4",
            headers=_auth_headers_for(supporter),
        )
        assert pub_p1.status_code == 200
        assert len(pub_p1.json()["items"]) == 4
        assert pub_p1.json()["total"] >= 9
    finally:
        _delete_users(org.id, supporter.id)


def test_memory_cards_zip_download_and_authorization() -> None:
    host = _create_user(UserRole.USER, "Alice Host")
    bob = _create_user(UserRole.USER, "Bob Elf")
    charlie = _create_user(UserRole.USER, "Charlie")
    outsider = _create_user(UserRole.USER, "Eve Outsider")
    client = TestClient(app)

    try:
        with SessionLocal() as db:
            for u in (host, bob, charlie):
                db.add(
                    DeliveryAddress(
                        user_id=u.id,
                        recipient_name=u.name,
                        address_line1="100 Memory Lane, Bengaluru",
                        phone="+91 98765 11111",
                    )
                )
            db.commit()

            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Zip Memory Event",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=5),
                ),
            )
            event_service.join_event_by_code(db, bob, ev.invite_code)
            event_service.join_event_by_code(db, charlie, ev.invite_code)
            event_service.run_event_draw(db, ev.id, host)
            event_service.complete_event(db, ev.id, host)

        # Before memory is generated, ZIP download is forbidden
        pre_gen = client.get(
            f"/api/events/{ev.id}/memories/download-zip",
            headers=_auth_headers_for(host),
        )
        assert pre_gen.status_code == 403

        # Upload photos for all 3 active participants
        img_bytes = _make_image_bytes()
        for u in (host, bob, charlie):
            for p_type in ("self", "gift"):
                up = client.post(
                    f"/api/events/{ev.id}/memories/upload/{p_type}",
                    headers=_auth_headers_for(u),
                    files={"file": (f"{p_type}.png", img_bytes, "image/png")},
                )
                assert up.status_code == 200

        gen = client.post(
            f"/api/events/{ev.id}/memories/generate",
            headers=_auth_headers_for(host),
        )
        assert gen.status_code == 200

        # Outsider cannot download ZIP
        outsider_res = client.get(
            f"/api/events/{ev.id}/memories/download-zip",
            headers=_auth_headers_for(outsider),
        )
        assert outsider_res.status_code == 403

        # Authorized participant can download ZIP containing 3 PNG cards
        zip_res = client.get(
            f"/api/events/{ev.id}/memories/download-zip",
            headers=_auth_headers_for(bob),
        )
        assert zip_res.status_code == 200
        assert zip_res.headers["content-type"] == "application/zip"
        assert "zip-memory-event-memories.zip" in zip_res.headers.get("content-disposition", "")

        with zipfile.ZipFile(BytesIO(zip_res.content), "r") as zf:
            names = zf.namelist()
            assert len(names) == 3
            assert all(name.endswith(".png") for name in names)
            for name in names:
                with Image.open(BytesIO(zf.read(name))) as card_img:
                    assert card_img.size == (1080, 1920)
    finally:
        _delete_users(host.id, bob.id, charlie.id, outsider.id)
