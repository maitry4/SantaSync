from datetime import datetime, timezone
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.organization_application import ApplicationStatus, OrganizationApplication
from app.models.user import User, UserRole
from app.schemas.location import LocationData


def get_user_application(db: Session, user_id: uuid.UUID) -> OrganizationApplication | None:
    return db.scalar(
        select(OrganizationApplication).where(OrganizationApplication.user_id == user_id)
    )


def submit_organization_application(
    db: Session,
    user: User,
    organization_name: str,
    description: str | None,
    location: LocationData | None = None,
) -> OrganizationApplication:
    if user.role == UserRole.ORGANIZATION.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your account already has organization privileges.",
        )
    if user.role == UserRole.ADMIN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admin accounts cannot apply as an organization.",
        )

    existing = get_user_application(db, user.id)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted an organization application.",
        )

    application = OrganizationApplication(
        user_id=user.id,
        organization_name=organization_name.strip(),
        description=description.strip() if description and description.strip() else None,
        location_place_id=location.place_id if location else None,
        location_formatted=location.formatted_address if location else None,
        city=location.city if location else None,
        state=location.state if location else None,
        country=location.country if location else None,
        latitude=location.latitude if location else None,
        longitude=location.longitude if location else None,
        status=ApplicationStatus.PENDING.value,
    )
    db.add(application)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted an organization application.",
        ) from exc

    db.refresh(application)
    return application


def list_applications(
    db: Session,
    status_filter: ApplicationStatus | None = None,
) -> list[OrganizationApplication]:
    stmt = (
        select(OrganizationApplication)
        .options(joinedload(OrganizationApplication.user))
        .order_by(OrganizationApplication.created_at.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(OrganizationApplication.status == status_filter.value)
    return list(db.scalars(stmt).all())


def approve_application(db: Session, application_id: uuid.UUID) -> OrganizationApplication:
    application = db.scalar(
        select(OrganizationApplication)
        .where(OrganizationApplication.id == application_id)
        .with_for_update()
    )
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization application not found.",
        )
    if application.status == ApplicationStatus.APPROVED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application is already approved.",
        )

    application.status = ApplicationStatus.APPROVED.value
    application.reviewed_at = datetime.now(timezone.utc)
    if application.user.role != UserRole.ADMIN.value:
        application.user.role = UserRole.ORGANIZATION.value

    db.commit()
    db.refresh(application)
    return application


def reject_application(db: Session, application_id: uuid.UUID) -> OrganizationApplication:
    application = db.scalar(
        select(OrganizationApplication)
        .where(OrganizationApplication.id == application_id)
        .with_for_update()
    )
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization application not found.",
        )
    if application.status == ApplicationStatus.REJECTED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application is already rejected.",
        )

    application.status = ApplicationStatus.REJECTED.value
    application.reviewed_at = datetime.now(timezone.utc)
    # Keep user role as normal user
    if application.user.role != UserRole.ADMIN.value:
        application.user.role = UserRole.USER.value

    db.commit()
    db.refresh(application)
    return application
