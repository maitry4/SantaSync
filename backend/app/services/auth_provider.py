from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json
from typing import Protocol
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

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
    Production AWS Cognito RS256 JWT verifier using Cognito's JWKS endpoint:
    https://cognito-idp.{region}.amazonaws.com/{user_pool_id}/.well-known/jwks.json
    Supports both Cognito access tokens (with /oauth2/userInfo) and ID tokens.
    """

    def __init__(
        self,
        region: str,
        user_pool_id: str,
        app_client_id: str,
        cognito_domain: str = "",
        jwk_client: jwt.PyJWKClient | None = None,
    ) -> None:
        self._region = region.strip()
        self._user_pool_id = user_pool_id.strip()
        self._app_client_id = app_client_id.strip()
        self._cognito_domain = cognito_domain.strip().rstrip("/")
        if not self._region or not self._user_pool_id or not self._app_client_id:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Cognito authentication is not configured on the server.",
            )
        self._issuer = f"https://cognito-idp.{self._region}.amazonaws.com/{self._user_pool_id}"
        self._jwks_url = f"{self._issuer}/.well-known/jwks.json"
        self._jwk_client = jwk_client or jwt.PyJWKClient(
            self._jwks_url,
            cache_keys=True,
            lifespan=3600,
        )

    def _fetch_userinfo(self, access_token: str) -> dict[str, object]:
        if not self._cognito_domain:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Cognito userInfo domain is not configured for access-token verification.",
            )
        domain_url = (
            self._cognito_domain
            if self._cognito_domain.startswith("https://")
            else f"https://{self._cognito_domain}"
        )
        req = Request(
            f"{domain_url}/oauth2/userInfo",
            method="GET",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        try:
            with urlopen(req, timeout=6.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return data if isinstance(data, dict) else {}
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unable to verify Cognito user profile. Please sign in again.",
            ) from exc

    def verify_token(self, token: str) -> AuthIdentity:
        try:
            signing_key = self._jwk_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256"],
                issuer=self._issuer,
                options={"require": ["sub", "exp", "token_use"], "verify_aud": False},
            )
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please sign in again.",
            ) from exc
        except (jwt.PyJWTError, Exception) as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credential.",
            ) from exc

        token_use = payload.get("token_use")
        if token_use == "id":
            if payload.get("aud") != self._app_client_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid token audience.",
                )
            email = payload.get("email")
            name = payload.get("name") or payload.get("cognito:username") or email
            email_verified = bool(payload.get("email_verified", False))
        elif token_use == "access":
            if payload.get("client_id") != self._app_client_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid token client_id.",
                )
            email = payload.get("email")
            name = payload.get("name")
            email_verified = bool(payload.get("email_verified", False))
            if not email:
                userinfo = self._fetch_userinfo(token)
                email = userinfo.get("email")
                name = userinfo.get("name") or userinfo.get("username") or email
                email_verified = str(userinfo.get("email_verified", "false")).lower() == "true" or bool(
                    userinfo.get("email_verified") is True
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unsupported Cognito token_use.",
            )

        if not isinstance(email, str) or not email.strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authenticated token does not include an email address.",
            )

        display_name = str(name).strip() if isinstance(name, str) and name.strip() else email.split("@")[0]
        return AuthIdentity(
            sub=str(payload["sub"]),
            email=email.strip().lower(),
            name=display_name,
            email_verified=email_verified,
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
            cognito_domain=settings.COGNITO_DOMAIN,
        )
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Invalid authentication provider configuration.",
    )
