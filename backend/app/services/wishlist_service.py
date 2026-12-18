from datetime import date, datetime, timezone
from decimal import Decimal
import math
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.models.user import User, UserRole
from app.models.wishlist import WishStatus, Wishlist
from app.schemas.location import LocationData, format_city_display
from app.schemas.wishlist import (
    PaginatedPublicWishesOut,
    PaginatedWishlistsOut,
    PublicWishOut,
    UserClaimedWishOut,
    WishlistOut,
    WishlistStatusCounts,
)

MAX_WISHES_PER_ORGANIZATION = 100


def _resolve_organization_name(org_user: User) -> str:
    if org_user.organization_application and org_user.organization_application.organization_name:
        return org_user.organization_application.organization_name
    return org_user.name


def _to_wishlist_out(wish: Wishlist) -> WishlistOut:
    return WishlistOut(
        id=wish.id,
        organization_user_id=wish.organization_user_id,
        title=wish.title,
        description=wish.description,
        approximate_price=wish.approximate_price,
        address=wish.address,
        address_details=wish.address_details,
        recipient_name=wish.recipient_name,
        address_line1=wish.address_line1,
        area_locality=wish.area_locality,
        postal_code=wish.postal_code,
        landmark=wish.landmark,
        contact_phone=wish.contact_phone,
        location_place_id=wish.location_place_id,
        location_formatted=wish.location_formatted,
        city=wish.city,
        state=wish.state,
        country=wish.country,
        latitude=wish.latitude,
        longitude=wish.longitude,
        image_path=wish.image_path,
        status=wish.status,
        claimed_by_user_id=wish.claimed_by_user_id,
        claimed_by_name=wish.claimed_by_user.name if wish.claimed_by_user else None,
        claimed_by_email=wish.claimed_by_user.email if wish.claimed_by_user else None,
        expected_delivery_date=wish.expected_delivery_date,
        expected_delivery_time=wish.expected_delivery_time,
        claimed_at=wish.claimed_at,
        fulfilled_at=wish.fulfilled_at,
        not_received_count=wish.not_received_count,
        created_at=wish.created_at,
        updated_at=wish.updated_at,
    )


def _to_public_wish_out(wish: Wishlist) -> PublicWishOut:
    org_app = wish.organization_user.organization_application
    city = wish.city or (org_app.city if org_app else None)
    state = wish.state or (org_app.state if org_app else None)
    country = wish.country or (org_app.country if org_app else None)
    location_display = format_city_display(
        city,
        state,
        country,
        fallback=(org_app.location_formatted if org_app else None),
    )
    return PublicWishOut(
        id=wish.id,
        organization_name=_resolve_organization_name(wish.organization_user),
        title=wish.title,
        description=wish.description,
        approximate_price=wish.approximate_price,
        city=city,
        state=state,
        country=country,
        location_display=location_display,
        image_path=wish.image_path,
        status=wish.status,
        created_at=wish.created_at,
    )


def _to_user_claimed_out(wish: Wishlist) -> UserClaimedWishOut:
    return UserClaimedWishOut(
        id=wish.id,
        organization_name=_resolve_organization_name(wish.organization_user),
        title=wish.title,
        description=wish.description,
        approximate_price=wish.approximate_price,
        address=wish.address,
        address_details=wish.address_details,
        recipient_name=wish.recipient_name,
        address_line1=wish.address_line1,
        area_locality=wish.area_locality,
        postal_code=wish.postal_code,
        landmark=wish.landmark,
        contact_phone=wish.contact_phone,
        location_formatted=wish.location_formatted,
        city=wish.city,
        state=wish.state,
        country=wish.country,
        image_path=wish.image_path,
        status=wish.status,
        expected_delivery_date=wish.expected_delivery_date,
        expected_delivery_time=wish.expected_delivery_time,
        claimed_at=wish.claimed_at,
        fulfilled_at=wish.fulfilled_at,
    )


def create_wishlist(
    db: Session,
    organization_user_id: uuid.UUID,
    title: str,
    description: str | None,
    approximate_price: Decimal,
    address: str,
    address_details: str | None = None,
    recipient_name: str | None = None,
    address_line1: str | None = None,
    area_locality: str | None = None,
    postal_code: str | None = None,
    landmark: str | None = None,
    contact_phone: str | None = None,
    location: LocationData | None = None,
    image_path: str | None = None,
) -> WishlistOut:
    if approximate_price <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Approximate price must be greater than zero.",
        )

    existing_count = (
        db.scalar(
            select(func.count(Wishlist.id)).where(
                Wishlist.organization_user_id == organization_user_id
            )
        )
        or 0
    )
    if existing_count >= MAX_WISHES_PER_ORGANIZATION:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You have reached the maximum limit of {MAX_WISHES_PER_ORGANIZATION} wish requests.",
        )

    wishlist = Wishlist(
        organization_user_id=organization_user_id,
        title=title.strip(),
        description=description.strip() if description and description.strip() else None,
        approximate_price=approximate_price,
        address=address.strip(),
        address_details=address_details.strip() if address_details and address_details.strip() else None,
        recipient_name=recipient_name.strip() if recipient_name and recipient_name.strip() else None,
        address_line1=address_line1.strip() if address_line1 and address_line1.strip() else None,
        area_locality=area_locality.strip() if area_locality and area_locality.strip() else None,
        postal_code=postal_code.strip() if postal_code and postal_code.strip() else None,
        landmark=landmark.strip() if landmark and landmark.strip() else None,
        contact_phone=contact_phone.strip() if contact_phone and contact_phone.strip() else None,
        location_place_id=location.place_id if location else None,
        location_formatted=location.formatted_address if location else None,
        city=location.city if location else None,
        state=location.state if location else None,
        country=location.country if location else None,
        latitude=location.latitude if location else None,
        longitude=location.longitude if location else None,
        image_path=image_path,
        status=WishStatus.AVAILABLE.value,
    )
    db.add(wishlist)
    db.commit()
    db.refresh(wishlist)
    return _to_wishlist_out(wishlist)


def list_organization_wishlists(
    db: Session,
    organization_user_id: uuid.UUID,
    status_filter: WishStatus | None = None,
) -> list[WishlistOut]:
    stmt = (
        select(Wishlist)
        .options(joinedload(Wishlist.claimed_by_user))
        .where(Wishlist.organization_user_id == organization_user_id)
    )
    if status_filter is not None:
        stmt = stmt.where(Wishlist.status == status_filter.value)
    stmt = stmt.order_by(Wishlist.created_at.desc())
    wishes = db.scalars(stmt).all()
    return [_to_wishlist_out(w) for w in wishes]


def list_organization_wishlists_paginated(
    db: Session,
    organization_user_id: uuid.UUID,
    status_filter: WishStatus | None = None,
    page: int = 1,
    page_size: int = 6,
) -> PaginatedWishlistsOut:
    # Aggregate counts per status in one query
    count_rows = db.execute(
        select(Wishlist.status, func.count(Wishlist.id))
        .where(Wishlist.organization_user_id == organization_user_id)
        .group_by(Wishlist.status)
    ).all()
    counts_map = {row[0]: row[1] for row in count_rows}
    counts = WishlistStatusCounts(
        all=sum(counts_map.values()),
        available=counts_map.get(WishStatus.AVAILABLE.value, 0),
        claimed=counts_map.get(WishStatus.CLAIMED.value, 0),
        fulfilled=counts_map.get(WishStatus.FULFILLED.value, 0),
    )

    total = counts.all if status_filter is None else counts_map.get(status_filter.value, 0)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(max(1, page), total_pages)
    offset = (safe_page - 1) * page_size

    stmt = (
        select(Wishlist)
        .options(joinedload(Wishlist.claimed_by_user))
        .where(Wishlist.organization_user_id == organization_user_id)
    )
    if status_filter is not None:
        stmt = stmt.where(Wishlist.status == status_filter.value)
    stmt = stmt.order_by(Wishlist.created_at.desc()).offset(offset).limit(page_size)
    wishes = db.scalars(stmt).all()

    return PaginatedWishlistsOut(
        items=[_to_wishlist_out(w) for w in wishes],
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
        counts=counts,
    )


def update_organization_wish(
    db: Session,
    wish_id: uuid.UUID,
    organization_user_id: uuid.UUID,
    title: str | None = None,
    description: str | None = None,
    description_provided: bool = False,
    approximate_price: Decimal | None = None,
    address: str | None = None,
    address_details: str | None = None,
    address_details_provided: bool = False,
    recipient_name: str | None = None,
    address_line1: str | None = None,
    area_locality: str | None = None,
    postal_code: str | None = None,
    landmark: str | None = None,
    contact_phone: str | None = None,
    structured_address_provided: bool = False,
    location: LocationData | None = None,
    location_provided: bool = False,
    image_path: str | None = None,
) -> WishlistOut:
    wish = db.scalar(
        select(Wishlist)
        .options(joinedload(Wishlist.claimed_by_user))
        .where(Wishlist.id == wish_id)
    )
    if wish is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wish not found.")
    if wish.organization_user_id != organization_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this wish.",
        )
    if wish.status != WishStatus.AVAILABLE.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit a wish once it has been claimed or fulfilled.",
        )

    if title is not None:
        if len(title.strip()) < 2:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Item name must be at least 2 characters.",
            )
        wish.title = title.strip()
    if description_provided:
        wish.description = description.strip() if description and description.strip() else None
    if approximate_price is not None:
        if approximate_price <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Approximate price must be greater than zero.",
            )
        wish.approximate_price = approximate_price
    if address is not None:
        if len(address.strip()) < 5:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Delivery address must be at least 5 characters.",
            )
        wish.address = address.strip()
    if address_details_provided:
        wish.address_details = (
            address_details.strip() if address_details and address_details.strip() else None
        )
    if structured_address_provided:
        if recipient_name is not None:
            wish.recipient_name = recipient_name.strip() or None
        if address_line1 is not None:
            wish.address_line1 = address_line1.strip() or None
        if area_locality is not None:
            wish.area_locality = area_locality.strip() or None
        if postal_code is not None:
            wish.postal_code = postal_code.strip() or None
        if landmark is not None:
            wish.landmark = landmark.strip() or None
        if contact_phone is not None:
            wish.contact_phone = contact_phone.strip() or None
    if location_provided:
        wish.location_place_id = location.place_id if location else None
        wish.location_formatted = location.formatted_address if location else None
        wish.city = location.city if location else None
        wish.state = location.state if location else None
        wish.country = location.country if location else None
        wish.latitude = location.latitude if location else None
        wish.longitude = location.longitude if location else None
    if image_path is not None:
        wish.image_path = image_path

    db.commit()
    db.refresh(wish)
    return _to_wishlist_out(wish)


def delete_organization_wish(
    db: Session,
    wish_id: uuid.UUID,
    organization_user_id: uuid.UUID,
) -> None:
    wish = db.scalar(select(Wishlist).where(Wishlist.id == wish_id))
    if wish is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wish not found.")
    if wish.organization_user_id != organization_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this wish.",
        )
    if wish.status != WishStatus.AVAILABLE.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete a wish once it has been claimed or fulfilled.",
        )

    db.delete(wish)
    db.commit()


def list_available_wishes(db: Session) -> list[PublicWishOut]:
    wishes = db.scalars(
        select(Wishlist)
        .join(User, Wishlist.organization_user_id == User.id)
        .options(
            joinedload(Wishlist.organization_user).joinedload(User.organization_application)
        )
        .where(
            Wishlist.status == WishStatus.AVAILABLE.value,
            User.role == UserRole.ORGANIZATION.value,
        )
        .order_by(Wishlist.created_at.desc())
    ).all()
    return [_to_public_wish_out(w) for w in wishes]


def list_available_wishes_paginated(
    db: Session,
    page: int = 1,
    page_size: int = 6,
) -> PaginatedPublicWishesOut:
    total = (
        db.scalar(
            select(func.count(Wishlist.id))
            .join(User, Wishlist.organization_user_id == User.id)
            .where(
                Wishlist.status == WishStatus.AVAILABLE.value,
                User.role == UserRole.ORGANIZATION.value,
            )
        )
        or 0
    )
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(max(1, page), total_pages)
    offset = (safe_page - 1) * page_size

    wishes = db.scalars(
        select(Wishlist)
        .join(User, Wishlist.organization_user_id == User.id)
        .options(
            joinedload(Wishlist.organization_user).joinedload(User.organization_application)
        )
        .where(
            Wishlist.status == WishStatus.AVAILABLE.value,
            User.role == UserRole.ORGANIZATION.value,
        )
        .order_by(Wishlist.created_at.desc())
        .offset(offset)
        .limit(page_size)
    ).all()

    return PaginatedPublicWishesOut(
        items=[_to_public_wish_out(w) for w in wishes],
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )


def claim_wish(
    db: Session,
    wish_id: uuid.UUID,
    claiming_user: User,
    expected_delivery_date: date,
    expected_delivery_time: str,
) -> UserClaimedWishOut:
    existing = db.scalar(select(Wishlist).where(Wishlist.id == wish_id))
    if existing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wish not found.")
    if existing.organization_user_id == claiming_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An organization cannot claim its own wish.",
        )

    # Atomic conditional update prevents race conditions when two users claim concurrently
    stmt = (
        update(Wishlist)
        .where(
            Wishlist.id == wish_id,
            Wishlist.status == WishStatus.AVAILABLE.value,
        )
        .values(
            status=WishStatus.CLAIMED.value,
            claimed_by_user_id=claiming_user.id,
            expected_delivery_date=expected_delivery_date,
            expected_delivery_time=expected_delivery_time.strip(),
            claimed_at=datetime.now(timezone.utc),
            fulfilled_at=None,
        )
        .returning(Wishlist.id)
    )
    updated_id = db.execute(stmt).scalar_one_or_none()
    if updated_id is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This wish has already been claimed by another user. Please choose another wish.",
        )

    db.commit()

    claimed_wish = db.scalar(
        select(Wishlist)
        .options(joinedload(Wishlist.organization_user).joinedload(User.organization_application))
        .where(Wishlist.id == updated_id)
    )
    assert claimed_wish is not None
    return _to_user_claimed_out(claimed_wish)


def list_user_claimed_wishes(db: Session, user_id: uuid.UUID) -> list[UserClaimedWishOut]:
    wishes = db.scalars(
        select(Wishlist)
        .options(joinedload(Wishlist.organization_user).joinedload(User.organization_application))
        .where(Wishlist.claimed_by_user_id == user_id)
        .order_by(Wishlist.claimed_at.desc())
    ).all()
    return [_to_user_claimed_out(w) for w in wishes]


def confirm_wish_received(
    db: Session,
    wish_id: uuid.UUID,
    organization_user_id: uuid.UUID,
) -> WishlistOut:
    wish = db.scalar(
        select(Wishlist)
        .where(Wishlist.id == wish_id)
        .with_for_update()
    )
    if wish is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wish not found.")
    if wish.organization_user_id != organization_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owning organization can confirm receipt.",
        )
    if wish.status != WishStatus.CLAIMED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only claimed wishes can be confirmed as received.",
        )

    wish.status = WishStatus.FULFILLED.value
    wish.fulfilled_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(wish)
    return _to_wishlist_out(wish)


def mark_wish_not_received(
    db: Session,
    wish_id: uuid.UUID,
    organization_user_id: uuid.UUID,
) -> WishlistOut:
    wish = db.scalar(
        select(Wishlist)
        .where(Wishlist.id == wish_id)
        .with_for_update()
    )
    if wish is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wish not found.")
    if wish.organization_user_id != organization_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owning organization can mark a wish as not received.",
        )
    if wish.status != WishStatus.CLAIMED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only claimed wishes can be marked as not received.",
        )

    wish.status = WishStatus.AVAILABLE.value
    wish.claimed_by_user_id = None
    wish.expected_delivery_date = None
    wish.expected_delivery_time = None
    wish.claimed_at = None
    wish.fulfilled_at = None
    wish.not_received_count += 1
    db.commit()
    db.refresh(wish)
    return _to_wishlist_out(wish)
