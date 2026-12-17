import hashlib

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import AuthMeResponse, DevLoginRequest, DevLoginResponse, ProfileLocationUpdateRequest, UserOut
from app.services.auth_provider import AuthIdentity, DevAuthProvider
from app.services.organization_service import get_user_application
from app.services.user_service import get_or_create_user_from_identity, normalize_email

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=AuthMeResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AuthMeResponse:
    application = get_user_application(db, current_user.id)
    return AuthMeResponse(user=current_user, organization_application=application)


@router.patch("/profile", response_model=UserOut)
def update_profile_location(
    payload: ProfileLocationUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    if payload.location is None:
        current_user.location_place_id = None
        current_user.location_formatted = None
        current_user.city = None
        current_user.state = None
        current_user.country = None
        current_user.show_city_to_participants = False
    else:
        current_user.location_place_id = payload.location.place_id
        current_user.location_formatted = payload.location.formatted_address
        current_user.city = payload.location.city
        current_user.state = payload.location.state
        current_user.country = payload.location.country
        current_user.show_city_to_participants = payload.show_city_to_participants

    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/logout")
def logout(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    response.delete_cookie(
        key=settings.AUTH_COOKIE_NAME,
        httponly=True,
        samesite="lax",
    )
    return {"message": "Signed out successfully."}


if get_settings().is_dev_auth_enabled:

    @router.post("/dev-login", response_model=DevLoginResponse)
    def dev_login(
        payload: DevLoginRequest,
        response: Response,
        db: Session = Depends(get_db),
        settings: Settings = Depends(get_settings),
    ) -> DevLoginResponse:
        if not settings.is_dev_auth_enabled:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Not found.",
            )

        normalized_email = normalize_email(payload.email)
        stable_sub = payload.sub.strip() if payload.sub and payload.sub.strip() else (
            f"dev-google-{hashlib.sha256(normalized_email.encode('utf-8')).hexdigest()[:24]}"
        )
        identity = AuthIdentity(
            sub=stable_sub,
            email=normalized_email,
            name=payload.name.strip(),
            email_verified=True,
        )
        user = get_or_create_user_from_identity(db=db, identity=identity, settings=settings)
        provider = DevAuthProvider(
            secret=settings.DEV_AUTH_SECRET,
            expire_minutes=settings.AUTH_TOKEN_EXPIRE_MINUTES,
        )
        token = provider.issue_token(identity)

        response.set_cookie(
            key=settings.AUTH_COOKIE_NAME,
            value=token,
            httponly=True,
            samesite="lax",
            secure=False,
            max_age=settings.AUTH_TOKEN_EXPIRE_MINUTES * 60,
        )

        application = get_user_application(db, user.id)
        return DevLoginResponse(
            access_token=token,
            user=user,
            organization_application=application,
        )
