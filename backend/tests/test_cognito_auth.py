from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
import jwt
import pytest

from app.core.config import Settings
from app.services.auth_provider import CognitoAuthProvider, get_auth_provider


def _generate_rsa_keypair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    return private_key, public_key


class _FakeJWKClient:
    def __init__(self, public_key):
        self._public_key = public_key

    def get_signing_key_from_jwt(self, _token: str):
        return SimpleNamespace(key=self._public_key)


def test_cognito_verifies_access_token_and_userinfo(monkeypatch: pytest.MonkeyPatch) -> None:
    priv, pub = _generate_rsa_keypair()
    provider = CognitoAuthProvider(
        region="ap-south-1",
        user_pool_id="ap-south-1_TestPool",
        app_client_id="client-123",
        cognito_domain="santasync-test.auth.ap-south-1.amazoncognito.com",
        jwk_client=_FakeJWKClient(pub),  # type: ignore[arg-type]
    )

    now = datetime.now(timezone.utc)
    access_token = jwt.encode(
        {
            "iss": "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_TestPool",
            "sub": "google-sub-001",
            "client_id": "client-123",
            "token_use": "access",
            "iat": now,
            "exp": now + timedelta(minutes=30),
        },
        priv,
        algorithm="RS256",
        headers={"kid": "test-kid"},
    )

    monkeypatch.setattr(
        provider,
        "_fetch_userinfo",
        lambda _tok: {
            "sub": "google-sub-001",
            "email": "Alice@Example.com",
            "name": "Alice Claus",
            "email_verified": "true",
        },
    )

    identity = provider.verify_token(access_token)
    assert identity.sub == "google-sub-001"
    assert identity.email == "alice@example.com"
    assert identity.name == "Alice Claus"
    assert identity.email_verified is True


def test_cognito_rejects_expired_wrong_issuer_and_wrong_client() -> None:
    priv, pub = _generate_rsa_keypair()
    provider = CognitoAuthProvider(
        region="ap-south-1",
        user_pool_id="ap-south-1_TestPool",
        app_client_id="client-123",
        cognito_domain="santasync-test.auth.ap-south-1.amazoncognito.com",
        jwk_client=_FakeJWKClient(pub),  # type: ignore[arg-type]
    )
    now = datetime.now(timezone.utc)

    expired = jwt.encode(
        {
            "iss": "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_TestPool",
            "sub": "sub-1",
            "client_id": "client-123",
            "token_use": "access",
            "exp": now - timedelta(minutes=5),
        },
        priv,
        algorithm="RS256",
    )
    with pytest.raises(HTTPException) as exc1:
        provider.verify_token(expired)
    assert exc1.value.status_code == 401

    wrong_client = jwt.encode(
        {
            "iss": "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_TestPool",
            "sub": "sub-1",
            "client_id": "other-client",
            "token_use": "access",
            "exp": now + timedelta(minutes=10),
        },
        priv,
        algorithm="RS256",
    )
    with pytest.raises(HTTPException) as exc2:
        provider.verify_token(wrong_client)
    assert exc2.value.status_code == 401

    wrong_issuer = jwt.encode(
        {
            "iss": "https://evil.example.com",
            "sub": "sub-1",
            "client_id": "client-123",
            "token_use": "access",
            "exp": now + timedelta(minutes=10),
        },
        priv,
        algorithm="RS256",
    )
    with pytest.raises(HTTPException) as exc3:
        provider.verify_token(wrong_issuer)
    assert exc3.value.status_code == 401


def test_production_never_enables_dev_auth() -> None:
    prod_settings = Settings(
        ENV="production",
        AUTH_PROVIDER="dev",
    )
    assert prod_settings.is_dev_auth_enabled is False
    with pytest.raises(HTTPException) as exc:
        get_auth_provider(prod_settings)
    assert exc.value.status_code == 500
