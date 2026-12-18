from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.organization_application import ApplicationStatus
from app.models.user import UserRole
from app.schemas.location import CityLocationData


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: EmailStr
    role: UserRole
    location_place_id: str | None = None
    location_formatted: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    show_city_to_participants: bool = False
    created_at: datetime


class ProfileLocationUpdateRequest(BaseModel):
    location: CityLocationData | None = None
    show_city_to_participants: bool = False


class ApplicationSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_name: str
    description: str | None
    location_formatted: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    status: ApplicationStatus
    created_at: datetime
    reviewed_at: datetime | None


class AuthMeResponse(BaseModel):
    user: UserOut
    organization_application: ApplicationSummaryOut | None = None


class DevLoginRequest(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=255)
    sub: str | None = Field(default=None, max_length=255)


class DevLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    organization_application: ApplicationSummaryOut | None = None


class CognitoSessionRequest(BaseModel):
    token: str = Field(min_length=10, max_length=8192)


class CognitoSessionResponse(BaseModel):
    user: UserOut
    organization_application: ApplicationSummaryOut | None = None
