import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.wishlist import Wishlist


def create_wishlist(
    db: Session,
    organization_user_id: uuid.UUID,
    title: str,
    description: str,
    address: str,
    image_path: str | None = None,
) -> Wishlist:
    wishlist = Wishlist(
        organization_user_id=organization_user_id,
        title=title.strip(),
        description=description.strip(),
        address=address.strip(),
        image_path=image_path,
    )
    db.add(wishlist)
    db.commit()
    db.refresh(wishlist)
    return wishlist


def list_organization_wishlists(
    db: Session,
    organization_user_id: uuid.UUID,
) -> list[Wishlist]:
    stmt = (
        select(Wishlist)
        .where(Wishlist.organization_user_id == organization_user_id)
        .order_by(Wishlist.created_at.desc())
    )
    return list(db.scalars(stmt).all())
