import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import LocationSelector from '../components/ui/LocationSelector'
import { api, ApiError, type LocationData } from '../lib/api'

export default function CreateEventPage() {
  const navigate = useNavigate()

  const [hasSavedAddress, setHasSavedAddress] = useState<boolean | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [budget, setBudget] = useState('1000')
  const [currency, setCurrency] = useState('INR')
  const [joiningDeadline, setJoiningDeadline] = useState('')
  const [exchangeDate, setExchangeDate] = useState('')
  const [exchangeLocation, setExchangeLocation] = useState<LocationData | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const addr = await api.getMyDeliveryAddress()
        setHasSavedAddress(Boolean(addr))
      } catch {
        setHasSavedAddress(null)
      }
    })()
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const parsedBudget = Number(budget)
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setError('Gift budget must be a positive number.')
      return
    }
    if (!joiningDeadline || !exchangeDate) {
      setError('Please select both a joining deadline and a gift exchange date.')
      return
    }
    if (joiningDeadline >= exchangeDate) {
      setError('The joining deadline must be before the gift exchange date.')
      return
    }

    setSubmitting(true)
    try {
      const created = await api.createEvent({
        name: name.trim(),
        description: description.trim() || undefined,
        budget: parsedBudget,
        currency: currency.trim() || 'INR',
        joining_deadline: joiningDeadline,
        exchange_date: exchangeDate,
        location: exchangeLocation,
      })
      navigate(`/events/${created.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create Secret Santa event.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardLayout
      title="Host Secret Santa"
      subtitle="Set up your gift exchange and invite friends from anywhere."
    >
      <div className="mb-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1 font-display text-sm font-bold text-xmasred hover:underline"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <section
        className="mx-auto max-w-2xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <h2 className="font-display text-2xl font-bold text-cocoa">Event Details</h2>
        <p className="mt-1 text-base text-cocoa/80">
          You’ll automatically be added as the host and get a shareable invite link right after creation.
        </p>

        {hasSavedAddress === false && (
          <div className="mt-5 rounded-2xl border-2 border-xmasred/50 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            <p className="font-bold">
              Please save your address in My Address before creating an event.
            </p>
            <p className="mt-1 text-xs">
              A saved address is required so gift deliveries and event participation can be coordinated smoothly.
            </p>
            <Link
              to="/dashboard?tab=address"
              className="mt-2.5 inline-block rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
            >
              Go to My Address →
            </Link>
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="event-name" className="block font-display text-sm font-bold text-cocoa">
              Event Name <span className="text-xmasred">*</span>
            </label>
            <input
              id="event-name"
              type="text"
              required
              minLength={2}
              maxLength={255}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. College Squad Secret Santa 2026"
              className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="event-desc" className="block font-display text-sm font-bold text-cocoa">
              Event Description <span className="font-hand font-normal text-cocoa/70">(optional)</span>
            </label>
            <textarea
              id="event-desc"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add any shipping notes, theme ideas, or festive reminders for your group."
              className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-budget" className="block font-display text-sm font-bold text-cocoa">
                Gift Budget <span className="text-xmasred">*</span>
              </label>
              <input
                id="event-budget"
                type="number"
                required
                min="1"
                step="1"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="event-currency" className="block font-display text-sm font-bold text-cocoa">
                Currency
              </label>
              <select
                id="event-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="joining-deadline" className="block font-display text-sm font-bold text-cocoa">
                Joining Deadline <span className="text-xmasred">*</span>
              </label>
              <input
                id="joining-deadline"
                type="date"
                required
                value={joiningDeadline}
                onChange={(e) => setJoiningDeadline(e.target.value)}
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exchange-date" className="block font-display text-sm font-bold text-cocoa">
                Gift Exchange Date <span className="text-xmasred">*</span>
              </label>
              <input
                id="exchange-date"
                type="date"
                required
                value={exchangeDate}
                onChange={(e) => setExchangeDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>
          </div>

          <LocationSelector
            id="event-location"
            label="Exchange Location"
            mode="general"
            value={exchangeLocation}
            onChange={setExchangeLocation}
            placeholder="Search a city, locality, or venue (leave blank if remote)..."
            helperText="Optional — leave blank if this Secret Santa exchange is completely remote."
          />

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || hasSavedAddress === false}
              className="pill-btn disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Creating Event...' : 'Create Secret Santa Event'}
            </button>
          </div>
        </form>
      </section>
    </DashboardLayout>
  )
}
