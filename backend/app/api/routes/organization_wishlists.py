from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.delivery_address import DeliveryAddress
from app.models.user import User, UserRole
from app.models.wishlist import WishStatus
from app.schemas.address import format_full_delivery_address
from app.schemas.location import LocationData
from app.schemas.wishlist import PaginatedWishlistsOut, WishlistOut
from app.services.storage_service import get_storage_backend
from app.services.wishlist_service import (
    confirm_wish_received,
    create_wishlist,
    delete_organization_wish,
    list_organization_wishlists,
    list_organization_wishlists_paginated,
    mark_wish_not_received,
    update_organization_wish,
)

router = APIRouter(prefix="/organization", tags=["organization"])


def _parse_optional_location(
    location_place_id: str | None,
    location_formatted: str | None,
    location_city: str | None,
    location_state: str | None,
    location_country: str | None,
    location_latitude: float | None,
    location_longitude: float | None,
) -> LocationData | None:
    if not any(
        val is not None and (not isinstance(val, str) or val.strip() != "")
        for val in (
            location_place_id,
            location_formatted,
            location_city,
            location_state,
            location_country,
            location_latitude,
            location_longitude,
        )
    ):
        return None
    try:
        return LocationData(
            place_id=location_place_id,
            formatted_address=location_formatted,
            city=location_city,
            state=location_state,
            country=location_country,
            latitude=location_latitude,
            longitude=location_longitude,
        )
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors()[0].get("msg", "Invalid location data."),
        ) from exc


@router.post("/wishlists", response_model=WishlistOut, status_code=status.HTTP_201_CREATED)
async def submit_wishlist(
    title: str = Form(..., min_length=2, max_length=255),
    description: str | None = Form(default=None, max_length=2000),
    approximate_price: Decimal = Form(..., gt=0),
    address: str | None = Form(default=None, max_length=500),
    address_details: str | None = Form(default=None, max_length=500),
    recipient_name: str | None = Form(default=None, max_length=255),
    address_line1: str | None = Form(default=None, max_length=500),
    area_locality: str | None = Form(default=None, max_length=255),
    postal_code: str | None = Form(default=None, max_length=32),
    landmark: str | None = Form(default=None, max_length=255),
    contact_phone: str | None = Form(default=None, max_length=32),
    location_place_id: str | None = Form(default=None, max_length=255),
    location_formatted: str | None = Form(default=None, max_length=500),
    location_city: str | None = Form(default=None, max_length=120),
    location_state: str | None = Form(default=None, max_length=120),
    location_country: str | None = Form(default=None, max_length=120),
    location_latitude: float | None = Form(default=None),
    location_longitude: float | None = Form(default=None),
    image: UploadFile | None = File(default=None),
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> WishlistOut:
    if address is not None and not address.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Delivery address cannot be blank.",
        )

    resolved_address = (address or "").strip()
    if not resolved_address and address_line1 and address_line1.strip():
        resolved_address = format_full_delivery_address(
            recipient_name=recipient_name,
            address_line1=address_line1.strip(),
            area_locality=area_locality,
            city=location_city,
            state=location_state,
            postal_code=postal_code,
            country=location_country,
            landmark=landmark,
            phone=contact_phone,
        )

    if not resolved_address and address is None and address_line1 is None:
        saved_addr = db.scalar(
            select(DeliveryAddress).where(DeliveryAddress.user_id == organization_user.id)
        )
        if saved_addr is not None:
            recipient_name = recipient_name or saved_addr.recipient_name
            address_line1 = address_line1 or saved_addr.address_line1
            area_locality = area_locality or saved_addr.area_locality
            location_city = location_city or saved_addr.city
            location_state = location_state or saved_addr.state
            postal_code = postal_code or saved_addr.postal_code
            location_country = location_country or saved_addr.country
            landmark = landmark or saved_addr.landmark
            contact_phone = contact_phone or saved_addr.phone
            resolved_address = format_full_delivery_address(
                recipient_name=recipient_name,
                address_line1=saved_addr.address_line1,
                area_locality=area_locality,
                city=location_city,
                state=location_state,
                postal_code=postal_code,
                country=location_country,
                landmark=landmark,
                phone=contact_phone,
            )

    if not title.strip() or len(resolved_address) < 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Item name and organization address (at least 5 characters) are required. Save your organization address in Add / Edit Address first.",
        )

    location = _parse_optional_location(
        location_place_id=location_place_id,
        location_formatted=location_formatted,
        location_city=location_city,
        location_state=location_state,
        location_country=location_country,
        location_latitude=location_latitude,
        location_longitude=location_longitude,
    )

    image_path: str | None = None
    if image is not None and image.filename:
        storage = get_storage_backend(settings)
        image_path = await storage.save_wishlist_image(image)

    return create_wishlist(
        db=db,
        organization_user_id=organization_user.id,
        title=title,
        description=description,
        approximate_price=approximate_price,
        address=resolved_address,
        address_details=address_details,
        recipient_name=recipient_name,
        address_line1=address_line1,
        area_locality=area_locality,
        postal_code=postal_code,
        landmark=landmark,
        contact_phone=contact_phone,
        location=location,
        image_path=image_path,
    )


@router.get("/wishlists", response_model=list[WishlistOut])
def get_organization_wishlists(
    wish_status: WishStatus | None = Query(default=None, alias="status"),
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> list[WishlistOut]:
    return list_organization_wishlists(
        db=db,
        organization_user_id=organization_user.id,
        status_filter=wish_status,
    )


@router.get("/wishlists/paginated", response_model=PaginatedWishlistsOut)
def get_organization_wishlists_paginated(
    wish_status: WishStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=6, ge=1, le=50),
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> PaginatedWishlistsOut:
    return list_organization_wishlists_paginated(
        db=db,
        organization_user_id=organization_user.id,
        status_filter=wish_status,
        page=page,
        page_size=page_size,
    )


@router.patch("/wishlists/{wish_id}", response_model=WishlistOut)
async def edit_organization_wish(
    wish_id: uuid.UUID,
    title: str | None = Form(default=None, min_length=2, max_length=255),
    description: str | None = Form(default=None, max_length=2000),
    approximate_price: Decimal | None = Form(default=None, gt=0),
    address: str | None = Form(default=None, min_length=5, max_length=500),
    address_details: str | None = Form(default=None, max_length=500),
    recipient_name: str | None = Form(default=None, max_length=255),
    address_line1: str | None = Form(default=None, max_length=500),
    area_locality: str | None = Form(default=None, max_length=255),
    postal_code: str | None = Form(default=None, max_length=32),
    landmark: str | None = Form(default=None, max_length=255),
    contact_phone: str | None = Form(default=None, max_length=32),
    location_place_id: str | None = Form(default=None, max_length=255),
    location_formatted: str | None = Form(default=None, max_length=500),
    location_city: str | None = Form(default=None, max_length=120),
    location_state: str | None = Form(default=None, max_length=120),
    location_country: str | None = Form(default=None, max_length=120),
    location_latitude: float | None = Form(default=None),
    location_longitude: float | None = Form(default=None),
    clear_location: bool = Form(default=False),
    image: UploadFile | None = File(default=None),
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> WishlistOut:
    location = _parse_optional_location(
        location_place_id=location_place_id,
        location_formatted=location_formatted,
        location_city=location_city,
        location_state=location_state,
        location_country=location_country,
        location_latitude=location_latitude,
        location_longitude=location_longitude,
    )
    image_path: str | None = None
    if image is not None and image.filename:
        storage = get_storage_backend(settings)
        image_path = await storage.save_wishlist_image(image)

    return update_organization_wish(
        db=db,
        wish_id=wish_id,
        organization_user_id=organization_user.id,
        title=title,
        description=description,
        description_provided=description is not None,
        approximate_price=approximate_price,
        address=address,
        address_details=address_details,
        address_details_provided=address_details is not None,
        recipient_name=recipient_name,
        address_line1=address_line1,
        area_locality=area_locality,
        postal_code=postal_code,
        landmark=landmark,
        contact_phone=contact_phone,
        structured_address_provided=any(
            v is not None
            for v in (recipient_name, address_line1, area_locality, postal_code, landmark, contact_phone)
        ),
        location=location,
        location_provided=clear_location or location is not None,
        image_path=image_path,
    )


@router.delete("/wishlists/{wish_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_organization_wish(
    wish_id: uuid.UUID,
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> Response:
    delete_organization_wish(db=db, wish_id=wish_id, organization_user_id=organization_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/wishlists/{wish_id}/confirm-received", response_model=WishlistOut)
def confirm_received(
    wish_id: uuid.UUID,
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> WishlistOut:
    return confirm_wish_received(db=db, wish_id=wish_id, organization_user_id=organization_user.id)


@router.post("/wishlists/{wish_id}/not-received", response_model=WishlistOut)
def mark_not_received(
    wish_id: uuid.UUID,
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> WishlistOut:
    return mark_wish_not_received(db=db, wish_id=wish_id, organization_user_id=organization_user.id)
