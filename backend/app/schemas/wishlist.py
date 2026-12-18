from datetime import date, datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator


class WishlistOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_user_id: uuid.UUID
    title: str
    description: str | None
    approximate_price: Decimal
    address: str
    address_details: str | None = None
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
    image_path: str | None
    status: str
    claimed_by_user_id: uuid.UUID | None = None
    claimed_by_name: str | None = None
    claimed_by_email: str | None = None
    expected_delivery_date: date | None = None
    expected_delivery_time: str | None = None
    claimed_at: datetime | None = None
    fulfilled_at: datetime | None = None
    not_received_count: int = 0
    created_at: datetime
    updated_at: datetime


class PublicWishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_name: str
    title: str
    description: str | None
    approximate_price: Decimal
    city: str | None = None
    state: str | None = None
    country: str | None = None
    location_display: str | None = None
    image_path: str | None
    status: str
    created_at: datetime


class ClaimWishRequest(BaseModel):
    expected_delivery_date: date
    expected_delivery_time: str = Field(..., min_length=2, max_length=120)

    @field_validator("expected_delivery_date")
    @classmethod
    def validate_delivery_date(cls, value: date) -> date:
        if value < date.today():
            raise ValueError("Expected delivery date cannot be in the past.")
        return value

    @field_validator("expected_delivery_time")
    @classmethod
    def validate_delivery_time(cls, value: str) -> str:
        stripped = value.strip()
        if len(stripped) < 2:
            raise ValueError("Please provide an expected delivery time or time window.")
        return stripped


class UserClaimedWishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_name: str
    title: str
    description: str | None
    approximate_price: Decimal
    address: str
    address_details: str | None = None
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
    image_path: str | None
    status: str
    expected_delivery_date: date | None
    expected_delivery_time: str | None
    claimed_at: datetime | None
    fulfilled_at: datetime | None


class WishlistStatusCounts(BaseModel):
    all: int
    available: int
    claimed: int
    fulfilled: int


class PaginatedWishlistsOut(BaseModel):
    items: list[WishlistOut]
    total: int
    page: int
    page_size: int
    total_pages: int
    counts: WishlistStatusCounts


class PaginatedPublicWishesOut(BaseModel):
    items: list[PublicWishOut]
    total: int
    page: int
    page_size: int
    total_pages: int
