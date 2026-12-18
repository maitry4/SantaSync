import type { FormEvent } from 'react'
import type { DeliveryAddressInput } from '../../lib/api'

export interface DeliveryAddressFormProps {
  value: DeliveryAddressInput
  onChange: (next: DeliveryAddressInput) => void
  onSubmit?: (e: FormEvent) => void | Promise<void>
  submitLabel?: string
  submitting?: boolean
  idPrefix?: string
  variant?: 'user' | 'organization'
  disabled?: boolean
}

export const EMPTY_DELIVERY_ADDRESS: DeliveryAddressInput = {
  recipient_name: '',
  address_line1: '',
  phone: '',
}

export default function DeliveryAddressForm({
  value,
  onChange,
  onSubmit,
  submitLabel = 'Save Address',
  submitting = false,
  idPrefix = 'addr',
  variant = 'user',
  disabled = false,
}: DeliveryAddressFormProps) {
  const updateField = <K extends keyof DeliveryAddressInput>(
    field: K,
    fieldVal: DeliveryAddressInput[K],
  ) => {
    onChange({ ...value, [field]: fieldVal })
  }

  const isOrg = variant === 'organization'

  const fields = (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-detailed-address`} className="block font-display text-sm font-bold text-cocoa">
          Detailed Address <span className="text-xmasred">*</span>
        </label>
        <textarea
          id={`${idPrefix}-detailed-address`}
          rows={3}
          required
          minLength={3}
          maxLength={500}
          disabled={disabled}
          value={value.address_line1}
          onChange={(e) => updateField('address_line1', e.target.value)}
          placeholder={
            isOrg
              ? 'Enter complete organization address (building, street, area, city, state, PIN code)'
              : 'Enter your complete delivery address (house/flat, street, area, city, state, PIN code)'
          }
          className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none disabled:bg-parchment/60"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="block font-display text-sm font-bold text-cocoa">
            Phone Number <span className="text-xmasred">*</span>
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
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none disabled:bg-parchment/60"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-fullname`} className="block font-display text-sm font-bold text-cocoa">
            Full Name <span className="text-xmasred">*</span>
          </label>
          <input
            id={`${idPrefix}-fullname`}
            type="text"
            required
            minLength={2}
            maxLength={255}
            disabled={disabled}
            value={value.recipient_name}
            onChange={(e) => updateField('recipient_name', e.target.value)}
            placeholder={
              isOrg
                ? 'Volunteer / contact person full name'
                : 'Your full name'
            }
            className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-sm text-cocoa focus:border-xmasred focus:outline-none disabled:bg-parchment/60"
          />
          {isOrg && (
            <p className="mt-1 text-xs text-cocoa/70">
              Volunteer or organization contact person only — never enter children’s names.
            </p>
          )}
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
