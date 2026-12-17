from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.user import User, UserRole
from app.services.auth_provider import AuthIdentity


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_or_create_user_from_identity(
    db: Session,
    identity: AuthIdentity,
    settings: Settings,
) -> User:
    normalized_email = normalize_email(identity.email)

    # 1. Primary lookup: stable provider subject ID
    user = db.scalar(select(User).where(User.cognito_sub == identity.sub))
    if user is not None:
        return user

    # 2. Fallback lookup by normalized email (used for first-login linking of seeded admin accounts)
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is not None:
        if user.cognito_sub is not None and user.cognito_sub != identity.sub:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account identity mismatch.",
            )

        if user.role == UserRole.ADMIN.value:
            if not identity.email_verified or normalized_email not in settings.normalized_admin_emails:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Admin identity could not be verified.",
                )

        user.cognito_sub = identity.sub
        if identity.name.strip():
            user.name = identity.name.strip()
        db.commit()
        db.refresh(user)
        return user

    # 3. First-time login -> always create as normal user (never admin)
    new_user = User(
        cognito_sub=identity.sub,
        name=identity.name.strip() or normalized_email.split("@")[0],
        email=normalized_email,
        role=UserRole.USER.value,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user
