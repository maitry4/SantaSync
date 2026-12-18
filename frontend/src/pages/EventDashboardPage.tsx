import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import SantaSyncMemoriesSection from '../components/memories/SantaSyncMemoriesSection'
import { useAuth } from '../context/AuthContext'
import {
  api,
  ApiError,
  type EventParticipant,
  type MyAssignment,
  type PairingRestriction,
  type ParticipantWishlistItem,
  type SecretSantaEvent,
} from '../lib/api'
import { formatCurrency, formatDate, openAmazonGiftSearch } from '../lib/format'
import { formatLocationSummary } from '../lib/location'

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-emerald-100 text-emerald-800',
  drawn: 'bg-gold/30 text-cocoa',
  completed: 'bg-cocoa/15 text-cocoa',
}

type EventTab = 'assignment' | 'memories' | 'wishlist' | 'restrictions' | 'participants'

function getDefaultTabForStatus(status: string): EventTab {
  if (status === 'completed') return 'memories'
  if (status === 'drawn') return 'assignment'
  return 'wishlist'
}

export default function EventDashboardPage() {
  const { eventId = '' } = useParams<{ eventId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<EventTab>('wishlist')

  const [event, setEvent] = useState<SecretSantaEvent | null>(null)
  const [participants, setParticipants] = useState<EventParticipant[]>([])
  const [wishlist, setWishlist] = useState<ParticipantWishlistItem[]>([])
  const [restrictions, setRestrictions] = useState<PairingRestriction[]>([])
  const [assignment, setAssignment] = useState<MyAssignment | null>(null)

  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Invite copy state
  const [copied, setCopied] = useState(false)

  // Draw confirmation state
  const [confirmDrawOpen, setConfirmDrawOpen] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [completingEvent, setCompletingEvent] = useState(false)

  // Remove participant confirmation state
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<EventParticipant | null>(null)
  const [removingParticipant, setRemovingParticipant] = useState(false)
  const [togglingLateJoining, setTogglingLateJoining] = useState(false)
  const [togglingPostDrawJoining, setTogglingPostDrawJoining] = useState(false)
  const [rematching, setRematching] = useState(false)
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)
  const [leavingEvent, setLeavingEvent] = useState(false)

  // Wishlist add/edit state
  const [itemName, setItemName] = useState('')
  const [itemDesc, setItemDesc] = useState('')
  const [itemUrl, setItemUrl] = useState('')
  const [savingWishlist, setSavingWishlist] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editUrl, setEditUrl] = useState('')

  // Restriction state
  const [selectedRestrictedUserId, setSelectedRestrictedUserId] = useState('')
  const [savingRestriction, setSavingRestriction] = useState(false)

  // Assignment Amazon selected item
  const [selectedWishlistItemForAmazon, setSelectedWishlistItemForAmazon] = useState<string>('')

  const loadAll = useCallback(async () => {
    if (!eventId) return
    setLoading(true)
    setPageError(null)
    try {
      const [ev, parts, wl, rests] = await Promise.all([
        api.getEvent(eventId),
        api.getEventParticipants(eventId),
        api.getMyWishlist(eventId),
        api.getMyRestrictions(eventId),
      ])
      setEvent(ev)
      setParticipants(parts)
      setWishlist(wl)
      setRestrictions(rests)

      if ((ev.status === 'drawn' || ev.status === 'completed') && ev.my_participant_status !== 'pending_rematch') {
        const myAssign = await api.getMyAssignment(eventId)
        setAssignment(myAssign)
        if (myAssign.recipient_wishlist.length > 0) {
          setSelectedWishlistItemForAmazon(myAssign.recipient_wishlist[0].item_name)
        }
      } else {
        setAssignment(null)
      }
      setActiveTab((prev) => {
        const isPendingRematch = ev.my_participant_status === 'pending_rematch'
        if (isPendingRematch && prev === 'assignment') {
          return 'wishlist'
        }
        const disabledInNewStatus =
          (ev.status === 'open' && (prev === 'assignment' || prev === 'memories')) ||
          (ev.status === 'drawn' &&
            ((prev === 'restrictions' && !isPendingRematch) ||
              (prev === 'assignment' && isPendingRematch) ||
              prev === 'memories')) ||
          (ev.status === 'completed' && (prev === 'wishlist' || prev === 'restrictions'))
        if (disabledInNewStatus || (prev === 'wishlist' && !isPendingRematch)) {
          return isPendingRematch ? 'wishlist' : getDefaultTabForStatus(ev.status)
        }
        return prev
      })
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Unable to load Secret Santa event.')
    } finally {
      setLoading(false)
    }
  }, [eventId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const inviteUrl = event ? `${window.location.origin}/invite/${event.invite_code}` : ''

  const handleCopyInvite = async () => {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setActionError('Could not copy automatically. Please copy the link manually.')
    }
  }

  const handleAddWishlistItem = async (e: FormEvent) => {
    e.preventDefault()
    if (!eventId) return
    setActionError(null)
    setActionMsg(null)
    setSavingWishlist(true)
    try {
      const created = await api.addWishlistItem(eventId, {
        item_name: itemName.trim(),
        description: itemDesc.trim() || undefined,
        product_url: itemUrl.trim() || undefined,
      })
      setWishlist((prev) => [...prev, created])
      setItemName('')
      setItemDesc('')
      setItemUrl('')
      setActionMsg('Wishlist item added!')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to add wishlist item.')
    } finally {
      setSavingWishlist(false)
    }
  }

  const startEditingItem = (item: ParticipantWishlistItem) => {
    setEditingItemId(item.id)
    setEditName(item.item_name)
    setEditDesc(item.description ?? '')
    setEditUrl(item.product_url ?? '')
  }

  const handleSaveEditItem = async (itemId: string) => {
    if (!eventId) return
    setActionError(null)
    setSavingWishlist(true)
    try {
      const updated = await api.updateWishlistItem(eventId, itemId, {
        item_name: editName.trim(),
        description: editDesc.trim() || null,
        product_url: editUrl.trim() || null,
      })
      setWishlist((prev) => prev.map((it) => (it.id === itemId ? updated : it)))
      setEditingItemId(null)
      setActionMsg('Wishlist item updated.')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update wishlist item.')
    } finally {
      setSavingWishlist(false)
    }
  }

  const handleDeleteWishlistItem = async (itemId: string) => {
    if (!eventId) return
    setActionError(null)
    try {
      await api.deleteWishlistItem(eventId, itemId)
      setWishlist((prev) => prev.filter((it) => it.id !== itemId))
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to delete wishlist item.')
    }
  }

  const handleAddRestriction = async (e: FormEvent) => {
    e.preventDefault()
    if (!eventId || !selectedRestrictedUserId) return
    setActionError(null)
    setActionMsg(null)
    setSavingRestriction(true)
    try {
      const created = await api.addRestriction(eventId, selectedRestrictedUserId)
      setRestrictions((prev) => [...prev, created])
      setSelectedRestrictedUserId('')
      setActionMsg(`Added pairing restriction for ${created.restricted_user_name}.`)
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to add restriction.')
    } finally {
      setSavingRestriction(false)
    }
  }

  const handleDeleteRestriction = async (restrictionId: string) => {
    if (!eventId) return
    setActionError(null)
    try {
      await api.deleteRestriction(eventId, restrictionId)
      setRestrictions((prev) => prev.filter((r) => r.id !== restrictionId))
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to remove restriction.')
    }
  }

  const handleConfirmDraw = async () => {
    if (!eventId) return
    setDrawing(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const res = await api.startDraw(eventId)
      setConfirmDrawOpen(false)
      setActionMsg(res.message)
      await loadAll()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to run Secret Santa draw.')
      setConfirmDrawOpen(false)
    } finally {
      setDrawing(false)
    }
  }

  const handleCompleteEvent = async () => {
    if (!eventId) return
    setCompletingEvent(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const updated = await api.completeEvent(eventId)
      setEvent(updated)
      setActiveTab('memories')
      setActionMsg(
        'Gift exchange marked as completed! SantaSync Memories is now open for participants to upload their photos.',
      )
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to complete event.')
    } finally {
      setCompletingEvent(false)
    }
  }

  const handleLeaveEvent = async () => {
    if (!eventId) return
    setLeavingEvent(true)
    setActionError(null)
    try {
      await api.leaveEvent(eventId)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to leave event.')
      setConfirmLeaveOpen(false)
    } finally {
      setLeavingEvent(false)
    }
  }

  const handleTogglePostDrawJoining = async () => {
    if (!eventId || !event) return
    setTogglingPostDrawJoining(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const updated = await api.updatePostDrawJoining(eventId, !event.post_draw_joining_enabled)
      setEvent(updated)
      setActionMsg(
        updated.post_draw_joining_enabled
          ? 'Post-draw joining is now enabled. New friends can join via the invite link, add their wishlist/restrictions, and trigger a rematch.'
          : 'Post-draw joining is now disabled.',
      )
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update post-draw joining settings.')
    } finally {
      setTogglingPostDrawJoining(false)
    }
  }

  const handleFinalizePostDrawJoin = async () => {
    if (!eventId) return
    setRematching(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const res = await api.finalizePostDrawJoin(eventId)
      setActionMsg(res.message)
      await loadAll()
      setActiveTab('assignment')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to complete rematch.')
    } finally {
      setRematching(false)
    }
  }

  const handleHostRematchPending = async () => {
    if (!eventId) return
    setRematching(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const res = await api.rematchEvent(eventId, { include_pending: true })
      setActionMsg(res.message)
      await loadAll()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to complete rematch.')
    } finally {
      setRematching(false)
    }
  }

  const handleConfirmRemoveParticipant = async () => {
    if (!eventId || !confirmRemoveTarget) return
    setRemovingParticipant(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const res = await api.removeEventParticipant(eventId, confirmRemoveTarget.id)
      setConfirmRemoveTarget(null)
      setActionMsg(res.message)
      await loadAll()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to remove participant.')
      setConfirmRemoveTarget(null)
    } finally {
      setRemovingParticipant(false)
    }
  }

  const handleToggleLateJoining = async () => {
    if (!eventId || !event) return
    setTogglingLateJoining(true)
    setActionError(null)
    setActionMsg(null)
    try {
      const updated = await api.updateLateJoining(eventId, !event.late_joining_enabled)
      setEvent(updated)
      setActionMsg(
        updated.late_joining_enabled
          ? 'Late joining is now enabled. Friends can join via the invite link even after the deadline.'
          : 'Late joining is now disabled.',
      )
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update late-joining settings.')
    } finally {
      setTogglingLateJoining(false)
    }
  }

  const restrictedUserIds = new Set(restrictions.map((r) => r.restricted_user_id))
  const availableForRestriction = participants.filter(
    (p) => p.user_id !== user?.id && !restrictedUserIds.has(p.user_id),
  )

  const isOpen = event?.status === 'open'
  const isDrawn = event?.status === 'drawn'
  const isPendingRematch = event?.my_participant_status === 'pending_rematch'
  const canEditWishlistOrRestrictions = Boolean(isOpen || (isDrawn && isPendingRematch))

  return (
    <DashboardLayout
      title={event ? event.name : 'Secret Santa Event'}
      subtitle={
        event
          ? event.is_host
            ? 'Host View — Manage participants, invite friends, and run the draw.'
            : 'Participant View — Add your wishlist and view your private match.'
          : undefined
      }
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1 font-display text-sm font-bold text-xmasred hover:underline"
        >
          ← Back to Dashboard
        </Link>

        {event && !event.is_host && (isOpen || isDrawn) && (
          <button
            type="button"
            onClick={() => setConfirmLeaveOpen(true)}
            className="rounded-full border border-xmasred/40 bg-cream px-4 py-1.5 font-display text-xs font-bold text-xmasdeep hover:bg-xmasred hover:text-cream"
          >
            {isDrawn && !isPendingRematch ? 'Withdraw from Event' : 'Leave Event'}
          </button>
        )}
      </div>

      {confirmLeaveOpen && event && (
        <div className="mb-6 rounded-2xl border-2 border-xmasred bg-white p-5 shadow-md">
          <h3 className="font-display text-lg font-bold text-xmasred">
            {isDrawn && !isPendingRematch ? 'Withdraw from Secret Santa Event?' : 'Leave Secret Santa Event?'}
          </h3>
          <p className="mt-1 text-sm text-cocoa/85">
            {isDrawn && !isPendingRematch
              ? 'Withdrawing after the draw will recalculate only the affected assignments while preserving other participants’ matches wherever possible. You will lose access to this event.'
              : 'You will be removed from this event.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={leavingEvent}
              onClick={() => void handleLeaveEvent()}
              className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream disabled:opacity-60"
            >
              {leavingEvent ? 'Processing...' : 'Confirm'}
            </button>
            <button
              type="button"
              disabled={leavingEvent}
              onClick={() => setConfirmLeaveOpen(false)}
              className="rounded-full border border-cocoa/20 px-4 py-1.5 font-display text-xs font-bold text-cocoa"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl bg-cream p-10 text-center shadow-md">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-xmasred/25 border-t-xmasred" />
          <p className="mt-3 text-base text-cocoa/80">Loading event details...</p>
        </div>
      ) : pageError || !event ? (
        <div className="rounded-3xl bg-cream p-8 text-center shadow-md">
          <p className="font-display text-xl font-bold text-xmasdeep">Could not open event</p>
          <p className="mt-2 text-base text-cocoa/80">{pageError ?? 'Event not found.'}</p>
          <Link to="/dashboard" className="pill-btn mt-6">
            Return to Dashboard
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {actionMsg && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 text-sm font-bold text-emerald-900">
              {actionMsg}
            </div>
          )}

          {actionError && (
            <div className="rounded-2xl border border-xmasred/40 bg-xmasred/10 px-5 py-3.5 text-sm font-bold text-xmasdeep">
              {actionError}
            </div>
          )}

          {/* Event Summary Card */}
          <section
            className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-0.5 font-display text-xs font-bold uppercase tracking-wide ${
                      STATUS_BADGE[event.status] ?? 'bg-gold/20 text-cocoa'
                    }`}
                  >
                    Status: {event.status}
                  </span>
                  <span className="rounded-full bg-parchment px-3 py-0.5 font-display text-xs font-bold text-cocoa">
                    {event.is_host ? 'You are Host' : `Hosted by ${event.host_name}`}
                  </span>
                </div>
                {event.description && <p className="mt-3 max-w-2xl text-base text-cocoa/85">{event.description}</p>}
              </div>

              {event.is_host && event.status === 'drawn' && (
                <div className="flex flex-col items-end gap-1.5">
                  <button
                    type="button"
                    disabled={completingEvent}
                    onClick={() => void handleCompleteEvent()}
                    className="pill-btn text-sm disabled:opacity-60"
                  >
                    {completingEvent ? 'Completing...' : 'Mark Exchange Completed'}
                  </button>
                  <p className="text-xs text-cocoa/75">
                    Unlock SantaSync Memories after gifts are exchanged.
                  </p>
                </div>
              )}

              {event.is_host && isOpen && (
                <div className="flex flex-col items-end gap-2">
                  <button
                    type="button"
                    disabled={event.participant_count < 3}
                    onClick={() => setConfirmDrawOpen(true)}
                    className="pill-btn disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Start Secret Santa Draw
                  </button>
                  {event.participant_count < 3 ? (
                    <p className="text-xs text-cocoa/75">
                      Need at least 3 participants to start ({event.participant_count}/3 joined).
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-emerald-800">
                      Ready for draw ({event.participant_count} active participants).
                    </p>
                  )}
                </div>
              )}
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-cocoa/10 bg-white/75 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Budget</dt>
                <dd className="mt-1 font-display text-lg font-bold text-cocoa">
                  {formatCurrency(event.budget, event.currency)}
                </dd>
              </div>
              <div className="rounded-2xl border border-cocoa/10 bg-white/75 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Joining Deadline</dt>
                <dd className="mt-1 font-display text-base font-bold text-cocoa">
                  {formatDate(event.joining_deadline)}
                </dd>
              </div>
              <div className="rounded-2xl border border-cocoa/10 bg-white/75 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Exchange Date</dt>
                <dd className="mt-1 font-display text-base font-bold text-cocoa">
                  {formatDate(event.exchange_date)}
                </dd>
              </div>
              <div className="rounded-2xl border border-cocoa/10 bg-white/75 p-4">
                <dt className="font-display text-xs font-bold uppercase text-cocoa/65">Participants</dt>
                <dd className="mt-1 font-display text-lg font-bold text-cocoa">{event.participant_count}</dd>
              </div>
            </dl>

            <div className="mt-4 rounded-2xl border border-cocoa/10 bg-white/75 px-4 py-3 text-sm text-cocoa/85">
              <span className="font-display text-xs font-bold uppercase text-cocoa/65">Exchange Location: </span>
              <span className="font-bold text-cocoa">
                {formatLocationSummary(event.location) || 'Remote / No specific location'}
              </span>
            </div>

            {/* Draw Confirmation Panel */}
            {confirmDrawOpen && (
              <div className="mt-6 rounded-2xl border-2 border-xmasred bg-white p-5">
                <h3 className="font-display text-lg font-bold text-xmasred">Confirm Secret Santa Draw</h3>
                <p className="mt-2 text-sm text-cocoa/85">
                  This will randomly assign each of the <strong>{event.participant_count}</strong> participants a
                  private recipient while respecting all pairing restrictions. Once started, wishlists, restrictions,
                  and participant lists are permanently locked.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={drawing}
                    onClick={handleConfirmDraw}
                    className="pill-btn text-sm disabled:opacity-60"
                  >
                    {drawing ? 'Generating Assignments...' : 'Confirm & Run Draw'}
                  </button>
                  <button
                    type="button"
                    disabled={drawing}
                    onClick={() => setConfirmDrawOpen(false)}
                    className="rounded-full border border-cocoa/25 px-4 py-2 font-display text-sm font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Host Invite Link Box */}
            {event.is_host && (
              <div className="mt-6 rounded-2xl border border-gold/60 bg-parchment/70 p-4">
                <p className="font-display text-sm font-bold text-cocoa">Shareable Invitation Link</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    aria-label="Invitation URL"
                    className="w-full rounded-xl border border-cocoa/15 bg-white px-3 py-2 font-mono text-xs text-cocoa sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="shrink-0 rounded-full bg-xmasred px-5 py-2 font-display text-sm font-bold text-cream hover:bg-xmasdeep"
                  >
                    {copied ? 'Copied!' : 'Copy Invite Link'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-cocoa/75">
                  Invite Code: <span className="font-mono font-bold text-cocoa">{event.invite_code}</span>
                </p>

                {isOpen && (
                  <div className="mt-4 flex flex-col justify-between gap-3 border-t border-cocoa/10 pt-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-cocoa">Late Participant Arrival</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-display text-xs font-bold uppercase ${
                            event.late_joining_enabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-cocoa/10 text-cocoa/75'
                          }`}
                        >
                          {event.late_joining_enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-cocoa/75">
                        Allow new participants to join via the invite link even after the original deadline (without changing the deadline).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingLateJoining}
                      onClick={handleToggleLateJoining}
                      className={`shrink-0 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors disabled:opacity-60 ${
                        event.late_joining_enabled
                          ? 'border border-xmasred/40 bg-white text-xmasdeep hover:bg-xmasred hover:text-cream'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {togglingLateJoining
                        ? 'Updating...'
                        : event.late_joining_enabled
                          ? 'Disable Late Joining'
                          : 'Enable Late Joining'}
                    </button>
                  </div>
                )}
                {isDrawn && (
                  <div className="mt-4 space-y-3 border-t border-cocoa/10 pt-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-cocoa">Post-Draw Joining</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-display text-xs font-bold uppercase ${
                              event.post_draw_joining_enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-cocoa/10 text-cocoa/75'
                            }`}
                          >
                            {event.post_draw_joining_enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-cocoa/75">
                          Allow new participants to join after the draw, submit their wishlist & restrictions, and run a minimum-change rematch.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={togglingPostDrawJoining}
                        onClick={() => void handleTogglePostDrawJoining()}
                        className={`shrink-0 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors disabled:opacity-60 ${
                          event.post_draw_joining_enabled
                            ? 'border border-xmasred/40 bg-white text-xmasdeep hover:bg-xmasred hover:text-cream'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {togglingPostDrawJoining
                          ? 'Updating...'
                          : event.post_draw_joining_enabled
                            ? 'Disable Post-Draw Joining'
                            : 'Enable Post-Draw Joining'}
                      </button>
                    </div>

                    {(event.pending_rematch_count ?? 0) > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-gold/15 p-3">
                        <p className="text-xs font-bold text-cocoa">
                          {event.pending_rematch_count} participant(s) joined after the draw and are awaiting rematch.
                        </p>
                        <button
                          type="button"
                          disabled={rematching}
                          onClick={() => void handleHostRematchPending()}
                          className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep disabled:opacity-60"
                        >
                          {rematching ? 'Rematching...' : 'Rematch Pending Participants'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {isDrawn && isPendingRematch && (
            <div className="rounded-3xl border-2 border-gold bg-cream p-6 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="rounded-full bg-gold/30 px-3 py-0.5 font-display text-xs font-bold uppercase text-cocoa">
                    Pending Rematch
                  </span>
                  <h2 className="mt-2 font-display text-xl font-bold text-cocoa">
                    Complete Your Wishlist & Restrictions to Join the Draw
                  </h2>
                  <p className="mt-1 text-sm text-cocoa/80">
                    Add your wishlist items and any pairing restrictions below, then click{' '}
                    <strong>Finalize & Join Draw</strong> to run a minimum-change rematch and reveal your private match.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rematching}
                  onClick={() => void handleFinalizePostDrawJoin()}
                  className="pill-btn text-sm disabled:opacity-60"
                >
                  {rematching ? 'Rematching...' : 'Finalize & Join Draw'}
                </button>
              </div>
            </div>
          )}

          {/* Event Content Tabs */}
          {(() => {
            const eventTabs: {
              id: EventTab
              label: string
              disabled: boolean
              disabledReason?: string
            }[] = [
              {
                id: 'assignment',
                label: 'My Assignment',
                disabled: event.status === 'open' || isPendingRematch,
                disabledReason: isPendingRematch ? 'Finalize wishlist & rematch first' : 'Available after draw',
              },
              {
                id: 'memories',
                label: 'SantaSync Memories',
                disabled: event.status !== 'completed',
                disabledReason: 'Available after exchange',
              },
              {
                id: 'wishlist',
                label: 'My Wishlist',
                disabled: event.status === 'completed' || (isDrawn && !isPendingRematch),
                disabledReason:
                  event.status === 'completed' ? 'Exchange completed' : 'Locked after draw',
              },
              {
                id: 'restrictions',
                label: 'Pairing Restrictions',
                disabled: !canEditWishlistOrRestrictions,
                disabledReason: 'Locked after draw',
              },
              {
                id: 'participants',
                label: `Participants (${participants.length})`,
                disabled: false,
              },
            ]

            return (
              <div className="space-y-6">
                <div
                  role="tablist"
                  aria-label="Event sections"
                  className="flex flex-wrap gap-2 rounded-2xl bg-cream/80 p-2 shadow-sm"
                >
                  {eventTabs.map((tab) => {
                    const isActive = activeTab === tab.id && !tab.disabled
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        disabled={tab.disabled}
                        title={tab.disabled ? tab.disabledReason : undefined}
                        onClick={() => {
                          if (!tab.disabled) setActiveTab(tab.id)
                        }}
                        className={`rounded-xl px-4 py-2.5 font-display text-sm font-bold transition-colors ${
                          tab.disabled
                            ? 'cursor-not-allowed bg-parchment/60 text-cocoa/40 line-through decoration-cocoa/30'
                            : isActive
                              ? 'bg-xmasred text-cream shadow-sm'
                              : 'text-cocoa hover:bg-parchment/80 hover:text-xmasred'
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                {/* Tab: Private Assignment Reveal (after draw) */}
                {activeTab === 'assignment' && assignment && (
                  <section
                    aria-labelledby="assignment-heading"
                    className="rounded-3xl border-2 border-xmasred/30 bg-cream p-6 shadow-md md:p-8"
                    style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
                  >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-xmasred">
                    Private Reveal — Only You Can See This
                  </p>
                  <h2 id="assignment-heading" className="mt-1 font-display text-2xl font-bold text-cocoa md:text-3xl">
                    Your Secret Santa Assignment
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openAmazonGiftSearch(
                      selectedWishlistItemForAmazon || assignment.recipient_wishlist[0]?.item_name,
                      assignment.budget,
                      assignment.currency,
                    )
                  }
                  className="pill-btn text-sm"
                >
                  Find something on Amazon ↗
                </button>
              </div>

              <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                <p className="text-sm text-cocoa/75">You are buying a gift for:</p>
                <p className="mt-1 font-display text-2xl font-bold text-xmasred">{assignment.recipient_name}</p>
                {assignment.recipient_city && (
                  <p className="mt-1 text-sm text-cocoa/80">
                    City: <strong>{assignment.recipient_city}</strong>
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-4 text-sm text-cocoa/80">
                  <span>
                    Budget: <strong>{formatCurrency(assignment.budget, assignment.currency)}</strong>
                  </span>
                  <span>
                    Exchange Date: <strong>{formatDate(assignment.exchange_date)}</strong>
                  </span>
                </div>
              </div>

              <div className="mt-6">
                <h3 className="font-display text-lg font-bold text-cocoa">
                  {assignment.recipient_name}’s Wishlist
                </h3>
                {assignment.recipient_wishlist.length === 0 ? (
                  <div className="mt-3 rounded-2xl border border-cocoa/10 bg-parchment/60 p-4 text-sm text-cocoa/80">
                    <p>{assignment.recipient_name} hasn’t added any wishlist items yet.</p>
                    <button
                      type="button"
                      onClick={() => openAmazonGiftSearch(null, assignment.budget, assignment.currency)}
                      className="mt-3 inline-flex items-center gap-1 font-display text-sm font-bold text-xmasred hover:underline"
                    >
                      Find something on Amazon (Gift ideas under{' '}
                      {formatCurrency(assignment.budget, assignment.currency)}) ↗
                    </button>
                  </div>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {assignment.recipient_wishlist.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-cocoa/10 bg-white/85 p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-display text-base font-bold text-cocoa">{item.item_name}</p>
                          {item.description && <p className="mt-0.5 text-sm text-cocoa/80">{item.description}</p>}
                          {item.product_url && (
                            <a
                              href={item.product_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-block text-xs font-bold text-xmasred hover:underline"
                            >
                              View Reference Link ↗
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWishlistItemForAmazon(item.item_name)
                            openAmazonGiftSearch(item.item_name, assignment.budget, assignment.currency)
                          }}
                          className="shrink-0 rounded-full border-2 border-xmasred bg-cream px-4 py-1.5 font-display text-xs font-bold text-xmasred transition-colors hover:bg-xmasred hover:text-cream"
                        >
                          Find something on Amazon ↗
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
                  </section>
                )}

                {/* Tab: SantaSync Memories (after exchange is completed) */}
                {activeTab === 'memories' && event.status === 'completed' && (
                  <SantaSyncMemoriesSection
                    event={event}
                    onMemoryGenerated={() => void loadAll()}
                  />
                )}

                {/* Tab: My Private Wishlist */}
                {activeTab === 'wishlist' && canEditWishlistOrRestrictions && (
                  <section
                    className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
                    style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
                  >
              <h2 className="font-display text-xl font-bold text-cocoa">My Private Wishlist</h2>
              <p className="mt-1 text-sm text-cocoa/75">
                Only visible to you and the person assigned to gift you.
              </p>

              {!canEditWishlistOrRestrictions && (
                <div className="mt-4 rounded-2xl border border-gold bg-gold/15 px-4 py-3 text-xs font-bold text-cocoa">
                  Wishlists are locked because the Secret Santa draw has already started.
                </div>
              )}

              {wishlist.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-parchment/60 p-4 text-sm text-cocoa/75">
                  No wishlist items yet. Add a few gift ideas below!
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {wishlist.map((item) => (
                    <li key={item.id} className="rounded-2xl border border-cocoa/10 bg-white/80 p-4">
                      {editingItemId === item.id ? (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-1.5 text-sm text-cocoa"
                            placeholder="Item name"
                          />
                          <input
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-1.5 text-sm text-cocoa"
                            placeholder="Description (optional)"
                          />
                          <input
                            type="url"
                            value={editUrl}
                            onChange={(e) => setEditUrl(e.target.value)}
                            className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-1.5 text-sm text-cocoa"
                            placeholder="Product URL (optional)"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={savingWishlist}
                              onClick={() => handleSaveEditItem(item.id)}
                              className="rounded-full bg-xmasred px-3.5 py-1 font-display text-xs font-bold text-cream"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="rounded-full border border-cocoa/20 px-3.5 py-1 font-display text-xs font-bold text-cocoa"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-display text-base font-bold text-cocoa">{item.item_name}</p>
                            {item.description && <p className="mt-0.5 text-sm text-cocoa/80">{item.description}</p>}
                            {item.product_url && (
                              <a
                                href={item.product_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-block text-xs font-bold text-xmasred hover:underline"
                              >
                                Product Link ↗
                              </a>
                            )}
                          </div>
                          {canEditWishlistOrRestrictions && (
                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                onClick={() => startEditingItem(item)}
                                className="rounded-full border border-cocoa/20 px-3 py-1 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWishlistItem(item.id)}
                                className="rounded-full border border-xmasred/30 px-3 py-1 font-display text-xs font-bold text-xmasdeep hover:bg-xmasred hover:text-cream"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {canEditWishlistOrRestrictions && (
                <form onSubmit={handleAddWishlistItem} className="mt-5 space-y-3 border-t border-cocoa/10 pt-4">
                  <p className="font-display text-sm font-bold text-cocoa">Add Wishlist Item</p>
                  <input
                    type="text"
                    required
                    maxLength={255}
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Item name (e.g. Wireless headphones)"
                    className="w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={1000}
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                    placeholder="Notes / color / size (optional)"
                    className="w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                  />
                  <input
                    type="url"
                    maxLength={1000}
                    value={itemUrl}
                    onChange={(e) => setItemUrl(e.target.value)}
                    placeholder="Product URL https://... (optional)"
                    className="w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                  />
                  <button type="submit" disabled={savingWishlist} className="pill-btn text-sm disabled:opacity-60">
                    {savingWishlist ? 'Saving...' : 'Add to Wishlist'}
                  </button>
                </form>
              )}
                  </section>
                )}

                {/* Tab: Pairing Restrictions */}
                {activeTab === 'restrictions' && canEditWishlistOrRestrictions && (
                  <section
                    className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
                    style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
                  >
                <h2 className="font-display text-xl font-bold text-cocoa">Pairing Restrictions</h2>
                <p className="mt-1 text-sm text-cocoa/75">
                  Select anyone you must NOT be assigned to (e.g. partner or family member).
                </p>

                {!canEditWishlistOrRestrictions && (
                  <div className="mt-4 rounded-2xl border border-gold bg-gold/15 px-4 py-3 text-xs font-bold text-cocoa">
                    Restrictions are locked because the draw has already started.
                  </div>
                )}

                {restrictions.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-parchment/60 p-4 text-sm text-cocoa/75">
                    No pairing restrictions set.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {restrictions.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between rounded-2xl border border-cocoa/10 bg-white/80 px-4 py-2.5"
                      >
                        <span className="font-display text-sm font-bold text-cocoa">
                          Exclude: {r.restricted_user_name}
                        </span>
                        {canEditWishlistOrRestrictions && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRestriction(r.id)}
                            className="rounded-full border border-xmasred/30 px-3 py-1 font-display text-xs font-bold text-xmasdeep hover:bg-xmasred hover:text-cream"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {canEditWishlistOrRestrictions && (
                  <form onSubmit={handleAddRestriction} className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <select
                      value={selectedRestrictedUserId}
                      onChange={(e) => setSelectedRestrictedUserId(e.target.value)}
                      className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                    >
                      <option value="">Select participant to exclude...</option>
                      {availableForRestriction.map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!selectedRestrictedUserId || savingRestriction}
                      className="shrink-0 rounded-full bg-xmasred px-4 py-2 font-display text-xs font-bold text-cream disabled:opacity-50"
                    >
                      Add Restriction
                    </button>
                  </form>
                )}
                  </section>
                )}

                {/* Tab: Participant List */}
                {activeTab === 'participants' && (
                  <section
                    className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
                    style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
                  >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-cocoa">Participants</h2>
                  <span className="rounded-full bg-gold/25 px-3 py-0.5 font-display text-xs font-bold text-cocoa">
                    {participants.length} Joined
                  </span>
                </div>

                {event.is_host && isDrawn && (
                  <p className="mt-3 rounded-2xl border border-gold bg-gold/15 px-3.5 py-2.5 text-xs font-bold text-cocoa">
                    Withdrawing a participant after the draw runs a minimum-change rematch while preserving unaffected matches.
                  </p>
                )}

                {confirmRemoveTarget && (
                  <div className="mt-4 rounded-2xl border-2 border-xmasred bg-white p-4">
                    <h3 className="font-display text-base font-bold text-xmasred">
                      {isDrawn ? `Withdraw ${confirmRemoveTarget.name} & Rematch?` : `Remove ${confirmRemoveTarget.name}?`}
                    </h3>
                    <p className="mt-1 text-xs text-cocoa/85">
                      {confirmRemoveTarget.name} will no longer be part of this event, will lose access to
                      private event details, and {isDrawn ? 'affected assignments will be rematched minimally.' : 'will be excluded from the Secret Santa draw.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={removingParticipant}
                        onClick={handleConfirmRemoveParticipant}
                        className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream disabled:opacity-60"
                      >
                        {removingParticipant ? 'Processing...' : isDrawn ? 'Confirm Withdraw & Rematch' : 'Confirm Remove'}
                      </button>
                      <button
                        type="button"
                        disabled={removingParticipant}
                        onClick={() => setConfirmRemoveTarget(null)}
                        className="rounded-full border border-cocoa/20 px-4 py-1.5 font-display text-xs font-bold text-cocoa"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <ul className="mt-4 divide-y divide-cocoa/10">
                  {participants.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-cocoa">
                          {p.name}
                          {p.user_id === user?.id && (
                            <span className="ml-1.5 text-xs font-normal text-cocoa/70">(You)</span>
                          )}
                        </span>
                        {p.is_host && (
                          <span className="rounded-full bg-xmasred/15 px-2.5 py-0.5 font-display text-xs font-bold text-xmasred">
                            Host
                          </span>
                        )}
                        {p.status === 'pending_rematch' && (
                          <span className="rounded-full bg-gold/40 px-2.5 py-0.5 font-display text-xs font-bold text-cocoa">
                            Pending Rematch
                          </span>
                        )}
                        {p.joined_late && p.status !== 'pending_rematch' && (
                          <span className="rounded-full bg-gold/30 px-2.5 py-0.5 font-display text-xs font-bold text-cocoa">
                            Late Arrival
                          </span>
                        )}
                        {p.city && (
                          <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs font-medium text-cocoa/80">
                            {p.city}
                          </span>
                        )}
                      </div>
                      {event.is_host && (isOpen || isDrawn) && !p.is_host && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveTarget(p)}
                          className="rounded-full border border-xmasred/30 bg-white px-3 py-1 font-display text-xs font-bold text-xmasdeep transition-colors hover:bg-xmasred hover:text-cream"
                        >
                          {isDrawn ? 'Withdraw & Rematch' : 'Remove'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                  </section>
                )}
              </div>
            )
          })()}
        </div>
      )}
    </DashboardLayout>
  )
}
