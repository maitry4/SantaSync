import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.organization_application import ApplicationStatus, OrganizationApplication
from app.models.user import User, UserRole
from app.schemas.organization import AdminApplicationOut
from app.services.organization_service import approve_application, list_applications, reject_application

router = APIRouter(prefix="/admin", tags=["admin"])


def _to_admin_out(app: OrganizationApplication) -> AdminApplicationOut:
    return AdminApplicationOut(
        id=app.id,
        organization_name=app.organization_name,
        description=app.description,
        recipient_name=app.recipient_name,
        address_line1=app.address_line1,
        area_locality=app.area_locality,
        postal_code=app.postal_code,
        landmark=app.landmark,
        contact_phone=app.contact_phone,
        location_formatted=app.location_formatted,
        city=app.city,
        state=app.state,
        country=app.country,
        status=ApplicationStatus(app.status),
        created_at=app.created_at,
        reviewed_at=app.reviewed_at,
        applicant_name=app.user.name,
        applicant_email=app.user.email,
    )


@router.get("/applications", response_model=list[AdminApplicationOut])
def get_applications(
    status: ApplicationStatus | None = Query(default=ApplicationStatus.PENDING),
    _admin: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[AdminApplicationOut]:
    apps = list_applications(db, status_filter=status)
    return [_to_admin_out(app) for app in apps]


@router.patch("/applications/{application_id}/approve", response_model=AdminApplicationOut)
def approve_organization_application(
    application_id: uuid.UUID,
    _admin: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminApplicationOut:
    app = approve_application(db, application_id)
    return _to_admin_out(app)


@router.patch("/applications/{application_id}/reject", response_model=AdminApplicationOut)
def reject_organization_application(
    application_id: uuid.UUID,
    _admin: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminApplicationOut:
    app = reject_application(db, application_id)
    return _to_admin_out(app)
