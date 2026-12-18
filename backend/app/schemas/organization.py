from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.organization_application import ApplicationStatus
from app.schemas.address import DeliveryAddressInput
from app.schemas.location import LocationData


class OrganizationApplyRequest(BaseModel):
    organization_name: str = Field(min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=1000)
    location: LocationData | None = None
    delivery_address: DeliveryAddressInput | None = None


class OrganizationApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    organization_name: str
    description: str | None
    recipient_name: str | None = None
    address_line1: str | None = None
    area_locality: str | None = None
    postal_code: str | None = None
    landmark: str | None = None
    contact_phone: str | None = None
    location_place_id: str | None = None
    location_formatted: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    status: ApplicationStatus
    created_at: datetime
    reviewed_at: datetime | None


class AdminApplicationOut(BaseModel):
    id: uuid.UUID
    organization_name: str
    description: str | None
    recipient_name: str | None = None
    address_line1: str | None = None
    area_locality: str | None = None
    postal_code: str | None = None
    landmark: str | None = None
    contact_phone: str | None = None
    location_formatted: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    status: ApplicationStatus
    created_at: datetime
    reviewed_at: datetime | None
    applicant_name: str
    applicant_email: EmailStr
