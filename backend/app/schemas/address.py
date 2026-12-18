from datetime import datetime
import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

_PHONE_ALLOWED_RE = re.compile(r"^[+\d\s().-]{6,32}$")


def _clean_required(value: str, field_label: str, min_len: int = 2) -> str:
    cleaned = " ".join(value.split()).strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{field_label} must be at least {min_len} characters.")
    return cleaned


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.split()).strip()
    return cleaned or None


def format_full_delivery_address(
    *,
    recipient_name: str | None,
    address_line1: str,
    area_locality: str | None,
    city: str,
    state: str,
    postal_code: str,
    country: str,
    landmark: str | None = None,
    phone: str | None = None,
) -> str:
    parts = [
        recipient_name,
        address_line1,
        area_locality,
        city,
        f"{state} {postal_code}".strip(),
        country,
    ]
    base = ", ".join(p for p in parts if p and p.strip())
    if landmark and landmark.strip():
        base = f"{base} (Landmark: {landmark.strip()})"
    if phone and phone.strip():
        base = f"{base} · Phone: {phone.strip()}"
    return base[:500]


class DeliveryAddressInput(BaseModel):
    recipient_name: str = Field(..., min_length=2, max_length=255)
    address_line1: str = Field(..., min_length=3, max_length=500)
    area_locality: str = Field(..., min_length=2, max_length=255)
    city: str = Field(..., min_length=2, max_length=120)
    state: str = Field(..., min_length=2, max_length=120)
    postal_code: str = Field(..., min_length=3, max_length=32)
    country: str = Field(..., min_length=2, max_length=120)
    landmark: str | None = Field(default=None, max_length=255)
    phone: str = Field(..., min_length=6, max_length=32)
    place_id: str | None = Field(default=None, max_length=255)
    formatted_address: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("recipient_name")
    @classmethod
    def validate_recipient(cls, v: str) -> str:
        return _clean_required(v, "Full recipient name", 2)

    @field_validator("address_line1")
    @classmethod
    def validate_line1(cls, v: str) -> str:
        return _clean_required(v, "House/flat/building and street address", 3)

    @field_validator("area_locality")
    @classmethod
    def validate_area(cls, v: str) -> str:
        return _clean_required(v, "Area/locality", 2)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _clean_required(v, "City", 2)

    @field_validator("state")
    @classmethod
    def validate_state(cls, v: str) -> str:
        return _clean_required(v, "State", 2)

    @field_validator("postal_code")
    @classmethod
    def validate_postal(cls, v: str) -> str:
        return _clean_required(v, "PIN/postal code", 3)

    @field_validator("country")
    @classmethod
    def validate_country(cls, v: str) -> str:
        return _clean_required(v, "Country", 2)

    @field_validator("landmark", "formatted_address")
    @classmethod
    def clean_opt(cls, v: str | None) -> str | None:
        return _clean_optional(v)

    @field_validator("place_id")
    @classmethod
    def clean_place_id(cls, v: str | None) -> str | None:
        cleaned = _clean_optional(v)
        if cleaned and any(ch.isspace() for ch in cleaned):
            raise ValueError("Invalid place_id format.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        cleaned = " ".join(v.split()).strip()
        if not _PHONE_ALLOWED_RE.match(cleaned) or sum(ch.isdigit() for ch in cleaned) < 6:
            raise ValueError("Please enter a valid contact phone number (at least 6 digits).")
        return cleaned

    @model_validator(mode="after")
    def validate_coords(self) -> "DeliveryAddressInput":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class DeliveryAddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    recipient_name: str
    address_line1: str
    area_locality: str
    city: str
    state: str
    postal_code: str
    country: str
    landmark: str | None = None
    phone: str
    place_id: str | None = None
    formatted_address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    created_at: datetime
    updated_at: datetime
