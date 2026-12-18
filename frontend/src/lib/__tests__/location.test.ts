import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getPlaceDetails,
  LocationServiceError,
  searchLocations,
} from '../location'

describe('location service (backend-proxied)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('calls backend /api/locations/autocomplete with credentials and no Google API key', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 'place-123',
          primary_text: 'Bengaluru',
          secondary_text: 'Karnataka, India',
          full_text: 'Bengaluru, Karnataka, India',
        },
      ],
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
    expect(url).toMatch(/\/api\/locations\/autocomplete$/)
    expect(init.credentials).toBe('include')
    expect(init.headers['X-Goog-Api-Key']).toBeUndefined()
    expect(JSON.parse(init.body)).toEqual({
      query: 'Beng',
      mode: 'city',
      session_token: 'session-abc',
    })
  })

  it('calls backend /api/locations/details/{placeId} with credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        place_id: 'place-123',
        formatted_address: 'Indiranagar, Bengaluru, Karnataka 560038, India',
        area_locality: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        country: 'India',
        latitude: 12.9784,
        longitude: 77.6408,
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const details = await getPlaceDetails('place-123', {
      mode: 'address',
      sessionToken: 'session-abc',
    })

    expect(details.city).toBe('Bengaluru')
    expect(details.postal_code).toBe('560038')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/locations\/details\/place-123\?mode=address&session_token=session-abc$/)
    expect(init.credentials).toBe('include')
  })

  it('throws LocationServiceError when backend location endpoint fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ detail: 'Location search service is temporarily unavailable.' }),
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
