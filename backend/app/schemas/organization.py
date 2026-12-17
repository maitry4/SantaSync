from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.organization_application import ApplicationStatus


class OrganizationApplyRequest(BaseModel):
    organization_name: str = Field(min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=1000)


class OrganizationApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    organization_name: str
    description: str | None
    status: ApplicationStatus
    created_at: datetime
    reviewed_at: datetime | None


class AdminApplicationOut(BaseModel):
    id: uuid.UUID
    organization_name: str
    description: str | None
    status: ApplicationStatus
    created_at: datetime
    reviewed_at: datetime | None
    applicant_name: str
    applicant_email: EmailStr
