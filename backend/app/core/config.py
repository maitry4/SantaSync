from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENV: Literal["development", "production"] = "development"
    DATABASE_URL: str = "postgresql+psycopg2://santasync:santasync_dev_password@localhost:5432/santasync"

    CORS_ORIGINS: list[str] = ["http://localhost:5173"]
    ADMIN_EMAILS: list[str] = ["admin@gmail.com"]

    AUTH_PROVIDER: Literal["dev", "cognito"] = "dev"
    DEV_AUTH_SECRET: str = "change-this-dev-only-secret-key-at-least-32-chars"
    AUTH_COOKIE_NAME: str = "santasync_session"
    AUTH_TOKEN_EXPIRE_MINUTES: int = 1440

    COGNITO_REGION: str = ""
    COGNITO_USER_POOL_ID: str = ""
    COGNITO_APP_CLIENT_ID: str = ""
    COGNITO_DOMAIN: str = ""

    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    LOCAL_UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB

    S3_BUCKET_NAME: str = ""
    S3_REGION: str = ""

    # Server-side Google Maps / Places API key (never exposed to frontend or stored in DB)
    GOOGLE_MAPS_API_KEY: str = ""
    LOCATION_PROVIDER_MODE: Literal["google", "mock"] = "mock"

    @field_validator("CORS_ORIGINS", "ADMIN_EMAILS", mode="before")
    @classmethod
    def split_csv(cls, value: object) -> list[str]:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        return []

    @property
    def normalized_admin_emails(self) -> set[str]:
        return {email.strip().lower() for email in self.ADMIN_EMAILS if email.strip()}

    @property
    def is_dev_auth_enabled(self) -> bool:
        return self.ENV == "development" and self.AUTH_PROVIDER == "dev"


@lru_cache
def get_settings() -> Settings:
    return Settings()
