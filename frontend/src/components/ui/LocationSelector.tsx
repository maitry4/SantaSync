import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  createSessionToken,
  formatLocationSummary,
  getPlaceDetails,
  searchLocations,
  type LocationData,
  type LocationSearchMode,
  type LocationSuggestion,
} from '../../lib/location'

export interface LocationSelectorProps {
  id?: string
  label: string
  value: LocationData | null
  onChange: (location: LocationData | null) => void
  mode?: LocationSearchMode
  required?: boolean
  placeholder?: string
  helperText?: string
  disabled?: boolean
  error?: string | null
  searchFn?: typeof searchLocations
  detailsFn?: typeof getPlaceDetails
}

const DEBOUNCE_MS = 320

export default function LocationSelector({
  id,
  label,
  value,
  onChange,
  mode = 'general',
  required = false,
  placeholder = 'Search city, area, or venue...',
  helperText,
  disabled = false,
  error: externalError,
  searchFn = searchLocations,
  detailsFn = getPlaceDetails,
}: LocationSelectorProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const listboxId = `${inputId}-listbox`

  const [query, setQuery] = useState(() => formatLocationSummary(value))
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const sessionTokenRef = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const suppressNextSearchRef = useRef(false)

  // Sync display text when external value changes
  useEffect(() => {
    const formatted = formatLocationSummary(value)
    suppressNextSearchRef.current = true
    setQuery(formatted)
    if (!value) {
      setSuggestions([])
      setIsOpen(false)
      setHasSearched(false)
    }
  }, [value])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Debounced autocomplete search
  useEffect(() => {
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false
      return
    }

    const trimmed = query.trim()
    if (disabled || trimmed.length < 2) {
      abortRef.current?.abort()
      setSuggestions([])
      setIsOpen(false)
      setLoading(false)
      setHasSearched(false)
      setApiError(null)
      return
    }

    if (!sessionTokenRef.current) {
      sessionTokenRef.current = createSessionToken()
    }
    const token = sessionTokenRef.current

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setApiError(null)
      try {
        const results = await searchFn(trimmed, {
          mode,
          sessionToken: token,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setSuggestions(results)
        setHasSearched(true)
        setIsOpen(true)
        setActiveIndex(results.length > 0 ? 0 : -1)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setSuggestions([])
        setHasSearched(true)
        setIsOpen(false)
        setApiError(err instanceof Error ? err.message : 'Unable to search locations right now.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [query, mode, disabled, searchFn])

  const handleSelectSuggestion = async (suggestion: LocationSuggestion) => {
    const token = sessionTokenRef.current ?? createSessionToken()
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setApiError(null)
    setIsOpen(false)

    try {
      const details = await detailsFn(suggestion.placeId, {
        mode,
        sessionToken: token,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      // End the Places billing session and reset token for next search
      sessionTokenRef.current = null
      suppressNextSearchRef.current = true
      setQuery(formatLocationSummary(details) || suggestion.fullText)
      setSuggestions([])
      setHasSearched(false)
      onChange(details)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setApiError(err instanceof Error ? err.message : 'Could not load selected location details.')
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }

  const handleClear = () => {
    abortRef.current?.abort()
    sessionTokenRef.current = null
    suppressNextSearchRef.current = true
    setQuery('')
    setSuggestions([])
    setIsOpen(false)
    setHasSearched(false)
    setApiError(null)
    setActiveIndex(-1)
    onChange(null)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < suggestions.length) {
      e.preventDefault()
      void handleSelectSuggestion(suggestions[activeIndex])
    } else if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }

  const displayError = externalError || apiError

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={inputId} className="block font-display text-sm font-bold text-cocoa">
        {label}{' '}
        {required ? (
          <span className="text-xmasred">*</span>
        ) : (
          <span className="font-hand font-normal text-cocoa/70">(optional)</span>
        )}
      </label>

      <div className="relative mt-1">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={
            isOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
          }
          disabled={disabled}
          value={query}
          onChange={(e) => {
            const nextVal = e.target.value
            setQuery(nextVal)
            if (value) {
              // Clearing previous structured selection while user types a new query
              onChange(null)
            }
          }}
          onFocus={() => {
            if (suggestions.length > 0 || (hasSearched && !loading)) {
              setIsOpen(true)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-xl border border-cocoa/20 bg-white py-2.5 pl-3.5 pr-20 text-base text-cocoa focus:border-xmasred focus:outline-none disabled:bg-parchment/60 disabled:opacity-70"
        />

        <div className="absolute inset-y-0 right-2 flex items-center gap-1.5">
          {loading && (
            <span
              role="status"
              aria-label="Searching locations"
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-xmasred/25 border-t-xmasred"
            />
          )}
          {(query || value) && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear selected location"
              className="rounded-full border border-cocoa/20 bg-parchment/70 px-2.5 py-0.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {value && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-emerald-800">
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-display font-bold">
            Selected
          </span>
          <span className="truncate font-medium">
            {[value.city, value.state, value.country].filter(Boolean).join(', ') ||
              value.formatted_address}
          </span>
        </div>
      )}

      {helperText && !displayError && (
        <p className="mt-1 text-xs text-cocoa/70">{helperText}</p>
      )}

      {displayError && (
        <p role="alert" className="mt-1.5 rounded-xl border border-xmasred/40 bg-xmasred/10 px-3 py-1.5 text-xs font-bold text-xmasdeep">
          {displayError}
        </p>
      )}

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-60 w-full overflow-y-auto rounded-2xl border border-cocoa/20 bg-cream py-1 shadow-lg"
        >
          {suggestions.length === 0 ? (
            <div className="px-4 py-3 text-sm text-cocoa/75">
              No matching locations found. Try another city, area, or venue.
            </div>
          ) : (
            suggestions.map((item, idx) => {
              const isActive = idx === activeIndex
              return (
                <button
                  key={item.placeId}
                  id={`${listboxId}-option-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    // Prevent input blur before click registers
                    e.preventDefault()
                  }}
                  onClick={() => void handleSelectSuggestion(item)}
                  className={`flex w-full flex-col px-4 py-2.5 text-left transition-colors ${
                    isActive ? 'bg-xmasred/10 text-xmasdeep' : 'text-cocoa hover:bg-parchment/70'
                  }`}
                >
                  <span className="font-display text-sm font-bold">{item.primaryText}</span>
                  {item.secondaryText && (
                    <span className="text-xs text-cocoa/75">{item.secondaryText}</span>
                  )}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
