from collections.abc import Generator
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

_is_lambda = bool(os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))

engine_kwargs: dict[str, object] = {
    "pool_pre_ping": True,
    "pool_recycle": 300,
}

if _is_lambda:
    # Keep per-container DB connections minimal in AWS Lambda to protect RDS max_connections
    engine_kwargs["pool_size"] = 1
    engine_kwargs["max_overflow"] = 1

engine = create_engine(settings.DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
