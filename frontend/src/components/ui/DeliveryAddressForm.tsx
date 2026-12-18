import { useState, type FormEvent } from 'react'
import type { DeliveryAddressInput } from '../../lib/api'
import type { LocationData } from '../../lib/location'
import LocationSelector from './LocationSelector'

export interface DeliveryAddressFormProps {
  value: DeliveryAddressInput
  onChange: (next: DeliveryAddressInput) => void
  onSubmit?: (e: FormEvent) => void | Promise<void>
  submitLabel?: string
  submitting?: boolean
  idPrefix?: string
  showLocationSearch?: boolean
  disabled?: boolean
}

export const EMPTY_DELIVERY_ADDRESS: DeliveryAddressInput = {
  recipient_name: '',
  address_line1: '',
  area_locality: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  landmark: '',
  phone: '',
  place_id: null,
  formatted_address: null,
  latitude: null,
  longitude: null,
}

export default function DeliveryAddressForm({
  value,
  onChange,
  onSubmit,
  submitLabel = 'Save Delivery Address',
  submitting = false,
  idPrefix = 'addr',
  showLocationSearch = true,
  disabled = false,
}: DeliveryAddressFormProps) {
  const [selectedLoc, setSelectedLoc] = useState<LocationData | null>(null)

  const updateField = <K extends keyof DeliveryAddressInput>(
    field: K,
    fieldVal: DeliveryAddressInput[K],
  ) => {
    onChange({ ...value, [field]: fieldVal })
  }

  const handleLocationSelect = (loc: LocationData | null) => {
    setSelectedLoc(loc)
    if (!loc) {
      onChange({
        ...value,
        place_id: null,
        formatted_address: null,
        latitude: null,
        longitude: null,
      })
      return
    }
    onChange({
      ...value,
      area_locality: loc.area_locality || value.area_locality,
      city: loc.city || value.city,
      state: loc.state || value.state,
      postal_code: loc.postal_code || value.postal_code,
      country: loc.country || value.country,
      place_id: loc.place_id ?? null,
      formatted_address: loc.formatted_address ?? null,
      latitude: loc.latitude ?? null,
      longitude: loc.longitude ?? null,
    })
  }

  const fields = (
    <div className="space-y-4">
      {showLocationSearch && (
        <LocationSelector
          id={`${idPrefix}-search`}
          label="Search Area / Address (Optional Helper)"
          mode="address"
          value={selectedLoc}
          onChange={handleLocationSelect}
          disabled={disabled}
          placeholder="Search street, locality, or PIN area to auto-fill city/state..."
          helperText="Optional helper — you can also enter or edit every address field directly below."
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-recipient`} className="block font-display text-sm font-bold text-cocoa">
            Full Recipient Name <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-recipient`}
            type="text"
            required
            minLength={2}
            maxLength={255}
            disabled={disabled}
            value={value.recipient_name}
            onChange={(e) => updateField('recipient_name', e.target.value)}
            placeholder="e.g. Hope Valley Reception / Priya Sharma"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-phone`} className="block font-display text-sm font-bold text-cocoa">
            Contact Phone Number <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            required
            minLength={6}
            maxLength={32}
            disabled={disabled}
            value={value.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            placeholder="e.g. +91 98765 43210"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-line1`} className="block font-display text-sm font-bold text-cocoa">
          House / Flat / Building & Street Address <span className="text-xmasred">*</span>
        </label>
        <input
          id={`${idPrefix}-line1`}
          type="text"
          required
          minLength={3}
          maxLength={500}
          disabled={disabled}
          value={value.address_line1}
          onChange={(e) => updateField('address_line1', e.target.value)}
          placeholder="e.g. Flat 4B, Sunrise Apartments, 12 MG Road"
          className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-area`} className="block font-display text-sm font-bold text-cocoa">
            Area / Locality <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-area`}
            type="text"
            required
            minLength={2}
            maxLength={255}
            disabled={disabled}
            value={value.area_locality}
            onChange={(e) => updateField('area_locality', e.target.value)}
            placeholder="e.g. Indiranagar"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-landmark`} className="block font-display text-sm font-bold text-cocoa">
            Landmark <span className="font-hand font-normal text-cocoa/70">(optional)</span>
          </label>
          <input
            id={`${idPrefix}-landmark`}
            type="text"
            maxLength={255}
            disabled={disabled}
            value={value.landmark ?? ''}
            onChange={(e) => updateField('landmark', e.target.value)}
            placeholder="e.g. Near Metro Station"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={`${idPrefix}-city`} className="block font-display text-sm font-bold text-cocoa">
            City <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            required
            minLength={2}
            maxLength={120}
            disabled={disabled}
            value={value.city}
            onChange={(e) => updateField('city', e.target.value)}
            placeholder="e.g. Bengaluru"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-state`} className="block font-display text-sm font-bold text-cocoa">
            State <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-state`}
            type="text"
            required
            minLength={2}
            maxLength={120}
            disabled={disabled}
            value={value.state}
            onChange={(e) => updateField('state', e.target.value)}
            placeholder="e.g. Karnataka"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-postal`} className="block font-display text-sm font-bold text-cocoa">
            PIN / Postal Code <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-postal`}
            type="text"
            required
            minLength={3}
            maxLength={32}
            disabled={disabled}
            value={value.postal_code}
            onChange={(e) => updateField('postal_code', e.target.value)}
            placeholder="e.g. 560038"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-country`} className="block font-display text-sm font-bold text-cocoa">
            Country <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-country`}
            type="text"
            required
            minLength={2}
            maxLength={120}
            disabled={disabled}
            value={value.country}
            onChange={(e) => updateField('country', e.target.value)}
            placeholder="e.g. India"
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none"
          />
        </div>
      </div>

      {onSubmit && (
        <div className="pt-1">
          <button type="submit" disabled={submitting || disabled} className="pill-btn text-sm disabled:opacity-60">
            {submitting ? 'Saving...' : submitLabel}
          </button>
        </div>
      )}
    </div>
  )

  if (onSubmit) {
    return <form onSubmit={onSubmit}>{fields}</form>
  }
  return fields
}
