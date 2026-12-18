import json
import re
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from fastapi import HTTPException, status
from pydantic import BaseModel, Field, field_validator

LocationSearchMode = Literal["city", "general", "address"]

PLACES_AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete"
PLACES_DETAILS_BASE_URL = "https://places.googleapis.com/v1/places"
_PLACE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{3,255}$")


class LocationAutocompleteRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=200)
    mode: LocationSearchMode = "general"
    session_token: str = Field(..., min_length=4, max_length=128)

    @field_validator("query")
    @classmethod
    def clean_query(cls, value: str) -> str:
        cleaned = " ".join(value.split()).strip()
        if len(cleaned) < 2:
            raise ValueError("Search query must be at least 2 characters.")
        return cleaned

    @field_validator("session_token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or any(ch.isspace() for ch in cleaned):
            raise ValueError("Invalid session token.")
        return cleaned


class LocationSuggestionOut(BaseModel):
    place_id: str
    primary_text: str
    secondary_text: str
    full_text: str


class PlaceDetailsOut(BaseModel):
    place_id: str | None = None
    formatted_address: str | None = None
    area_locality: str | None = None
    city: str | None = None
    state: str | None = None
    postal_code: str | None = None
    country: str | None = None
    latitude: float | None = None
    longitude: float | None = None


_MOCK_LOCATIONS: list[dict[str, object]] = [
    {
        "place_id": "mock-blr-city",
        "primary_text": "Bengaluru",
        "secondary_text": "Karnataka, India",
        "is_city": True,
        "details": {
            "place_id": "mock-blr-city",
            "formatted_address": "Bengaluru, Karnataka, India",
            "area_locality": None,
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": None,
            "country": "India",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    },
    {
        "place_id": "mock-bom-city",
        "primary_text": "Mumbai",
        "secondary_text": "Maharashtra, India",
        "is_city": True,
        "details": {
            "place_id": "mock-bom-city",
            "formatted_address": "Mumbai, Maharashtra, India",
            "area_locality": None,
            "city": "Mumbai",
            "state": "Maharashtra",
            "postal_code": None,
            "country": "India",
            "latitude": 19.0760,
            "longitude": 72.8777,
        },
    },
    {
        "place_id": "mock-del-city",
        "primary_text": "New Delhi",
        "secondary_text": "Delhi, India",
        "is_city": True,
        "details": {
            "place_id": "mock-del-city",
            "formatted_address": "New Delhi, Delhi, India",
            "area_locality": None,
            "city": "New Delhi",
            "state": "Delhi",
            "postal_code": None,
            "country": "India",
            "latitude": 28.6139,
            "longitude": 77.2090,
        },
    },
    {
        "place_id": "mock-hyd-city",
        "primary_text": "Hyderabad",
        "secondary_text": "Telangana, India",
        "is_city": True,
        "details": {
            "place_id": "mock-hyd-city",
            "formatted_address": "Hyderabad, Telangana, India",
            "area_locality": None,
            "city": "Hyderabad",
            "state": "Telangana",
            "postal_code": None,
            "country": "India",
            "latitude": 17.3850,
            "longitude": 78.4867,
        },
    },
    {
        "place_id": "mock-indiranagar",
        "primary_text": "Indiranagar",
        "secondary_text": "Bengaluru, Karnataka, India",
        "is_city": False,
        "details": {
            "place_id": "mock-indiranagar",
            "formatted_address": "100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India",
            "area_locality": "Indiranagar",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560038",
            "country": "India",
            "latitude": 12.9784,
            "longitude": 77.6408,
        },
    },
    {
        "place_id": "mock-koramangala",
        "primary_text": "Koramangala 4th Block",
        "secondary_text": "Bengaluru, Karnataka, India",
        "is_city": False,
        "details": {
            "place_id": "mock-koramangala",
            "formatted_address": "80 Feet Road, Koramangala 4th Block, Bengaluru, Karnataka 560034, India",
            "area_locality": "Koramangala 4th Block",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560034",
            "country": "India",
            "latitude": 12.9352,
            "longitude": 77.6245,
        },
    },
    {
        "place_id": "mock-bandra",
        "primary_text": "Bandra West",
        "secondary_text": "Mumbai, Maharashtra, India",
        "is_city": False,
        "details": {
            "place_id": "mock-bandra",
            "formatted_address": "Hill Road, Bandra West, Mumbai, Maharashtra 400050, India",
            "area_locality": "Bandra West",
            "city": "Mumbai",
            "state": "Maharashtra",
            "postal_code": "400050",
            "country": "India",
            "latitude": 19.0596,
            "longitude": 72.8295,
        },
    },
]


def _find_component(components: list[dict[str, object]], *types: str) -> str | None:
    for comp_type in types:
        for comp in components:
            comp_types = comp.get("types") or []
            if isinstance(comp_types, list) and comp_type in comp_types:
                text = comp.get("longText") or comp.get("shortText")
                if isinstance(text, str) and text.strip():
                    return text.strip()
    return None


def _extract_place_details(data: dict[str, object], mode: LocationSearchMode) -> PlaceDetailsOut:
    components = data.get("addressComponents")
    comp_list = components if isinstance(components, list) else []

    area_locality = _find_component(
        comp_list,
        "sublocality_level_1",
        "sublocality",
        "neighborhood",
    )
    city = _find_component(
        comp_list,
        "locality",
        "postal_town",
        "administrative_area_level_3",
        "administrative_area_level_2",
    )
    state = _find_component(comp_list, "administrative_area_level_1")
    postal_code = _find_component(comp_list, "postal_code")
    country = _find_component(comp_list, "country")

    formatted = data.get("formattedAddress")
    if not isinstance(formatted, str) or not formatted.strip():
        display = data.get("displayName")
        if isinstance(display, dict) and isinstance(display.get("text"), str):
            formatted = display["text"]
        else:
            formatted = ", ".join(p for p in (city, state, country) if p) or None

    lat: float | None = None
    lng: float | None = None
    if mode != "city":
        loc = data.get("location")
        if isinstance(loc, dict):
            raw_lat = loc.get("latitude")
            raw_lng = loc.get("longitude")
            if isinstance(raw_lat, (int, float)) and isinstance(raw_lng, (int, float)):
                lat = float(raw_lat)
                lng = float(raw_lng)

    place_id = data.get("id")
    return PlaceDetailsOut(
        place_id=place_id if isinstance(place_id, str) else None,
        formatted_address=formatted.strip() if isinstance(formatted, str) else None,
        area_locality=area_locality,
        city=city,
        state=state,
        postal_code=postal_code,
        country=country,
        latitude=lat,
        longitude=lng,
    )


def _perform_google_request(req: Request) -> dict[str, object]:
    try:
        with urlopen(req, timeout=8.0) as resp:
            raw = resp.read().decode("utf-8")
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
    except HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Location provider returned an error ({exc.code}). Please enter your address manually.",
        ) from exc
    except (URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Location search service is temporarily unavailable. Please enter your address manually.",
        ) from exc


def autocomplete_locations(
    query: str,
    mode: LocationSearchMode,
    session_token: str,
    provider_mode: str,
    api_key: str,
) -> list[LocationSuggestionOut]:
    if provider_mode == "mock":
        q = query.lower()
        results: list[LocationSuggestionOut] = []
        for item in _MOCK_LOCATIONS:
            if mode == "city" and not item["is_city"]:
                continue
            primary = str(item["primary_text"])
            secondary = str(item["secondary_text"])
            details = item["details"]
            formatted = str(details["formatted_address"]) if isinstance(details, dict) else ""
            if q in primary.lower() or q in secondary.lower() or q in formatted.lower():
                results.append(
                    LocationSuggestionOut(
                        place_id=str(item["place_id"]),
                        primary_text=primary,
                        secondary_text=secondary,
                        full_text=f"{primary}, {secondary}" if secondary else primary,
                    )
                )
        return results

    cleaned_key = api_key.strip()
    if not cleaned_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Location search is not configured on the server. Please enter your address manually.",
        )

    payload: dict[str, object] = {
        "input": query,
        "sessionToken": session_token,
    }
    if mode == "city":
        payload["includedPrimaryTypes"] = ["(cities)"]

    req = Request(
        PLACES_AUTOCOMPLETE_URL,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": cleaned_key,
            "X-Goog-FieldMask": (
                "suggestions.placePrediction.placeId,"
                "suggestions.placePrediction.text,"
                "suggestions.placePrediction.structuredFormat"
            ),
        },
    )
    data = _perform_google_request(req)
    suggestions = data.get("suggestions")
    if not isinstance(suggestions, list):
        return []

    out: list[LocationSuggestionOut] = []
    for item in suggestions:
        if not isinstance(item, dict):
            continue
        pred = item.get("placePrediction")
        if not isinstance(pred, dict):
            continue
        place_id = pred.get("placeId")
        if not isinstance(place_id, str) or not place_id.strip():
            continue

        structured = pred.get("structuredFormat") if isinstance(pred.get("structuredFormat"), dict) else {}
        main_text = structured.get("mainText") if isinstance(structured.get("mainText"), dict) else {}
        sec_text = structured.get("secondaryText") if isinstance(structured.get("secondaryText"), dict) else {}
        full_text_obj = pred.get("text") if isinstance(pred.get("text"), dict) else {}

        primary = (
            main_text.get("text")
            if isinstance(main_text.get("text"), str)
            else full_text_obj.get("text")
            if isinstance(full_text_obj.get("text"), str)
            else "Unknown location"
        )
        secondary = sec_text.get("text") if isinstance(sec_text.get("text"), str) else ""
        full_text = (
            full_text_obj.get("text")
            if isinstance(full_text_obj.get("text"), str)
            else f"{primary}, {secondary}" if secondary else primary
        )

        out.append(
            LocationSuggestionOut(
                place_id=place_id.strip(),
                primary_text=primary.strip(),
                secondary_text=secondary.strip(),
                full_text=full_text.strip(),
            )
        )
    return out


def get_place_details(
    place_id: str,
    mode: LocationSearchMode,
    session_token: str,
    provider_mode: str,
    api_key: str,
) -> PlaceDetailsOut:
    cleaned_place_id = place_id.strip()
    if not _PLACE_ID_RE.match(cleaned_place_id):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid place_id format.",
        )

    cleaned_token = session_token.strip()
    if not cleaned_token or any(ch.isspace() for ch in cleaned_token):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid session token.",
        )

    if provider_mode == "mock":
        for item in _MOCK_LOCATIONS:
            if item["place_id"] == cleaned_place_id:
                details = dict(item["details"])  # type: ignore[arg-type]
                if mode == "city":
                    details["latitude"] = None
                    details["longitude"] = None
                return PlaceDetailsOut(**details)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected location could not be found.",
        )

    cleaned_key = api_key.strip()
    if not cleaned_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Location details are not configured on the server.",
        )

    url = f"{PLACES_DETAILS_BASE_URL}/{quote(cleaned_place_id, safe='')}?sessionToken={quote(cleaned_token, safe='')}"
    req = Request(
        url,
        method="GET",
        headers={
            "X-Goog-Api-Key": cleaned_key,
            "X-Goog-FieldMask": "id,formattedAddress,addressComponents,location,displayName",
        },
    )
    data = _perform_google_request(req)
    return _extract_place_details(data, mode)
