from pydantic import BaseModel, Field, field_validator, model_validator


def _clean_optional_str(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def format_city_display(
    city: str | None,
    state: str | None,
    country: str | None,
    fallback: str | None = None,
) -> str | None:
    parts: list[str] = []
    for item in (city, state, country):
        cleaned = _clean_optional_str(item)
        if cleaned and cleaned.lower() not in {p.lower() for p in parts}:
            parts.append(cleaned)
    if parts:
        return ", ".join(parts)
    return _clean_optional_str(fallback)


class LocationData(BaseModel):
    place_id: str | None = Field(default=None, max_length=255)
    formatted_address: str | None = Field(default=None, max_length=500)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=120)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("place_id")
    @classmethod
    def validate_place_id(cls, value: str | None) -> str | None:
        cleaned = _clean_optional_str(value)
        if cleaned is None:
            return None
        if any(ch.isspace() for ch in cleaned):
            raise ValueError("Invalid place_id format.")
        return cleaned

    @field_validator("formatted_address", "city", "state", "country")
    @classmethod
    def clean_text_fields(cls, value: str | None) -> str | None:
        return _clean_optional_str(value)

    @model_validator(mode="after")
    def validate_coordinates_pair(self) -> "LocationData":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        if not any([self.place_id, self.formatted_address, self.city, self.state, self.country]):
            raise ValueError("Location must include at least a formatted address, city, or place_id.")
        return self


class CityLocationData(BaseModel):
    place_id: str | None = Field(default=None, max_length=255)
    formatted_address: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=120)

    @field_validator("place_id")
    @classmethod
    def validate_place_id(cls, value: str | None) -> str | None:
        cleaned = _clean_optional_str(value)
        if cleaned is None:
            return None
        if any(ch.isspace() for ch in cleaned):
            raise ValueError("Invalid place_id format.")
        return cleaned

    @field_validator("formatted_address", "city", "state", "country")
    @classmethod
    def clean_text_fields(cls, value: str | None) -> str | None:
        return _clean_optional_str(value)

    @model_validator(mode="after")
    def validate_city_presence(self) -> "CityLocationData":
        if not any([self.city, self.formatted_address, self.place_id]):
            raise ValueError("City location must include a city name or formatted location.")
        return self
