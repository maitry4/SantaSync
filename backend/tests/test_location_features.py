from datetime import date, timedelta
from decimal import Decimal
import uuid

from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.user import User, UserRole
from app.schemas.auth import ProfileLocationUpdateRequest
from app.schemas.event import EventCreateRequest
from app.schemas.location import CityLocationData, LocationData
from app.services import event_service
from app.services.auth_provider import AuthIdentity, DevAuthProvider
from app.services.organization_service import submit_organization_application
from app.services.wishlist_service import (
    claim_wish,
    create_wishlist,
    list_available_wishes,
    list_user_claimed_wishes,
    update_organization_wish,
)


def _create_user(role: UserRole = UserRole.USER, name: str = "Test User") -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"loc-test-{uuid.uuid4()}",
            name=name,
            email=f"loc-{uuid.uuid4()}@example.com",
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


def test_location_schema_validation_rejects_invalid_coordinates() -> None:
    with pytest.raises(ValidationError):
        LocationData(
            formatted_address="Bengaluru, India",
            latitude=95.0,
            longitude=77.5,
        )

    with pytest.raises(ValidationError):
        LocationData(
            formatted_address="Bengaluru, India",
            latitude=12.97,
            longitude=None,
        )


def test_optional_event_location_and_legacy_none_records() -> None:
    host = _create_user(UserRole.USER, "Host User")
    guest = _create_user(UserRole.USER, "Guest User")
    try:
        with SessionLocal() as db:
            # Event without location (remote exchange / existing-record compatibility)
            remote_event = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Remote Exchange",
                    budget=Decimal("500.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=3),
                    location=None,
                ),
            )
            assert remote_event.location is None

            # Event with structured location
            in_person_event = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="Indiranagar Exchange",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=3),
                    location=LocationData(
                        place_id="place-indiranagar-123",
                        formatted_address="Indiranagar, Bengaluru, Karnataka, India",
                        city="Bengaluru",
                        state="Karnataka",
                        country="India",
                        latitude=12.9784,
                        longitude=77.6408,
                    ),
                ),
            )
            assert in_person_event.location is not None
            assert in_person_event.location.city == "Bengaluru"
            assert in_person_event.location.place_id == "place-indiranagar-123"

            # Invite preview exposes city/formatted address but hides coordinates
            preview = event_service.get_invite_preview(db, in_person_event.invite_code, guest)
            assert preview.location is not None
            assert preview.location.city == "Bengaluru"
            assert preview.location.latitude is None
            assert preview.location.longitude is None
    finally:
        _delete_users(host.id, guest.id)


def test_participant_city_profile_and_privacy_controls() -> None:
    host = _create_user(UserRole.USER, "Alice")
    bob = _create_user(UserRole.USER, "Bob")
    charlie = _create_user(UserRole.USER, "Charlie")
    client = TestClient(app)

    try:
        # Bob sets his city and opts IN to sharing it
        res_bob = client.patch(
            "/api/auth/profile",
            headers=_auth_headers_for(bob),
            json=ProfileLocationUpdateRequest(
                location=CityLocationData(
                    place_id="city-blr",
                    formatted_address="Bengaluru, Karnataka, India",
                    city="Bengaluru",
                    state="Karnataka",
                    country="India",
                ),
                show_city_to_participants=True,
            ).model_dump(),
        )
        assert res_bob.status_code == 200
        assert res_bob.json()["city"] == "Bengaluru"
        assert res_bob.json()["show_city_to_participants"] is True

        # Charlie sets his city but opts OUT of sharing it
        res_charlie = client.patch(
            "/api/auth/profile",
            headers=_auth_headers_for(charlie),
            json=ProfileLocationUpdateRequest(
                location=CityLocationData(
                    place_id="city-bom",
                    formatted_address="Mumbai, Maharashtra, India",
                    city="Mumbai",
                    state="Maharashtra",
                    country="India",
                ),
                show_city_to_participants=False,
            ).model_dump(),
        )
        assert res_charlie.status_code == 200
        assert res_charlie.json()["city"] == "Mumbai"

        with SessionLocal() as db:
            ev = event_service.create_event(
                db=db,
                host_user=host,
                payload=EventCreateRequest(
                    name="City Privacy Event",
                    budget=Decimal("1000.00"),
                    currency="INR",
                    joining_deadline=date.today() + timedelta(days=1),
                    exchange_date=date.today() + timedelta(days=4),
                ),
            )
            event_service.join_event_by_code(db, bob, ev.invite_code)
            event_service.join_event_by_code(db, charlie, ev.invite_code)

            participants = event_service.list_event_participants(db, ev.id, host.id)
            by_name = {p.name: p for p in participants}
            assert by_name["Bob"].city == "Bengaluru"
            assert by_name["Charlie"].city is None
            assert by_name["Alice"].city is None

            event_service.run_event_draw(db, ev.id, host)
            # Verify assignment respects privacy (never exposes Charlie's city)
            for p_user in (host, bob, charlie):
                assignment = event_service.get_my_assignment(db, ev.id, p_user.id)
                if assignment.recipient_name == "Charlie":
                    assert assignment.recipient_city is None
                elif assignment.recipient_name == "Bob":
                    assert assignment.recipient_city == "Bengaluru"

        # Bob clears his city
        res_clear = client.patch(
            "/api/auth/profile",
            headers=_auth_headers_for(bob),
            json={"location": None, "show_city_to_participants": False},
        )
        assert res_clear.status_code == 200
        assert res_clear.json()["city"] is None
        assert res_clear.json()["show_city_to_participants"] is False
    finally:
        _delete_users(host.id, bob.id, charlie.id)


def test_organization_registration_location() -> None:
    applicant = _create_user(UserRole.USER, "Org Applicant")
    try:
        with SessionLocal() as db:
            app_row = submit_organization_application(
                db=db,
                user=applicant,
                organization_name="Hope Valley Home",
                description="Community shelter",
                location=LocationData(
                    place_id="org-place-1",
                    formatted_address="Koramangala, Bengaluru, Karnataka, India",
                    city="Bengaluru",
                    state="Karnataka",
                    country="India",
                    latitude=12.9352,
                    longitude=77.6245,
                ),
            )
            assert app_row.city == "Bengaluru"
            assert app_row.state == "Karnataka"
            assert app_row.country == "India"
            assert app_row.location_place_id == "org-place-1"
    finally:
        _delete_users(applicant.id)


def test_wish_delivery_address_preservation_and_privacy() -> None:
    org = _create_user(UserRole.ORGANIZATION, "Verified Shelter")
    supporter = _create_user(UserRole.USER, "Supporter")
    client = TestClient(app)

    try:
        with SessionLocal() as db:
            wish = create_wishlist(
                db=db,
                organization_user_id=org.id,
                title="School Backpacks",
                description="10 durable backpacks",
                approximate_price=Decimal("1500.00"),
                address="Building 14, 80 Feet Road, Koramangala, Bengaluru 560034",
                address_details="Gate 2, Near Water Tank, Call reception on arrival",
                location=LocationData(
                    place_id="wish-place-1",
                    formatted_address="80 Feet Road, Koramangala, Bengaluru, Karnataka, India",
                    city="Bengaluru",
                    state="Karnataka",
                    country="India",
                    latitude=12.9352,
                    longitude=77.6245,
                ),
            )
            assert wish.address == "Building 14, 80 Feet Road, Koramangala, Bengaluru 560034"
            assert wish.address_details == "Gate 2, Near Water Tank, Call reception on arrival"
            assert wish.city == "Bengaluru"

            # Public available wishes MUST NOT expose private street address or coordinates
            public_wishes = list_available_wishes(db)
            matching_public = [w for w in public_wishes if w.id == wish.id]
            assert len(matching_public) == 1
            pub_dump = matching_public[0].model_dump()
            assert "address" not in pub_dump
            assert "address_details" not in pub_dump
            assert "latitude" not in pub_dump
            assert matching_public[0].city == "Bengaluru"
            assert matching_public[0].location_display == "Bengaluru, Karnataka, India"

            # Update wish and clear structured location while preserving required address
            updated = update_organization_wish(
                db=db,
                wish_id=wish.id,
                organization_user_id=org.id,
                address="Building 14, Updated Street, Bengaluru 560034",
                location=None,
                location_provided=True,
            )
            assert updated.address == "Building 14, Updated Street, Bengaluru 560034"
            assert updated.location_place_id is None

            # Claiming user receives full delivery address and details
            claimed = claim_wish(
                db=db,
                wish_id=wish.id,
                claiming_user=supporter,
                expected_delivery_date=date.today() + timedelta(days=2),
                expected_delivery_time="11:00 AM - 2:00 PM",
            )
            assert claimed.address == "Building 14, Updated Street, Bengaluru 560034"
            assert claimed.address_details == "Gate 2, Near Water Tank, Call reception on arrival"

            my_claims = list_user_claimed_wishes(db, supporter.id)
            assert len(my_claims) == 1
            assert my_claims[0].address == "Building 14, Updated Street, Bengaluru 560034"

        # Verify HTTP route rejects wish creation without full delivery address even if place_id is given
        bad_res = client.post(
            "/api/organization/wishlists",
            headers=_auth_headers_for(org),
            data={
                "title": "Books",
                "approximate_price": "500",
                "address": "   ",
                "location_place_id": "wish-place-1",
                "location_city": "Bengaluru",
            },
        )
        assert bad_res.status_code == 422
    finally:
        _delete_users(org.id, supporter.id)
