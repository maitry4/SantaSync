import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError, type SecretSantaEvent } from '../lib/api'
import { img } from '../lib/assets'
import { formatCurrency, formatDate } from '../lib/format'

const PRIMARY_OPTIONS = [
  {
    id: 'host',
    title: 'Host Secret Santa',
    description: 'Create a festive gift exchange group and invite your friends or team.',
    image: img('gifts'),
    imageAlt: 'Wrapped Christmas gifts',
  },
  {
    id: 'join',
    title: 'Join Existing',
    description: 'Enter an invite code to join a Secret Santa group and draw your match.',
    image: img('friends'),
    imageAlt: 'Friends in Christmas sweaters',
  },
  {
    id: 'fulfil',
    title: 'Fulfil a Wish',
    description: 'Browse verified organization wishlists and become an orphan’s Secret Santa.',
    image: img('teddy'),
    imageAlt: 'Teddy bear with a gift',
  },
] as const

export default function UserDashboardPage() {
  const { user, application, refreshMe } = useAuth()
  const navigate = useNavigate()

  const [selectedPlaceholder, setSelectedPlaceholder] = useState<string | null>(null)
  const [events, setEvents] = useState<SecretSantaEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [orgName, setOrgName] = useState('')
  const [orgDescription, setOrgDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (user?.role === 'organization' || application?.status === 'approved') {
      navigate('/organization/dashboard', { replace: true })
    }
  }, [user, application, navigate])

  useEffect(() => {
    let active = true
    async function loadEvents() {
      setEventsLoading(true)
      try {
        const list = await api.getMyEvents()
        if (active) setEvents(list)
      } catch {
        // Keep dashboard usable even if events list fails
      } finally {
        if (active) setEventsLoading(false)
      }
    }
    void loadEvents()
    return () => {
      active = false
    }
  }, [])

  const handleOptionClick = (id: 'host' | 'join' | 'fulfil', title: string) => {
    if (id === 'host') {
      navigate('/events/new')
      return
    }
    if (id === 'join') {
      navigate('/events/join')
      return
    }
    setSelectedPlaceholder(title)
  }

  const handleApply = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    setSubmitting(true)

    try {
      await api.applyAsOrganization({
        organization_name: orgName.trim(),
        description: orgDescription.trim() || undefined,
      })
      await refreshMe()
      setSuccessMsg('Your organization application has been submitted and is pending admin review.')
      setOrgName('')
      setOrgDescription('')
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to submit application.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardLayout
      title={`Hello, ${user?.name ?? 'Friend'}!`}
      subtitle="Choose how you’d like to spread cheer today."
    >
      {/* Three Primary Options */}
      <section aria-label="Primary actions">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PRIMARY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => handleOptionClick(option.id, option.title)}
              className="group flex flex-col items-center rounded-3xl bg-cream p-6 text-center shadow-md transition-transform hover:-translate-y-1 focus-visible:outline-xmasred"
              style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
            >
              <div className="flex h-32 w-full items-center justify-center">
                <img
                  src={option.image}
                  alt={option.imageAlt}
                  className="max-h-full w-auto object-contain transition-transform group-hover:scale-105"
                />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-cocoa">{option.title}</h2>
              <p className="mt-2 flex-1 text-base text-cocoa/80">{option.description}</p>
              <span className="pill-btn mt-5 text-sm md:px-6 md:py-2">
                Open <span aria-hidden="true">→</span>
              </span>
            </button>
          ))}
        </div>

        {selectedPlaceholder && (
          <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-gold bg-cream px-5 py-4 shadow-sm">
            <p className="text-base text-cocoa">
              <strong className="font-display text-xmasred">{selectedPlaceholder}</strong> is coming soon!
              This workflow will be enabled in the next milestone.
            </p>
            <button
              type="button"
              onClick={() => setSelectedPlaceholder(null)}
              className="shrink-0 rounded-full border border-cocoa/20 px-3 py-1 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* My Secret Santa Events */}
      <section
        aria-labelledby="my-events-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="my-events-heading" className="font-display text-2xl font-bold text-cocoa">
              My Secret Santa Events
            </h2>
            <p className="mt-1 text-base text-cocoa/80">
              Events you’ve hosted or joined with friends.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/events/new"
              className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
            >
              + Host Event
            </Link>
            <Link
              to="/events/join"
              className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
            >
              Join with Code
            </Link>
          </div>
        </div>

        {eventsLoading ? (
          <p className="mt-5 text-sm text-cocoa/75">Loading your events...</p>
        ) : events.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-cocoa/10 bg-parchment/60 p-5 text-center">
            <p className="text-base text-cocoa/80">
              You haven’t joined or hosted any Secret Santa events yet.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {events.map((ev) => (
              <Link
                key={ev.id}
                to={`/events/${ev.id}`}
                className="flex flex-col justify-between rounded-2xl border border-cocoa/10 bg-white/85 p-5 transition-transform hover:-translate-y-0.5 hover:border-xmasred/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-gold/25 px-2.5 py-0.5 font-display text-xs font-bold uppercase text-cocoa">
                      {ev.status}
                    </span>
                    <span className="font-display text-xs font-bold text-xmasred">
                      {ev.is_host ? 'Host' : 'Participant'}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold text-cocoa">{ev.name}</h3>
                  <p className="mt-1 text-sm text-cocoa/75">
                    Budget: {formatCurrency(ev.budget, ev.currency)} · Exchange: {formatDate(ev.exchange_date)}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs font-bold text-cocoa/70">
                  <span>{ev.participant_count} participants</span>
                  <span className="font-display text-xmasred">Open Event →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Separate Apply as an Organization Section */}
      <section
        aria-labelledby="org-apply-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="org-apply-heading" className="font-display text-2xl font-bold text-cocoa">
              Apply as an Organization
            </h2>
            <p className="mt-1 text-base text-cocoa/80">
              Representing an orphanage, shelter, or community group? Apply to submit wishlists.
            </p>
          </div>
          {application && (
            <span
              className={`inline-flex self-start rounded-full px-4 py-1 font-display text-sm font-bold uppercase tracking-wide ${
                application.status === 'pending'
                  ? 'bg-gold/25 text-cocoa'
                  : application.status === 'rejected'
                    ? 'bg-xmasred/15 text-xmasdeep'
                    : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              Status: {application.status}
            </span>
          )}
        </div>

        {successMsg && (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {successMsg}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            {errorMsg}
          </div>
        )}

        {application ? (
          <div className="mt-5 rounded-2xl border border-cocoa/10 bg-parchment/70 p-5">
            <p className="font-display text-lg font-bold text-cocoa">{application.organization_name}</p>
            {application.description && <p className="mt-1 text-cocoa/85">{application.description}</p>}
            <p className="mt-3 text-sm text-cocoa/70">
              Submitted on {new Date(application.created_at).toLocaleDateString()}
            </p>

            {application.status === 'pending' && (
              <p className="mt-3 text-base font-bold text-cocoa">
                Your application is currently under review by an admin. Additional submissions are disabled.
              </p>
            )}
            {application.status === 'rejected' && (
              <p className="mt-3 text-base font-bold text-xmasdeep">
                Your organization application was rejected. You remain a normal user and cannot submit another application.
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleApply} className="mt-5 grid grid-cols-1 gap-4 md:max-w-xl">
            <div>
              <label htmlFor="org-name" className="block font-display text-sm font-bold text-cocoa">
                Organization Name <span className="text-xmasred">*</span>
              </label>
              <input
                id="org-name"
                type="text"
                required
                minLength={2}
                maxLength={255}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Hope Valley Children's Home"
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="org-desc" className="block font-display text-sm font-bold text-cocoa">
                Short Description <span className="font-hand font-normal text-cocoa/70">(optional)</span>
              </label>
              <textarea
                id="org-desc"
                rows={3}
                maxLength={1000}
                value={orgDescription}
                onChange={(e) => setOrgDescription(e.target.value)}
                placeholder="Briefly describe your organization and the community you serve."
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={submitting}
                className="pill-btn disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Organization Application'}
              </button>
            </div>
          </form>
        )}
      </section>
    </DashboardLayout>
  )
}
