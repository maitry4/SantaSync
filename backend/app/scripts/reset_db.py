"""Development helper to truncate all application tables and re-seed admins."""
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.scripts.seed_admin import seed_admins


def reset_database() -> None:
    settings = get_settings()
    if settings.ENV != "development":
        raise RuntimeError("reset_db can only be run when ENV=development")

    with SessionLocal() as db:
        db.execute(text("TRUNCATE TABLE wishlists, organization_applications, users RESTART IDENTITY CASCADE"))
        db.commit()
    print("Truncated wishlists, organization_applications, and users.")
    seed_admins()


if __name__ == "__main__":
    reset_database()
