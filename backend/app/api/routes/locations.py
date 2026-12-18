from fastapi import APIRouter, Depends, Query

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.models.user import User
from app.services.location_service import (
    LocationAutocompleteRequest,
    LocationSearchMode,
    LocationSuggestionOut,
    PlaceDetailsOut,
    autocomplete_locations,
    get_place_details,
)

router = APIRouter(prefix="/locations", tags=["locations"])


@router.post("/autocomplete", response_model=list[LocationSuggestionOut])
def search_location_autocomplete(
    payload: LocationAutocompleteRequest,
    _current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[LocationSuggestionOut]:
    return autocomplete_locations(
        query=payload.query,
        mode=payload.mode,
        session_token=payload.session_token,
        provider_mode=settings.LOCATION_PROVIDER_MODE,
        api_key=settings.GOOGLE_MAPS_API_KEY,
    )


@router.get("/details/{place_id}", response_model=PlaceDetailsOut)
def fetch_place_details(
    place_id: str,
    mode: LocationSearchMode = Query(default="general"),
    session_token: str = Query(..., min_length=4, max_length=128),
    _current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> PlaceDetailsOut:
    return get_place_details(
        place_id=place_id,
        mode=mode,
        session_token=session_token,
        provider_mode=settings.LOCATION_PROVIDER_MODE,
        api_key=settings.GOOGLE_MAPS_API_KEY,
    )
