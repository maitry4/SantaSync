import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LocationSelector from '../LocationSelector'
import type { LocationData } from '../../../lib/location'

describe('LocationSelector', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('debounces search, selects a suggestion, and clears selection', async () => {
    const searchFn = vi.fn().mockResolvedValue([
      {
        placeId: 'p-1',
        primaryText: 'Bengaluru',
        secondaryText: 'Karnataka, India',
        fullText: 'Bengaluru, Karnataka, India',
      },
    ])
    const detailsResult: LocationData = {
      place_id: 'p-1',
      formatted_address: 'Bengaluru, Karnataka, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
    }
    const detailsFn = vi.fn().mockResolvedValue(detailsResult)
    const onChange = vi.fn()

    const { rerender } = render(
      <LocationSelector
        label="Exchange Location"
        value={null}
        onChange={onChange}
        searchFn={searchFn}
        detailsFn={detailsFn}
      />,
    )

    const input = screen.getByRole('combobox')
    fireEvent.change(input, { target: { value: 'Be' } })
    fireEvent.change(input, { target: { value: 'Beng' } })

    // Debounced: should not fire immediately
    expect(searchFn).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })

    expect(searchFn).toHaveBeenCalledTimes(1)
    expect(searchFn.mock.calls[0][0]).toBe('Beng')
    const sessionToken = searchFn.mock.calls[0][1].sessionToken

    const option = await screen.findByRole('option')
    await act(async () => {
      fireEvent.click(option)
      await Promise.resolve()
    })

    expect(detailsFn).toHaveBeenCalledWith('p-1', expect.objectContaining({ sessionToken }))
    expect(onChange).toHaveBeenCalledWith(detailsResult)

    // Rerender with selected value and test Clear button
    rerender(
      <LocationSelector
        label="Exchange Location"
        value={detailsResult}
        onChange={onChange}
        searchFn={searchFn}
        detailsFn={detailsFn}
      />,
    )

    const clearBtn = screen.getByRole('button', { name: /clear selected location/i })
    fireEvent.click(clearBtn)
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('shows empty state when no suggestions match', async () => {
    const searchFn = vi.fn().mockResolvedValue([])
    const detailsFn = vi.fn()

    render(
      <LocationSelector
        label="City"
        value={null}
        onChange={vi.fn()}
        searchFn={searchFn}
        detailsFn={detailsFn}
      />,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Zzznowhere' } })
    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })

    expect(screen.getByText(/no matching locations found/i)).toBeInTheDocument()
  })

  it('handles API failures gracefully with an alert error message', async () => {
    const searchFn = vi.fn().mockRejectedValue(new Error('Google Places API unavailable'))
    const detailsFn = vi.fn()

    render(
      <LocationSelector
        label="City"
        value={null}
        onChange={vi.fn()}
        searchFn={searchFn}
        detailsFn={detailsFn}
      />,
    )

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Mumbai' } })
    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })

    expect(screen.getByRole('alert')).toHaveTextContent('Google Places API unavailable')
  })
})
