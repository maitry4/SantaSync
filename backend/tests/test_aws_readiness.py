import asyncio
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from types import SimpleNamespace
import uuid

from botocore.exceptions import ClientError
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient
import jwt
from PIL import Image
import pytest
from sqlalchemy import func, select
from starlette.datastructures import Headers

from app.core.config import Settings, get_settings
from app.db.session import SessionLocal
from app.lambda_handler import handler as lambda_handler
from app.main import app
from app.models.user import User, UserRole
from app.scripts.reset_db import assert_safe_dev_environment
from app.scripts.seed_demo import DEMO_ORGANIZATIONS, DEMO_STORY_USERS, seed_demo_accounts
from app.services.auth_provider import AuthIdentity, CognitoAuthProvider
from app.services.storage_service import S3StorageBackend


def _make_png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=(200, 48, 43)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeS3Client:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], tuple[bytes, str]] = {}

    def put_object(self, Bucket: str, Key: str, Body: bytes, ContentType: str, **_kwargs):
        self.objects[(Bucket, Key)] = (Body, ContentType)

    def get_object(self, Bucket: str, Key: str):
        if (Bucket, Key) not in self.objects:
            raise ClientError(
                {"Error": {"Code": "NoSuchKey", "Message": "Not found"}},
                "GetObject",
            )
        data, content_type = self.objects[(Bucket, Key)]
        return {"Body": BytesIO(data), "ContentType": content_type}

    def delete_object(self, Bucket: str, Key: str):
        self.objects.pop((Bucket, Key), None)

    def generate_presigned_url(self, _op: str, Params: dict[str, str], ExpiresIn: int = 900) -> str:
        return f"https://{Params['Bucket']}.s3.amazonaws.com/{Params['Key']}?X-Amz-Expires={ExpiresIn}"


def test_reset_safeguards_reject_production_and_rds(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.scripts.reset_db.get_settings",
        lambda: Settings(ENV="production"),
    )
    with pytest.raises(RuntimeError, match="ENV must be 'development'"):
        assert_safe_dev_environment()

    monkeypatch.setattr(
        "app.scripts.reset_db.get_settings",
        lambda: Settings(
            ENV="development",
            DATABASE_URL="postgresql+psycopg2://u:p@santasync.abc123.ap-south-1.rds.amazonaws.com:5432/santasync",
        ),
    )
    with pytest.raises(RuntimeError, match="Amazon RDS"):
        assert_safe_dev_environment()


def test_seed_demo_is_idempotent_and_dev_login_authenticates_seeded_only() -> None:
    first = seed_demo_accounts()
    second = seed_demo_accounts()
    assert len(first["admins"]) == 1
    assert len(first["users"]) == 7
    assert len(first["organizations"]) == 3
    assert first == second

    with SessionLocal() as db:
        story_emails = [u["email"] for u in DEMO_STORY_USERS]
        org_emails = [o["email"] for o in DEMO_ORGANIZATIONS]
        story_count = db.scalar(select(func.count(User.id)).where(User.email.in_(story_emails)))
        org_count = db.scalar(select(func.count(User.id)).where(User.email.in_(org_emails)))
        assert story_count == 7
        assert org_count == 3

    client = TestClient(app)

    # Valid seeded story user
    res_user = client.post(
        "/api/auth/dev-login",
        json={"name": "Doraemon", "email": "doraemon@demo.santasync.example.com"},
    )
    assert res_user.status_code == 200
    assert res_user.json()["user"]["role"] == UserRole.USER.value

    # Valid seeded organization
    res_org = client.post(
        "/api/auth/dev-login",
        json={
            "name": "Palna — Delhi Council for Child Welfare",
            "email": "palna@org.santasync.example.com",
        },
    )
    assert res_org.status_code == 200
    assert res_org.json()["user"]["role"] == UserRole.ORGANIZATION.value

    # Unknown account must be rejected
    res_unknown = client.post(
        "/api/auth/dev-login",
        json={"name": "Random Stranger", "email": "stranger@example.com"},
    )
    assert res_unknown.status_code == 401

    # Mismatched name for seeded email must be rejected
    res_mismatch = client.post(
        "/api/auth/dev-login",
        json={"name": "Wrong Name", "email": "nobita@demo.santasync.example.com"},
    )
    assert res_mismatch.status_code == 401


def test_s3_storage_backend_wishlist_memory_and_presigned_urls() -> None:
    fake_s3 = _FakeS3Client()
    backend = S3StorageBackend(
        bucket_name="santasync-test-bucket",
        region="ap-south-1",
        max_size_bytes=5 * 1024 * 1024,
        client=fake_s3,
    )

    png_bytes = _make_png_bytes()
    wish_upload = UploadFile(
        file=BytesIO(png_bytes),
        filename="gift.png",
        headers=Headers({"content-type": "image/png"}),
    )
    wish_path = asyncio.run(backend.save_wishlist_image(wish_upload))
    assert wish_path.startswith("/uploads/wishlists/")
    filename = wish_path.split("/")[-1]
    presigned = backend.generate_wishlist_presigned_url(filename)
    assert "santasync-test-bucket.s3.amazonaws.com/wishlists/" in presigned

    event_id = uuid.uuid4()
    mem_upload = UploadFile(
        file=BytesIO(png_bytes),
        filename="self.png",
        headers=Headers({"content-type": "image/png"}),
    )
    mem_key = asyncio.run(backend.save_memory_image(event_id, mem_upload))
    assert mem_key.startswith(f"memories/{event_id}/")

    loaded_bytes, media_type = backend.read_memory_image(mem_key)
    assert loaded_bytes == png_bytes
    assert media_type == "image/png"

    backend.delete_memory_image(mem_key)
    with pytest.raises(HTTPException) as not_found:
        backend.read_memory_image(mem_key)
    assert not_found.value.status_code == 404


def test_lambda_mangum_health_check() -> None:
    event = {
        "version": "2.0",
        "routeKey": "GET /api/health",
        "rawPath": "/api/health",
        "rawQueryString": "",
        "headers": {"host": "api.example.com"},
        "requestContext": {
            "http": {
                "method": "GET",
                "path": "/api/health",
                "protocol": "HTTP/1.1",
                "sourceIp": "127.0.0.1",
                "userAgent": "pytest",
            },
            "stage": "$default",
        },
        "isBase64Encoded": False,
    }
    loop = asyncio.new_event_loop()
    try:
        asyncio.set_event_loop(loop)
        resp = lambda_handler(event, {})
    finally:
        asyncio.set_event_loop(None)
        loop.close()
    assert resp["statusCode"] == 200
    assert json.loads(resp["body"]) == {"status": "ok"}


def test_cognito_session_cookie_exchange(monkeypatch: pytest.MonkeyPatch) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    now = datetime.now(timezone.utc)
    sub = f"cognito-sub-{uuid.uuid4()}"
    email = f"cog-{uuid.uuid4()}@example.com"

    id_token = jwt.encode(
        {
            "iss": "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_TestPool",
            "aud": "client-xyz",
            "sub": sub,
            "email": email,
            "name": "Cognito User",
            "email_verified": True,
            "token_use": "id",
            "iat": now,
            "exp": now + timedelta(minutes=30),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-kid"},
    )

    class _FakeJWK:
        def get_signing_key_from_jwt(self, _tok: str):
            return SimpleNamespace(key=public_key)

    cog_settings = Settings(
        ENV="development",
        AUTH_PROVIDER="cognito",
        COGNITO_REGION="ap-south-1",
        COGNITO_USER_POOL_ID="ap-south-1_TestPool",
        COGNITO_APP_CLIENT_ID="client-xyz",
        COGNITO_DOMAIN="santasync-test.auth.ap-south-1.amazoncognito.com",
    )
    provider = CognitoAuthProvider(
        region="ap-south-1",
        user_pool_id="ap-south-1_TestPool",
        app_client_id="client-xyz",
        cognito_domain="santasync-test.auth.ap-south-1.amazoncognito.com",
        jwk_client=_FakeJWK(),  # type: ignore[arg-type]
    )

    app.dependency_overrides[get_settings] = lambda: cog_settings
    monkeypatch.setattr("app.api.routes.auth.get_auth_provider", lambda _s: provider)

    client = TestClient(app)
    try:
        res = client.post("/api/auth/cognito-session", json={"token": id_token})
        assert res.status_code == 200
        assert res.json()["user"]["email"] == email
        assert res.json()["user"]["role"] == UserRole.USER.value
        assert "santasync_session" in res.cookies
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as db:
            u = db.scalar(select(User).where(User.email == email))
            if u is not None:
                db.delete(u)
                db.commit()
