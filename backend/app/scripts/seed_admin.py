"""Seed preconfigured admin accounts from ADMIN_EMAILS into PostgreSQL."""
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.user import User, UserRole
from app.services.user_service import normalize_email


def seed_admins() -> None:
    settings = get_settings()
    admin_emails = settings.normalized_admin_emails
    if not admin_emails:
        print("No ADMIN_EMAILS configured. Nothing to seed.")
        return

    with SessionLocal() as db:
        for email in sorted(admin_emails):
            normalized = normalize_email(email)
            existing = db.scalar(select(User).where(User.email == normalized))
            if existing is None:
                admin_user = User(
                    cognito_sub=None,
                    name="SantaSync Admin",
                    email=normalized,
                    role=UserRole.ADMIN.value,
                )
                db.add(admin_user)
                print(f"Seeded admin account: {normalized}")
            elif existing.role != UserRole.ADMIN.value:
                existing.role = UserRole.ADMIN.value
                print(f"Updated existing account to admin: {normalized}")
            else:
                print(f"Admin account already exists: {normalized}")
        db.commit()


if __name__ == "__main__":
    seed_admins()
