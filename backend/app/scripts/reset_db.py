"""Development helper to truncate all application tables and re-seed admins."""
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.scripts.seed_admin import seed_admins


def assert_safe_dev_environment() -> None:
    settings = get_settings()
    if settings.ENV != "development":
        raise RuntimeError("Refusing to run destructive reset: ENV must be 'development'.")
    db_url = settings.DATABASE_URL.lower()
    if ".rds.amazonaws.com" in db_url or "rds." in db_url:
        raise RuntimeError("Refusing to reset database: DATABASE_URL appears to point to Amazon RDS.")


def reset_database(reseed_admins: bool = True) -> None:
    assert_safe_dev_environment()

    with SessionLocal() as db:
        db.execute(
            text(
                "TRUNCATE TABLE secret_santa_assignments, pairing_restrictions, "
                "participant_wishlist_items, event_participants, secret_santa_events, "
                "wishlists, delivery_addresses, organization_applications, users "
                "RESTART IDENTITY CASCADE"
            )
        )
        db.commit()
    print("Truncated all application tables.")
    if reseed_admins:
        seed_admins()


if __name__ == "__main__":
    reset_database()
