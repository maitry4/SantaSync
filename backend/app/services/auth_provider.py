from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Protocol

import jwt
from fastapi import HTTPException, status

from app.core.config import Settings


@dataclass(frozen=True)
class AuthIdentity:
    sub: str
    email: str
    name: str
    email_verified: bool = True


class AuthProvider(Protocol):
    def verify_token(self, token: str) -> AuthIdentity:
        ...


class DevAuthProvider:
    """Development-only mock Google auth provider using locally signed HS256 JWTs."""

    ISSUER = "santasync-dev"

    def __init__(self, secret: str, expire_minutes: int) -> None:
        self._secret = secret
        self._expire_minutes = expire_minutes

    def issue_token(self, identity: AuthIdentity) -> str:
        now = datetime.now(timezone.utc)
        payload = {
            "iss": self.ISSUER,
            "sub": identity.sub,
            "email": identity.email,
            "name": identity.name,
            "email_verified": identity.email_verified,
            "iat": now,
            "exp": now + timedelta(minutes=self._expire_minutes),
        }
        return jwt.encode(payload, self._secret, algorithm="HS256")

    def verify_token(self, token: str) -> AuthIdentity:
        try:
            payload = jwt.decode(
                token,
                self._secret,
                algorithms=["HS256"],
                issuer=self.ISSUER,
                options={"require": ["sub", "email", "name", "exp"]},
            )
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please sign in again.",
            ) from exc
        except jwt.PyJWTError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credential.",
            ) from exc

        return AuthIdentity(
            sub=str(payload["sub"]),
            email=str(payload["email"]),
            name=str(payload["name"]),
            email_verified=bool(payload.get("email_verified", False)),
        )


class CognitoAuthProvider:
    """
    Production AWS Cognito JWT verifier placeholder.
    When deploying to AWS, verify RS256 ID/access tokens against Cognito's JWKS endpoint:
    https://cognito-idp.{region}.amazonaws.com/{user_pool_id}/.well-known/jwks.json
    """

    def __init__(self, region: str, user_pool_id: str, app_client_id: str) -> None:
        self._region = region
        self._user_pool_id = user_pool_id
        self._app_client_id = app_client_id

    def verify_token(self, token: str) -> AuthIdentity:  # noqa: ARG002
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Cognito authentication is not configured in this local environment.",
        )


def get_auth_provider(settings: Settings) -> AuthProvider:
    if settings.is_dev_auth_enabled:
        return DevAuthProvider(
            secret=settings.DEV_AUTH_SECRET,
            expire_minutes=settings.AUTH_TOKEN_EXPIRE_MINUTES,
        )
    if settings.AUTH_PROVIDER == "cognito":
        return CognitoAuthProvider(
            region=settings.COGNITO_REGION,
            user_pool_id=settings.COGNITO_USER_POOL_ID,
            app_client_id=settings.COGNITO_APP_CLIENT_ID,
        )
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Invalid authentication provider configuration.",
    )
