from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.wishlist import WishlistOut
from app.services.storage_service import get_storage_backend
from app.services.wishlist_service import create_wishlist, list_organization_wishlists

router = APIRouter(prefix="/organization", tags=["organization"])


@router.post("/wishlists", response_model=WishlistOut, status_code=status.HTTP_201_CREATED)
async def submit_wishlist(
    title: str = Form(..., min_length=2, max_length=255),
    description: str = Form(..., min_length=5, max_length=2000),
    address: str = Form(..., min_length=5, max_length=500),
    image: UploadFile | None = File(default=None),
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> WishlistOut:
    if not title.strip() or not description.strip() or not address.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Title, description, and address cannot be blank.",
        )

    image_path: str | None = None
    if image is not None and image.filename:
        storage = get_storage_backend(settings)
        image_path = await storage.save_wishlist_image(image)

    wishlist = create_wishlist(
        db=db,
        organization_user_id=organization_user.id,
        title=title,
        description=description,
        address=address,
        image_path=image_path,
    )
    return wishlist


@router.get("/wishlists", response_model=list[WishlistOut])
def get_organization_wishlists(
    organization_user: User = Depends(require_role(UserRole.ORGANIZATION)),
    db: Session = Depends(get_db),
) -> list[WishlistOut]:
    return list_organization_wishlists(db=db, organization_user_id=organization_user.id)
