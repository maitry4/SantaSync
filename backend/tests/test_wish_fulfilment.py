from datetime import date, timedelta
from decimal import Decimal
import uuid

from fastapi import HTTPException
import pytest

from app.db.session import SessionLocal
from app.models.user import User, UserRole
from app.models.wishlist import WishStatus
from app.services.wishlist_service import (
    MAX_WISHES_PER_ORGANIZATION,
    claim_wish,
    confirm_wish_received,
    create_wishlist,
    delete_organization_wish,
    list_available_wishes,
    mark_wish_not_received,
    update_organization_wish,
)


def _create_test_user(role: UserRole) -> User:
    with SessionLocal() as db:
        user = User(
            cognito_sub=f"test-{uuid.uuid4()}",
            name=f"Test {role.value}",
            email=f"test-{uuid.uuid4()}@example.com",
            role=role.value,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user


def _delete_test_users(*user_ids: uuid.UUID) -> None:
    with SessionLocal() as db:
        for uid in user_ids:
            user = db.get(User, uid)
            if user is not None:
                db.delete(user)
        db.commit()


def test_wish_lifecycle_and_permissions() -> None:
    org = _create_test_user(UserRole.ORGANIZATION)
    other_org = _create_test_user(UserRole.ORGANIZATION)
    user1 = _create_test_user(UserRole.USER)
    user2 = _create_test_user(UserRole.USER)

    try:
        with SessionLocal() as db:
            wish = create_wishlist(
                db=db,
                organization_user_id=org.id,
                title="Winter Blankets",
                description="Warm fleece blankets",
                approximate_price=Decimal("1000.00"),
                address="123 Hope Street, Bengaluru",
            )
            assert wish.status == WishStatus.AVAILABLE.value

            # Other organization cannot edit or delete
            with pytest.raises(HTTPException) as exc_info:
                update_organization_wish(
                    db=db,
                    wish_id=wish.id,
                    organization_user_id=other_org.id,
                    title="Tampered",
                )
            assert exc_info.value.status_code == 403

            # Owning organization can edit while available
            updated = update_organization_wish(
                db=db,
                wish_id=wish.id,
                organization_user_id=org.id,
                title="Warm Blankets Pack",
            )
            assert updated.title == "Warm Blankets Pack"

            # User 1 claims the wish
            claimed = claim_wish(
                db=db,
                wish_id=wish.id,
                claiming_user=user1,
                expected_delivery_date=date.today() + timedelta(days=2),
                expected_delivery_time="2:00 PM - 5:00 PM",
            )
            assert claimed.status == WishStatus.CLAIMED.value

            # User 2 cannot claim an already claimed wish (409 Conflict)
            with pytest.raises(HTTPException) as claim_exc:
                claim_wish(
                    db=db,
                    wish_id=wish.id,
                    claiming_user=user2,
                    expected_delivery_date=date.today() + timedelta(days=3),
                    expected_delivery_time="10:00 AM",
                )
            assert claim_exc.value.status_code == 409

            # Organization cannot edit or delete once claimed
            with pytest.raises(HTTPException) as edit_exc:
                update_organization_wish(
                    db=db,
                    wish_id=wish.id,
                    organization_user_id=org.id,
                    title="Cannot Edit",
                )
            assert edit_exc.value.status_code == 400

            with pytest.raises(HTTPException) as del_exc:
                delete_organization_wish(db=db, wish_id=wish.id, organization_user_id=org.id)
            assert del_exc.value.status_code == 400

            # Organization marks not received -> returns to available
            reset_wish = mark_wish_not_received(db=db, wish_id=wish.id, organization_user_id=org.id)
            assert reset_wish.status == WishStatus.AVAILABLE.value
            assert reset_wish.claimed_by_user_id is None
            assert reset_wish.not_received_count == 1

            # User 2 can now claim it
            claimed2 = claim_wish(
                db=db,
                wish_id=wish.id,
                claiming_user=user2,
                expected_delivery_date=date.today() + timedelta(days=2),
                expected_delivery_time="4:00 PM",
            )
            assert claimed2.status == WishStatus.CLAIMED.value

            # Organization confirms received -> fulfilled & removed from available
            fulfilled = confirm_wish_received(db=db, wish_id=wish.id, organization_user_id=org.id)
            assert fulfilled.status == WishStatus.FULFILLED.value
            assert fulfilled.fulfilled_at is not None

            avail_ids = {w.id for w in list_available_wishes(db=db)}
            assert wish.id not in avail_ids
    finally:
        _delete_test_users(org.id, other_org.id, user1.id, user2.id)


def test_organization_100_wish_limit() -> None:
    org = _create_test_user(UserRole.ORGANIZATION)
    try:
        with SessionLocal() as db:
            for i in range(MAX_WISHES_PER_ORGANIZATION):
                create_wishlist(
                    db=db,
                    organization_user_id=org.id,
                    title=f"Wish Item {i}",
                    description=None,
                    approximate_price=Decimal("500.00"),
                    address="123 Charity Lane",
                )

            with pytest.raises(HTTPException) as exc_info:
                create_wishlist(
                    db=db,
                    organization_user_id=org.id,
                    title="Wish Item 101",
                    description=None,
                    approximate_price=Decimal("500.00"),
                    address="123 Charity Lane",
                )
            assert exc_info.value.status_code == 400
    finally:
        _delete_test_users(org.id)
