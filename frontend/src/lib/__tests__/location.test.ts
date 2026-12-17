import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractLocationFromPlaceDetails,
  getPlaceDetails,
  LocationServiceError,
  searchLocations,
} from '../location'

describe('location service (Google Places API New)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('extracts structured location fields and omits coordinates in city mode', () => {
    const raw = {
      id: 'ChIJbU60yXAWrjsR4E9-UejD3_g',
      formattedAddress: 'Bengaluru, Karnataka, India',
      addressComponents: [
        { longText: 'Bengaluru', types: ['locality', 'political'] },
        { longText: 'Karnataka', types: ['administrative_area_level_1', 'political'] },
        { longText: 'India', types: ['country', 'political'] },
      ],
      location: { latitude: 12.9716, longitude: 77.5946 },
    }

    const general = extractLocationFromPlaceDetails(raw, 'general')
    expect(general).toEqual({
      place_id: 'ChIJbU60yXAWrjsR4E9-UejD3_g',
      formatted_address: 'Bengaluru, Karnataka, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
    })

    const cityOnly = extractLocationFromPlaceDetails(raw, 'city')
    expect(cityOnly.latitude).toBeUndefined()
    expect(cityOnly.longitude).toBeUndefined()
    expect(cityOnly.city).toBe('Bengaluru')
  })

  it('calls Places Autocomplete (New) with sessionToken and field mask', async () => {
    vi.stubEnv('VITE_GOOGLE_PLACES_API_KEY', 'test-browser-key')
    vi.stubEnv('VITE_LOCATION_PROVIDER_MODE', 'google')

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        suggestions: [
          {
            placePrediction: {
              placeId: 'place-123',
              text: { text: 'Bengaluru, Karnataka, India' },
              structuredFormat: {
                mainText: { text: 'Bengaluru' },
                secondaryText: { text: 'Karnataka, India' },
              },
            },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const results = await searchLocations('Beng', {
      mode: 'city',
      sessionToken: 'session-abc',
    })

    expect(results).toHaveLength(1)
    expect(results[0]).toEqual({
      placeId: 'place-123',
      primaryText: 'Bengaluru',
      secondaryText: 'Karnataka, India',
      fullText: 'Bengaluru, Karnataka, India',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete')
    expect(init.headers['X-Goog-Api-Key']).toBe('test-browser-key')
    expect(init.headers['X-Goog-FieldMask']).toContain('suggestions.placePrediction.placeId')
    expect(JSON.parse(init.body)).toEqual({
      input: 'Beng',
      sessionToken: 'session-abc',
      includedPrimaryTypes: ['(cities)'],
    })
  })

  it('throws LocationServiceError when Google Places API returns an error', async () => {
    vi.stubEnv('VITE_GOOGLE_PLACES_API_KEY', 'test-browser-key')
    vi.stubEnv('VITE_LOCATION_PROVIDER_MODE', 'google')

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      }),
    )

    await expect(
      searchLocations('Mumbai', { mode: 'general', sessionToken: 'tok-1' }),
    ).rejects.toThrow(LocationServiceError)

    await expect(
      getPlaceDetails('place-1', { mode: 'general', sessionToken: 'tok-1' }),
    ).rejects.toThrow(LocationServiceError)
  })
})
