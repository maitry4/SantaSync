from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.delivery_address import DeliveryAddress
from app.models.user import User
from app.schemas.address import DeliveryAddressInput, DeliveryAddressOut

router = APIRouter(prefix="/addresses", tags=["addresses"])


def upsert_user_delivery_address(
    db: Session,
    user_id,
    payload: DeliveryAddressInput,
) -> DeliveryAddress:
    existing = db.scalar(select(DeliveryAddress).where(DeliveryAddress.user_id == user_id))
    if existing is None:
        existing = DeliveryAddress(
            user_id=user_id,
            recipient_name=payload.recipient_name,
            address_line1=payload.address_line1,
            area_locality=payload.area_locality,
            city=payload.city,
            state=payload.state,
            postal_code=payload.postal_code,
            country=payload.country,
            landmark=payload.landmark,
            phone=payload.phone,
            place_id=payload.place_id,
            formatted_address=payload.formatted_address,
            latitude=payload.latitude,
            longitude=payload.longitude,
        )
        db.add(existing)
    else:
        existing.recipient_name = payload.recipient_name
        existing.address_line1 = payload.address_line1
        existing.area_locality = payload.area_locality
        existing.city = payload.city
        existing.state = payload.state
        existing.postal_code = payload.postal_code
        existing.country = payload.country
        existing.landmark = payload.landmark
        existing.phone = payload.phone
        existing.place_id = payload.place_id
        existing.formatted_address = payload.formatted_address
        existing.latitude = payload.latitude
        existing.longitude = payload.longitude

    db.commit()
    db.refresh(existing)
    return existing


@router.get("/me", response_model=DeliveryAddressOut | None)
def get_my_delivery_address(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeliveryAddressOut | None:
    return db.scalar(select(DeliveryAddress).where(DeliveryAddress.user_id == current_user.id))


@router.put("/me", response_model=DeliveryAddressOut)
def save_my_delivery_address(
    payload: DeliveryAddressInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeliveryAddressOut:
    return upsert_user_delivery_address(db=db, user_id=current_user.id, payload=payload)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_delivery_address(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    existing = db.scalar(select(DeliveryAddress).where(DeliveryAddress.user_id == current_user.id))
    if existing is not None:
        db.delete(existing)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
