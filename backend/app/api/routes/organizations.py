from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.organization import OrganizationApplicationOut, OrganizationApplyRequest
from app.services.organization_service import get_user_application, submit_organization_application

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.post("/apply", response_model=OrganizationApplicationOut, status_code=status.HTTP_201_CREATED)
def apply_as_organization(
    payload: OrganizationApplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrganizationApplicationOut:
    application = submit_organization_application(
        db=db,
        user=current_user,
        organization_name=payload.organization_name,
        description=payload.description,
        location=payload.location,
        delivery_address=payload.delivery_address,
    )
    return application


@router.get("/application-status", response_model=OrganizationApplicationOut | None)
def get_application_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrganizationApplicationOut | None:
    return get_user_application(db, current_user.id)
