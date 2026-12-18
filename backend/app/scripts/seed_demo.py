"""
Idempotent local development seed script for SantaSync.

Seeds:
- 1 Admin account (from ADMIN_EMAILS or admin@santasync.local)
- 7 Fictional story user accounts (Doraemon characters)
- 3 Approved organization accounts with profiles and addresses

Strictly restricted to ENV=development.
"""
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.delivery_address import DeliveryAddress
from app.models.organization_application import ApplicationStatus, OrganizationApplication
from app.models.user import User, UserRole
from app.scripts.reset_db import assert_safe_dev_environment
from app.services.user_service import normalize_email

DEMO_STORY_USERS = [
    {
        "name": "Doraemon",
        "email": "doraemon@demo.santasync.example.com",
        "address": "22nd Century Workshop, Sector 4, Demo Town 110001",
        "phone": "+91 90000 00001",
    },
    {
        "name": "Nobita",
        "email": "nobita@demo.santasync.example.com",
        "address": "12 Nerima Lane, Demo Town 110002",
        "phone": "+91 90000 00002",
    },
    {
        "name": "Shizuka",
        "email": "shizuka@demo.santasync.example.com",
        "address": "18 Maple Avenue, Demo Town 110003",
        "phone": "+91 90000 00003",
    },
    {
        "name": "Gian",
        "email": "gian@demo.santasync.example.com",
        "address": "5 Market Square, Demo Town 110004",
        "phone": "+91 90000 00004",
    },
    {
        "name": "Suneo",
        "email": "suneo@demo.santasync.example.com",
        "address": "99 Hillcrest Villa, Demo Town 110005",
        "phone": "+91 90000 00005",
    },
    {
        "name": "Dekisugi",
        "email": "dekisugi@demo.santasync.example.com",
        "address": "7 Scholar Street, Demo Town 110006",
        "phone": "+91 90000 00006",
    },
    {
        "name": "Dorami",
        "email": "dorami@demo.santasync.example.com",
        "address": "44 Melon Boulevard, Demo Town 110007",
        "phone": "+91 90000 00007",
    },
]

DEMO_ORGANIZATIONS = [
    {
        "name": "Palna — Delhi Council for Child Welfare",
        "email": "palna@org.santasync.example.com",
        "description": "Demo organization profile for Palna — Delhi Council for Child Welfare.",
        "contact_name": "Palna Demo Coordinator",
        "address": "Qutab Institutional Area, New Delhi 110016 (Demo)",
        "phone": "+91 90000 10001",
    },
    {
        "name": "Shreevatsa — SOFOSH",
        "email": "shreevatsa@org.santasync.example.com",
        "description": "Demo organization profile for Shreevatsa — SOFOSH.",
        "contact_name": "Shreevatsa Demo Coordinator",
        "address": "Sassoon General Hospitals Campus, Pune 411001 (Demo)",
        "phone": "+91 90000 10002",
    },
    {
        "name": "Kathiawad Balashram",
        "email": "kathiawad@org.santasync.example.com",
        "description": "Demo organization profile for Kathiawad Balashram.",
        "contact_name": "Kathiawad Demo Coordinator",
        "address": "Gondal Road, Rajkot 360002 (Demo)",
        "phone": "+91 90000 10003",
    },
]


def _upsert_address(db, user_id, recipient_name: str, address_line1: str, phone: str) -> None:
    addr = db.scalar(select(DeliveryAddress).where(DeliveryAddress.user_id == user_id))
    if addr is None:
        db.add(
            DeliveryAddress(
                user_id=user_id,
                recipient_name=recipient_name,
                address_line1=address_line1,
                phone=phone,
            )
        )
    else:
        addr.recipient_name = recipient_name
        addr.address_line1 = address_line1
        addr.phone = phone


def seed_demo_accounts() -> dict[str, list[str]]:
    assert_safe_dev_environment()
    settings = get_settings()
    admin_emails = sorted(settings.normalized_admin_emails) or ["admin@santasync.example.com"]
    primary_admin_email = normalize_email(admin_emails[0])

    seeded: dict[str, list[str]] = {"admins": [], "users": [], "organizations": []}

    with SessionLocal() as db:
        # 1. Seed 1 primary Admin account
        admin = db.scalar(select(User).where(User.email == primary_admin_email))
        if admin is None:
            admin = User(
                cognito_sub=None,
                name="SantaSync Admin",
                email=primary_admin_email,
                role=UserRole.ADMIN.value,
            )
            db.add(admin)
            db.flush()
        else:
            admin.role = UserRole.ADMIN.value
            if not admin.name:
                admin.name = "SantaSync Admin"
        seeded["admins"].append(f"{admin.name} <{admin.email}>")

        # 2. Seed 7 fictional story user accounts
        for item in DEMO_STORY_USERS:
            email = normalize_email(item["email"])
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    cognito_sub=None,
                    name=item["name"],
                    email=email,
                    role=UserRole.USER.value,
                )
                db.add(user)
                db.flush()
            else:
                user.name = item["name"]
                user.role = UserRole.USER.value
            _upsert_address(db, user.id, item["name"], item["address"], item["phone"])
            seeded["users"].append(f"{user.name} <{user.email}>")

        # 3. Seed 3 organization accounts with approved OrganizationApplication + address
        now = datetime.now(timezone.utc)
        for org_item in DEMO_ORGANIZATIONS:
            email = normalize_email(org_item["email"])
            org_user = db.scalar(select(User).where(User.email == email))
            if org_user is None:
                org_user = User(
                    cognito_sub=None,
                    name=org_item["name"],
                    email=email,
                    role=UserRole.ORGANIZATION.value,
                )
                db.add(org_user)
                db.flush()
            else:
                org_user.name = org_item["name"]
                org_user.role = UserRole.ORGANIZATION.value

            app_row = db.scalar(
                select(OrganizationApplication).where(OrganizationApplication.user_id == org_user.id)
            )
            if app_row is None:
                app_row = OrganizationApplication(
                    user_id=org_user.id,
                    organization_name=org_item["name"],
                    description=org_item["description"],
                    recipient_name=org_item["contact_name"],
                    address_line1=org_item["address"],
                    contact_phone=org_item["phone"],
                    status=ApplicationStatus.APPROVED.value,
                    reviewed_at=now,
                )
                db.add(app_row)
            else:
                app_row.organization_name = org_item["name"]
                app_row.description = org_item["description"]
                app_row.recipient_name = org_item["contact_name"]
                app_row.address_line1 = org_item["address"]
                app_row.contact_phone = org_item["phone"]
                app_row.status = ApplicationStatus.APPROVED.value
                if app_row.reviewed_at is None:
                    app_row.reviewed_at = now

            _upsert_address(
                db,
                org_user.id,
                org_item["contact_name"],
                org_item["address"],
                org_item["phone"],
            )
            seeded["organizations"].append(f"{org_user.name} <{org_user.email}>")

        db.commit()

    print(f"Seeded {len(seeded['admins'])} admin, {len(seeded['users'])} story users, {len(seeded['organizations'])} organizations.")
    return seeded


if __name__ == "__main__":
    seed_demo_accounts()
