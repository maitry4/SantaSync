import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.wishlist import ClaimWishRequest, PaginatedPublicWishesOut, PublicWishOut, UserClaimedWishOut
from app.services.wishlist_service import (
    claim_wish,
    list_available_wishes,
    list_available_wishes_paginated,
    list_user_claimed_wishes,
)

router = APIRouter(prefix="/wishes", tags=["wishes"])


@router.get("/available", response_model=list[PublicWishOut])
def get_available_wishes(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PublicWishOut]:
    return list_available_wishes(db=db)


@router.get("/available/paginated", response_model=PaginatedPublicWishesOut)
def get_available_wishes_paginated(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=6, ge=1, le=50),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedPublicWishesOut:
    return list_available_wishes_paginated(db=db, page=page, page_size=page_size)


@router.get("/my-claims", response_model=list[UserClaimedWishOut])
def get_my_claimed_wishes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserClaimedWishOut]:
    return list_user_claimed_wishes(db=db, user_id=current_user.id)


@router.post("/{wish_id}/claim", response_model=UserClaimedWishOut)
def claim_available_wish(
    wish_id: uuid.UUID,
    payload: ClaimWishRequest,
    current_user: User = Depends(require_role(UserRole.USER)),
    db: Session = Depends(get_db),
) -> UserClaimedWishOut:
    return claim_wish(
        db=db,
        wish_id=wish_id,
        claiming_user=current_user,
        expected_delivery_date=payload.expected_delivery_date,
        expected_delivery_time=payload.expected_delivery_time,
    )
