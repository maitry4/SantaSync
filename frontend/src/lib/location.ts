export type LocationSearchMode = 'city' | 'general' | 'address'

export interface LocationData {
  place_id?: string | null
  formatted_address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface LocationSuggestion {
  placeId: string
  primaryText: string
  secondaryText: string
  fullText: string
}

export class LocationServiceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LocationServiceError'
  }
}

interface AddressComponent {
  longText?: string
  shortText?: string
  types?: string[]
}

interface GooglePlaceDetailsResponse {
  id?: string
  formattedAddress?: string
  displayName?: { text?: string }
  addressComponents?: AddressComponent[]
  location?: {
    latitude?: number
    longitude?: number
  }
}

interface GoogleAutocompleteSuggestion {
  placePrediction?: {
    placeId?: string
    text?: { text?: string }
    structuredFormat?: {
      mainText?: { text?: string }
      secondaryText?: { text?: string }
    }
  }
}

interface GoogleAutocompleteResponse {
  suggestions?: GoogleAutocompleteSuggestion[]
}

const PLACES_AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete'
const PLACES_DETAILS_BASE_URL = 'https://places.googleapis.com/v1/places'

const MOCK_LOCATIONS: Array<{
  placeId: string
  primaryText: string
  secondaryText: string
  isCity: boolean
  data: LocationData
}> = [
  {
    placeId: 'mock-blr-city',
    primaryText: 'Bengaluru',
    secondaryText: 'Karnataka, India',
    isCity: true,
    data: {
      place_id: 'mock-blr-city',
      formatted_address: 'Bengaluru, Karnataka, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
    },
  },
  {
    placeId: 'mock-bom-city',
    primaryText: 'Mumbai',
    secondaryText: 'Maharashtra, India',
    isCity: true,
    data: {
      place_id: 'mock-bom-city',
      formatted_address: 'Mumbai, Maharashtra, India',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      latitude: 19.076,
      longitude: 72.8777,
    },
  },
  {
    placeId: 'mock-del-city',
    primaryText: 'New Delhi',
    secondaryText: 'Delhi, India',
    isCity: true,
    data: {
      place_id: 'mock-del-city',
      formatted_address: 'New Delhi, Delhi, India',
      city: 'New Delhi',
      state: 'Delhi',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
    },
  },
  {
    placeId: 'mock-hyd-city',
    primaryText: 'Hyderabad',
    secondaryText: 'Telangana, India',
    isCity: true,
    data: {
      place_id: 'mock-hyd-city',
      formatted_address: 'Hyderabad, Telangana, India',
      city: 'Hyderabad',
      state: 'Telangana',
      country: 'India',
      latitude: 17.385,
      longitude: 78.4867,
    },
  },
  {
    placeId: 'mock-maa-city',
    primaryText: 'Chennai',
    secondaryText: 'Tamil Nadu, India',
    isCity: true,
    data: {
      place_id: 'mock-maa-city',
      formatted_address: 'Chennai, Tamil Nadu, India',
      city: 'Chennai',
      state: 'Tamil Nadu',
      country: 'India',
      latitude: 13.0827,
      longitude: 80.2707,
    },
  },
  {
    placeId: 'mock-pnq-city',
    primaryText: 'Pune',
    secondaryText: 'Maharashtra, India',
    isCity: true,
    data: {
      place_id: 'mock-pnq-city',
      formatted_address: 'Pune, Maharashtra, India',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      latitude: 18.5204,
      longitude: 73.8567,
    },
  },
  {
    placeId: 'mock-ldn-city',
    primaryText: 'London',
    secondaryText: 'United Kingdom',
    isCity: true,
    data: {
      place_id: 'mock-ldn-city',
      formatted_address: 'London, UK',
      city: 'London',
      state: 'England',
      country: 'United Kingdom',
      latitude: 51.5072,
      longitude: -0.1276,
    },
  },
  {
    placeId: 'mock-nyc-city',
    primaryText: 'New York',
    secondaryText: 'NY, USA',
    isCity: true,
    data: {
      place_id: 'mock-nyc-city',
      formatted_address: 'New York, NY, USA',
      city: 'New York',
      state: 'New York',
      country: 'United States',
      latitude: 40.7128,
      longitude: -74.006,
    },
  },
  {
    placeId: 'mock-indiranagar',
    primaryText: 'Indiranagar',
    secondaryText: 'Bengaluru, Karnataka, India',
    isCity: false,
    data: {
      place_id: 'mock-indiranagar',
      formatted_address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9784,
      longitude: 77.6408,
    },
  },
  {
    placeId: 'mock-koramangala',
    primaryText: 'Koramangala 4th Block',
    secondaryText: 'Bengaluru, Karnataka, India',
    isCity: false,
    data: {
      place_id: 'mock-koramangala',
      formatted_address: '80 Feet Road, Koramangala 4th Block, Bengaluru, Karnataka 560034, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9352,
      longitude: 77.6245,
    },
  },
  {
    placeId: 'mock-bandra',
    primaryText: 'Bandra West',
    secondaryText: 'Mumbai, Maharashtra, India',
    isCity: false,
    data: {
      place_id: 'mock-bandra',
      formatted_address: 'Hill Road, Bandra West, Mumbai, Maharashtra 400050, India',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      latitude: 19.0596,
      longitude: 72.8295,
    },
  },
  {
    placeId: 'mock-cp-delhi',
    primaryText: 'Connaught Place',
    secondaryText: 'New Delhi, Delhi, India',
    isCity: false,
    data: {
      place_id: 'mock-cp-delhi',
      formatted_address: 'Connaught Place, New Delhi, Delhi 110001, India',
      city: 'New Delhi',
      state: 'Delhi',
      country: 'India',
      latitude: 28.6315,
      longitude: 77.2167,
    },
  },
]

export function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `ss-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function getLocationProviderMode(): 'google' | 'mock' {
  const explicitMode = import.meta.env.VITE_LOCATION_PROVIDER_MODE?.trim().toLowerCase()
  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY?.trim()
  if (explicitMode === 'mock' && !apiKey) {
    return 'mock'
  }
  if (explicitMode === 'mock' && !import.meta.env.PROD) {
    return 'mock'
  }
  return 'google'
}

export function formatLocationSummary(location: LocationData | null | undefined): string {
  if (!location) return ''
  if (location.formatted_address) return location.formatted_address
  const parts = [location.city, location.state, location.country].filter(Boolean)
  return parts.join(', ')
}

function findComponent(components: AddressComponent[], ...types: string[]): string | null {
  for (const type of types) {
    const match = components.find((comp) => comp.types?.includes(type))
    if (match?.longText) {
      return match.longText
    }
  }
  return null
}

export function extractLocationFromPlaceDetails(
  details: GooglePlaceDetailsResponse,
  mode: LocationSearchMode,
): LocationData {
  const components = details.addressComponents ?? []
  const city = findComponent(
    components,
    'locality',
    'postal_town',
    'administrative_area_level_3',
    'administrative_area_level_2',
    'sublocality_level_1',
  )
  const state = findComponent(components, 'administrative_area_level_1')
  const country = findComponent(components, 'country')

  const formattedAddress =
    details.formattedAddress?.trim() ||
    details.displayName?.text?.trim() ||
    [city, state, country].filter(Boolean).join(', ') ||
    null

  const base: LocationData = {
    place_id: details.id ?? null,
    formatted_address: formattedAddress,
    city,
    state,
    country,
  }

  // Never attach coordinates for city-only participant profile selections
  if (mode !== 'city' && details.location?.latitude != null && details.location?.longitude != null) {
    base.latitude = details.location.latitude
    base.longitude = details.location.longitude
  }

  return base
}

export async function searchLocations(
  query: string,
  options: {
    mode?: LocationSearchMode
    sessionToken: string
    signal?: AbortSignal
  },
): Promise<LocationSuggestion[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return []
  }

  const mode = options.mode ?? 'general'
  if (getLocationProviderMode() === 'mock') {
    const q = trimmed.toLowerCase()
    return MOCK_LOCATIONS.filter((item) => {
      if (mode === 'city' && !item.isCity) return false
      return (
        item.primaryText.toLowerCase().includes(q) ||
        item.secondaryText.toLowerCase().includes(q) ||
        (item.data.formatted_address?.toLowerCase().includes(q) ?? false)
      )
    }).map((item) => ({
      placeId: item.placeId,
      primaryText: item.primaryText,
      secondaryText: item.secondaryText,
      fullText: item.secondaryText ? `${item.primaryText}, ${item.secondaryText}` : item.primaryText,
    }))
  }

  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY?.trim()
  if (!apiKey) {
    throw new LocationServiceError(
      'Location search is unavailable because VITE_GOOGLE_PLACES_API_KEY is not configured.',
    )
  }

  const body: Record<string, unknown> = {
    input: trimmed,
    sessionToken: options.sessionToken,
  }
  if (mode === 'city') {
    body.includedPrimaryTypes = ['(cities)']
  }

  let response: Response
  try {
    response = await fetch(PLACES_AUTOCOMPLETE_URL, {
      method: 'POST',
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
      },
      body: JSON.stringify(body),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new LocationServiceError('Unable to reach Google Places right now. Please try again.')
  }

  if (!response.ok) {
    throw new LocationServiceError(`Location search failed (${response.status}). Please try again.`)
  }

  const json = (await response.json()) as GoogleAutocompleteResponse
  const suggestions = json.suggestions ?? []
  return suggestions
    .map((item) => item.placePrediction)
    .filter((pred): pred is NonNullable<typeof pred> & { placeId: string } => Boolean(pred?.placeId))
    .map((pred) => {
      const primaryText =
        pred.structuredFormat?.mainText?.text?.trim() || pred.text?.text?.trim() || 'Unknown location'
      const secondaryText = pred.structuredFormat?.secondaryText?.text?.trim() || ''
      const fullText =
        pred.text?.text?.trim() || (secondaryText ? `${primaryText}, ${secondaryText}` : primaryText)
      return {
        placeId: pred.placeId,
        primaryText,
        secondaryText,
        fullText,
      }
    })
}

export async function getPlaceDetails(
  placeId: string,
  options: {
    mode?: LocationSearchMode
    sessionToken: string
    signal?: AbortSignal
  },
): Promise<LocationData> {
  const mode = options.mode ?? 'general'

  if (getLocationProviderMode() === 'mock') {
    const found = MOCK_LOCATIONS.find((item) => item.placeId === placeId)
    if (!found) {
      throw new LocationServiceError('Selected mock location could not be found.')
    }
    if (mode === 'city') {
      return {
        place_id: found.data.place_id,
        formatted_address: found.data.formatted_address,
        city: found.data.city,
        state: found.data.state,
        country: found.data.country,
      }
    }
    return { ...found.data }
  }

  const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY?.trim()
  if (!apiKey) {
    throw new LocationServiceError(
      'Location details are unavailable because VITE_GOOGLE_PLACES_API_KEY is not configured.',
    )
  }

  const url = `${PLACES_DETAILS_BASE_URL}/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(options.sessionToken)}`
  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      signal: options.signal,
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'id,formattedAddress,addressComponents,location,displayName',
      },
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new LocationServiceError('Unable to retrieve location details. Please try again.')
  }

  if (!response.ok) {
    throw new LocationServiceError(`Failed to load location details (${response.status}).`)
  }

  const details = (await response.json()) as GooglePlaceDetailsResponse
  return extractLocationFromPlaceDetails(details, mode)
}
