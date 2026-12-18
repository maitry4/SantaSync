from datetime import date, datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.location import LocationData


def _validate_optional_http_url(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    if not stripped:
        return None
    if not (stripped.startswith("http://") or stripped.startswith("https://")):
        raise ValueError("Product URL must start with http:// or https://")
    return stripped


class EventCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    budget: Decimal = Field(..., gt=0, max_digits=12, decimal_places=2)
    currency: str = Field(default="INR", min_length=3, max_length=10)
    exchange_date: date
    joining_deadline: date
    location: LocationData | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        stripped = v.strip()
        if len(stripped) < 2:
            raise ValueError("Event name must be at least 2 characters.")
        return stripped

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str | None) -> str | None:
        if v is None:
            return None
        stripped = v.strip()
        return stripped or None

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        stripped = v.strip().upper()
        if not stripped:
            return "INR"
        return stripped

    @model_validator(mode="after")
    def validate_dates(self) -> "EventCreateRequest":
        today = date.today()
        if self.joining_deadline < today:
            raise ValueError("Joining deadline cannot be in the past.")
        if self.joining_deadline >= self.exchange_date:
            raise ValueError("Joining deadline must be before the gift exchange date.")
        return self


class EventSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    host_user_id: uuid.UUID
    host_name: str
    name: str
    description: str | None
    budget: Decimal
    currency: str
    exchange_date: date
    joining_deadline: date
    location: LocationData | None = None
    invite_code: str
    late_joining_enabled: bool = False
    post_draw_joining_enabled: bool = False
    status: str
    memory_generated: bool = False
    memory_generated_at: datetime | None = None
    participant_count: int
    pending_rematch_count: int = 0
    my_participant_status: str = "active"
    is_host: bool
    created_at: datetime
    updated_at: datetime


class EventInvitePreviewOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    budget: Decimal
    currency: str
    exchange_date: date
    joining_deadline: date
    location: LocationData | None = None
    invite_code: str
    late_joining_enabled: bool = False
    post_draw_joining_enabled: bool = False
    status: str
    host_name: str
    participant_count: int
    already_joined: bool
    can_join: bool
    join_blocked_reason: str | None


class EventJoinRequest(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=32)

    @field_validator("invite_code")
    @classmethod
    def clean_code(cls, v: str) -> str:
        return v.strip().upper()


class EventParticipantOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    city: str | None = None
    status: str = "active"
    is_host: bool
    joined_late: bool = False
    joined_at: datetime


class EventLateJoiningUpdateRequest(BaseModel):
    late_joining_enabled: bool


class EventPostDrawJoiningUpdateRequest(BaseModel):
    post_draw_joining_enabled: bool


class WishlistItemCreateRequest(BaseModel):
    item_name: str = Field(..., min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=1000)
    product_url: str | None = Field(default=None, max_length=1000)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Item name cannot be blank.")
        return stripped

    @field_validator("description")
    @classmethod
    def clean_description(cls, v: str | None) -> str | None:
        if v is None:
            return None
        stripped = v.strip()
        return stripped or None

    @field_validator("product_url")
    @classmethod
    def clean_url(cls, v: str | None) -> str | None:
        return _validate_optional_http_url(v)


class WishlistItemUpdateRequest(BaseModel):
    item_name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=1000)
    product_url: str | None = Field(default=None, max_length=1000)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("Item name cannot be blank.")
        return stripped

    @field_validator("description")
    @classmethod
    def clean_description(cls, v: str | None) -> str | None:
        if v is None:
            return None
        stripped = v.strip()
        return stripped or None

    @field_validator("product_url")
    @classmethod
    def clean_url(cls, v: str | None) -> str | None:
        return _validate_optional_http_url(v)


class WishlistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    event_id: uuid.UUID
    participant_id: uuid.UUID
    item_name: str
    description: str | None
    product_url: str | None
    created_at: datetime
    updated_at: datetime


class RestrictionCreateRequest(BaseModel):
    restricted_user_id: uuid.UUID


class RestrictionOut(BaseModel):
    id: uuid.UUID
    event_id: uuid.UUID
    restricted_user_id: uuid.UUID
    restricted_user_name: str
    created_at: datetime


class MyAssignmentOut(BaseModel):
    event_id: uuid.UUID
    event_name: str
    budget: Decimal
    currency: str
    exchange_date: date
    recipient_user_id: uuid.UUID
    recipient_name: str
    recipient_city: str | None = None
    recipient_wishlist: list[WishlistItemOut]


class DrawResponseOut(BaseModel):
    event_id: uuid.UUID
    status: str
    participant_count: int
    message: str


class RemoveParticipantOut(BaseModel):
    participant_id: uuid.UUID
    participant_name: str
    remaining_participant_count: int
    message: str


class RematchRequest(BaseModel):
    withdraw_participant_ids: list[uuid.UUID] = Field(default_factory=list)
    include_pending: bool = True


class RematchResponseOut(BaseModel):
    event_id: uuid.UUID
    status: str
    active_participant_count: int
    preserved_assignments_count: int
    updated_assignments_count: int
    message: str
