import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError, type EventInvitePreview } from '../lib/api'
import { formatCurrency, formatDate } from '../lib/format'
import { formatLocationSummary } from '../lib/location'

export default function InvitePreviewPage() {
  const { inviteCode = '' } = useParams<{ inviteCode: string }>()
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [preview, setPreview] = useState<EventInvitePreview | null>(null)
  const [hasSavedAddress, setHasSavedAddress] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadPreview() {
      setLoading(true)
      setError(null)
      try {
        const data = await api.getInvitePreview(inviteCode)
        if (active) setPreview(data)
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Invitation not found.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    if (!authLoading && inviteCode) {
      void loadPreview()
    }
    if (!authLoading && user) {
      void (async () => {
        try {
          const addr = await api.getMyDeliveryAddress()
          setHasSavedAddress(Boolean(addr))
        } catch {
          setHasSavedAddress(null)
        }
      })()
    }
    return () => {
      active = false
    }
  }, [inviteCode, authLoading, user?.id])

  const handleJoin = async () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    setJoining(true)
    setError(null)
    try {
      const event = await api.joinEvent(inviteCode)
      navigate(`/events/${event.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to join this event.')
    } finally {
      setJoining(false)
    }
  }

  return (
    <DashboardLayout
      title="You’re Invited to Secret Santa!"
      subtitle="Review the event details below and join the gift exchange."
    >
      <div className="mx-auto max-w-2xl">
        {loading || authLoading ? (
          <div className="rounded-3xl bg-cream p-8 text-center shadow-md">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-xmasred/25 border-t-xmasred" />
            <p className="mt-3 text-base text-cocoa/80">Loading invitation details...</p>
          </div>
        ) : error && !preview ? (
          <div className="rounded-3xl bg-cream p-8 text-center shadow-md">
            <p className="font-display text-xl font-bold text-xmasdeep">Invitation Unavailable</p>
            <p className="mt-2 text-base text-cocoa/80">{error}</p>
            <Link to={user ? '/dashboard' : '/'} className="pill-btn mt-6">
              Go Home
            </Link>
          </div>
        ) : preview ? (
          <div
            className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-xmasred">
                  Hosted by {preview.host_name}
                </p>
                <h2 className="mt-1 font-display text-3xl font-bold text-cocoa">{preview.name}</h2>
              </div>
              <span className="rounded-full bg-gold/25 px-3.5 py-1 font-display text-xs font-bold uppercase tracking-wide text-cocoa">
                {preview.status}
              </span>
            </div>

            {preview.description && (
              <p className="mt-4 rounded-2xl bg-parchment/60 p-4 text-base text-cocoa/90">
                {preview.description}
              </p>
            )}

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-cocoa/10 bg-white/70 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Gift Budget</dt>
                <dd className="mt-1 font-display text-xl font-bold text-cocoa">
                  {formatCurrency(preview.budget, preview.currency)}
                </dd>
              </div>
              <div className="rounded-2xl border border-cocoa/10 bg-white/70 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Joining Deadline</dt>
                <dd className="mt-1 font-display text-lg font-bold text-cocoa">
                  {formatDate(preview.joining_deadline)}
                </dd>
              </div>
              <div className="rounded-2xl border border-cocoa/10 bg-white/70 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Exchange Date</dt>
                <dd className="mt-1 font-display text-lg font-bold text-cocoa">
                  {formatDate(preview.exchange_date)}
                </dd>
              </div>
            </dl>

            <p className="mt-4 text-sm text-cocoa/85">
              <strong>Exchange Location:</strong>{' '}
              {formatLocationSummary(preview.location) || 'Remote / No specific location'}
            </p>

            <p className="mt-4 text-sm text-cocoa/75">
              {preview.participant_count}{' '}
              {preview.participant_count === 1 ? 'participant has' : 'participants have'} joined so far.
            </p>

            {preview.status === 'open' && preview.late_joining_enabled && preview.can_join && (
              <div className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
                Late joining is enabled by the organizer — you can still join before the draw!
              </div>
            )}

            {preview.status === 'drawn' && preview.post_draw_joining_enabled && preview.can_join && (
              <div className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
                Post-draw joining is enabled by the organizer — join to add your wishlist & restrictions and trigger a minimum-change rematch!
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
                {error}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!user ? (
                <button type="button" onClick={handleJoin} className="pill-btn">
                  Sign in to Join Event
                </button>
              ) : preview.already_joined ? (
                <Link to={`/events/${preview.id}`} className="pill-btn">
                  Open Event Dashboard →
                </Link>
              ) : preview.can_join ? (
                hasSavedAddress === false ? (
                  <div className="w-full rounded-2xl border-2 border-xmasred/50 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
                    <p className="font-bold">
                      Please save your address in My Address before joining this event.
                    </p>
                    <Link
                      to="/dashboard?tab=address"
                      className="mt-2.5 inline-block rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
                    >
                      Go to My Address →
                    </Link>
                  </div>
                ) : (
                  <button type="button" onClick={handleJoin} disabled={joining} className="pill-btn disabled:opacity-60">
                    {joining ? 'Joining...' : 'Join Event'}
                  </button>
                )
              ) : (
                <div className="rounded-2xl border border-gold bg-gold/15 px-4 py-3 text-sm font-bold text-cocoa">
                  {preview.join_blocked_reason}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  )
}
