export type LocationSearchMode = 'city' | 'general' | 'address'

export interface LocationData {
  place_id?: string | null
  formatted_address?: string | null
  area_locality?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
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

interface BackendSuggestion {
  place_id: string
  primary_text: string
  secondary_text: string
  full_text: string
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8000'

export function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `ss-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function formatLocationSummary(location: LocationData | null | undefined): string {
  if (!location) return ''
  if (location.formatted_address) return location.formatted_address
  const parts = [location.city, location.state, location.country].filter(Boolean)
  return parts.join(', ')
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

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/locations/autocomplete`, {
      method: 'POST',
      credentials: 'include',
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: trimmed,
        mode: options.mode ?? 'general',
        session_token: options.sessionToken,
      }),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new LocationServiceError('Unable to reach location search right now. Please try again.')
  }

  if (!response.ok) {
    let message = `Location search failed (${response.status}).`
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string') {
        message = data.detail
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new LocationServiceError(message)
  }

  const items = (await response.json()) as BackendSuggestion[]
  return items.map((item) => ({
    placeId: item.place_id,
    primaryText: item.primary_text,
    secondaryText: item.secondary_text,
    fullText: item.full_text,
  }))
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
  const url =
    `${API_BASE_URL}/api/locations/details/${encodeURIComponent(placeId)}` +
    `?mode=${encodeURIComponent(mode)}&session_token=${encodeURIComponent(options.sessionToken)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new LocationServiceError('Unable to retrieve location details. Please try again.')
  }

  if (!response.ok) {
    let message = `Failed to load location details (${response.status}).`
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string') {
        message = data.detail
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new LocationServiceError(message)
  }

  return (await response.json()) as LocationData
}
