import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import DeliveryAddressForm, { EMPTY_DELIVERY_ADDRESS } from '../components/ui/DeliveryAddressForm'
import { useAuth } from '../context/AuthContext'
import {
  API_BASE_URL,
  api,
  ApiError,
  type DeliveryAddressInput,
  type PublicWish,
  type SecretSantaEvent,
  type UserClaimedWish,
} from '../lib/api'
import { img } from '../lib/assets'
import { formatCurrency, formatDate, openAmazonGiftSearch } from '../lib/format'
import { formatLocationSummary } from '../lib/location'

const WISHES_PAGE_SIZE = 6

type UserTab = 'fulfil' | 'fulfilled' | 'address' | 'apply'

const PRIMARY_OPTIONS = [
  {
    id: 'host',
    title: 'Create Event',
    description: 'Create a festive gift exchange group and invite your friends or team.',
    image: img('gifts'),
    imageAlt: 'Wrapped Christmas gifts',
  },
  {
    id: 'join',
    title: 'Join Event',
    description: 'Enter an invite code to join a Secret Santa group and draw your match.',
    image: img('friends'),
    imageAlt: 'Friends in Christmas sweaters',
  },
  {
    id: 'fulfil',
    title: 'Fulfil a Wish',
    description: 'Browse verified organization wishlists and become someone’s Secret Santa.',
    image: img('teddy'),
    imageAlt: 'Teddy bear with a gift',
  },
] as const

export default function UserDashboardPage() {
  const { user, application, refreshMe } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab = (() => {
    const t = searchParams.get('tab')
    if (t === 'fulfil' || t === 'fulfilled' || t === 'address' || t === 'apply') return t
    return 'fulfil'
  })()
  const [activeTab, setActiveTab] = useState<UserTab>(initialTab)

  const [events, setEvents] = useState<SecretSantaEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventGateMsg, setEventGateMsg] = useState<string | null>(null)

  // Fulfil a Wish state (paginated)
  const [availableWishes, setAvailableWishes] = useState<PublicWish[]>([])
  const [wishesPage, setWishesPage] = useState(1)
  const [wishesTotalPages, setWishesTotalPages] = useState(1)
  const [wishesTotal, setWishesTotal] = useState(0)
  const [myClaimedWishes, setMyClaimedWishes] = useState<UserClaimedWish[]>([])
  const [wishesLoading, setWishesLoading] = useState(true)
  const [wishesError, setWishesError] = useState<string | null>(null)
  const [wishSuccessMsg, setWishSuccessMsg] = useState<string | null>(null)
  const [claimingWish, setClaimingWish] = useState<PublicWish | null>(null)
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [claimSubmitting, setClaimSubmitting] = useState(false)

  // Apply as Organization state
  const [orgName, setOrgName] = useState('')
  const [orgDescription, setOrgDescription] = useState('')
  const [orgDeliveryAddress, setOrgDeliveryAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Saved personal delivery address state
  const [myDeliveryAddress, setMyDeliveryAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [hasSavedDeliveryAddress, setHasSavedDeliveryAddress] = useState(false)
  const [addressLoaded, setAddressLoaded] = useState(false)
  const [savingAddress, setSavingAddress] = useState(false)
  const [addressMsg, setAddressMsg] = useState<string | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)

  useEffect(() => {
    if (user?.role === 'organization' || application?.status === 'approved') {
      navigate('/organization/dashboard', { replace: true })
    }
  }, [user, application, navigate])

  const switchTab = (tab: UserTab) => {
    setActiveTab(tab)
    if (searchParams.get('tab')) {
      setSearchParams({}, { replace: true })
    }
  }

  const loadWishes = useCallback(
    async (targetPage: number = wishesPage) => {
      setWishesLoading(true)
      setWishesError(null)
      try {
        const [availPage, claims] = await Promise.all([
          api.getAvailableWishesPaginated({ page: targetPage, pageSize: WISHES_PAGE_SIZE }),
          api.getMyClaimedWishes(),
        ])
        setAvailableWishes(availPage.items)
        setWishesPage(availPage.page)
        setWishesTotalPages(availPage.total_pages)
        setWishesTotal(availPage.total)
        setMyClaimedWishes(claims)
      } catch (err) {
        setWishesError(err instanceof ApiError ? err.message : 'Unable to load wishes.')
      } finally {
        setWishesLoading(false)
      }
    },
    [wishesPage],
  )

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
    void loadWishes(1)
    void (async () => {
      try {
        const addr = await api.getMyDeliveryAddress()
        if (active && addr) {
          setMyDeliveryAddress({
            recipient_name: addr.recipient_name,
            address_line1: addr.address_line1,
            phone: addr.phone,
          })
          setHasSavedDeliveryAddress(true)
        }
      } catch {
        // Keep empty form if address cannot be loaded
      } finally {
        if (active) setAddressLoaded(true)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const guardEventNavigation = (targetPath: string) => {
    if (addressLoaded && !hasSavedDeliveryAddress) {
      setEventGateMsg(
        'Please save your address in the "My Address" tab first. A saved address is required before creating or joining a Secret Santa event.',
      )
      setActiveTab('address')
      document.getElementById('dashboard-tabs-section')?.scrollIntoView({ behavior: 'smooth' })
      return
    }
    setEventGateMsg(null)
    navigate(targetPath)
  }

  const handleOptionClick = (id: 'host' | 'join' | 'fulfil') => {
    if (id === 'host') {
      guardEventNavigation('/events/new')
      return
    }
    if (id === 'join') {
      guardEventNavigation('/events/join')
      return
    }
    setActiveTab('fulfil')
    document.getElementById('dashboard-tabs-section')?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleOpenClaimForm = (wish: PublicWish) => {
    setClaimingWish(wish)
    setDeliveryDate('')
    setDeliveryTime('')
    setWishesError(null)
    setWishSuccessMsg(null)
  }

  const handleConfirmClaim = async (e: FormEvent) => {
    e.preventDefault()
    if (!claimingWish) return
    setClaimSubmitting(true)
    setWishesError(null)
    setWishSuccessMsg(null)
    try {
      await api.claimWish(claimingWish.id, {
        expected_delivery_date: deliveryDate,
        expected_delivery_time: deliveryTime.trim(),
      })
      setWishSuccessMsg(
        `Thank you! You have committed to fulfilling "${claimingWish.title}" for ${claimingWish.organization_name}.`,
      )
      setClaimingWish(null)
      await loadWishes(wishesPage)
    } catch (err) {
      setWishesError(err instanceof ApiError ? err.message : 'Unable to claim this wish.')
      setClaimingWish(null)
      await loadWishes(wishesPage)
    } finally {
      setClaimSubmitting(false)
    }
  }

  const validateAddressFields = (addr: DeliveryAddressInput): string | null => {
    if (addr.address_line1.trim().length < 3) {
      return 'Detailed Address must be at least 3 characters.'
    }
    const digits = addr.phone.replace(/\D/g, '')
    if (digits.length < 6) {
      return 'Phone Number must contain at least 6 digits.'
    }
    if (addr.recipient_name.trim().length < 2) {
      return 'Full Name must be at least 2 characters.'
    }
    return null
  }

  const handleSaveMyDeliveryAddress = async (e: FormEvent) => {
    e.preventDefault()
    setAddressMsg(null)
    setAddressError(null)

    const validationError = validateAddressFields(myDeliveryAddress)
    if (validationError) {
      setAddressError(validationError)
      return
    }

    setSavingAddress(true)
    try {
      const saved = await api.saveMyDeliveryAddress({
        recipient_name: myDeliveryAddress.recipient_name.trim(),
        address_line1: myDeliveryAddress.address_line1.trim(),
        phone: myDeliveryAddress.phone.trim(),
      })
      setMyDeliveryAddress({
        recipient_name: saved.recipient_name,
        address_line1: saved.address_line1,
        phone: saved.phone,
      })
      setHasSavedDeliveryAddress(true)
      setEventGateMsg(null)
      setAddressMsg('Your address has been saved! You can now create or join Secret Santa events.')
    } catch (err) {
      setAddressError(err instanceof ApiError ? err.message : 'Failed to save address.')
    } finally {
      setSavingAddress(false)
    }
  }

  const handleApply = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    const addrError = validateAddressFields(orgDeliveryAddress)
    if (addrError) {
      setErrorMsg(addrError)
      return
    }

    setSubmitting(true)
    try {
      await api.applyAsOrganization({
        organization_name: orgName.trim(),
        description: orgDescription.trim() || undefined,
        delivery_address: {
          recipient_name: orgDeliveryAddress.recipient_name.trim(),
          address_line1: orgDeliveryAddress.address_line1.trim(),
          phone: orgDeliveryAddress.phone.trim(),
        },
      })
      await refreshMe()
      setSuccessMsg('Your organization application has been submitted and is pending admin review.')
      setOrgName('')
      setOrgDescription('')
      setOrgDeliveryAddress({ ...EMPTY_DELIVERY_ADDRESS })
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to submit application.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleWishesPageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > wishesTotalPages) return
    setWishesPage(nextPage)
    void loadWishes(nextPage)
  }

  const tabs: { id: UserTab; label: string }[] = [
    { id: 'fulfil', label: `Fulfil a Wish (${wishesTotal})` },
    { id: 'fulfilled', label: `All Those I Fulfilled (${myClaimedWishes.length})` },
    { id: 'address', label: 'My Address' },
    { id: 'apply', label: 'Apply as Organization' },
  ]

  return (
    <DashboardLayout
      title={`Hello, ${user?.name ?? 'Friend'}!`}
      subtitle="Choose how you’d like to spread cheer today."
    >
      {/* Three Summary Cards */}
      <section aria-label="Primary actions">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PRIMARY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => handleOptionClick(option.id)}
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
      </section>

      {/* Address Requirement Banner */}
      {eventGateMsg && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border-2 border-xmasred/50 bg-xmasred/10 px-5 py-4 text-sm font-bold text-xmasdeep"
        >
          {eventGateMsg}
        </div>
      )}

      {/* My Secret Santa Events */}
      <section
        aria-labelledby="my-events-heading"
        className="mt-8 rounded-3xl bg-cream p-6 shadow-md md:p-8"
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
            <button
              type="button"
              onClick={() => guardEventNavigation('/events/new')}
              className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
            >
              + Host Event
            </button>
            <button
              type="button"
              onClick={() => guardEventNavigation('/events/join')}
              className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
            >
              Join with Code
            </button>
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
                  {formatLocationSummary(ev.location) && (
                    <p className="mt-1 text-xs text-cocoa/75">
                      Location: <strong>{formatLocationSummary(ev.location)}</strong>
                    </p>
                  )}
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

      {/* Four-Tab Dashboard Content */}
      <div id="dashboard-tabs-section" className="mt-10">
        <div
          role="tablist"
          aria-label="User dashboard sections"
          className="mb-6 flex flex-wrap gap-2 rounded-2xl bg-cream/80 p-2 shadow-sm"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchTab(tab.id)}
                className={`rounded-xl px-4 py-2.5 font-display text-sm font-bold transition-colors ${
                  isActive
                    ? 'bg-xmasred text-cream shadow-sm'
                    : 'text-cocoa hover:bg-parchment/80 hover:text-xmasred'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Tab 1: Fulfil a Wish */}
        {activeTab === 'fulfil' && (
          <section
            id="fulfil-wish-section"
            aria-labelledby="fulfil-wish-heading"
            className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="fulfil-wish-heading" className="font-display text-2xl font-bold text-cocoa">
                  Fulfil a Wish
                </h2>
                <p className="mt-1 text-base text-cocoa/80">
                  Browse available wishes from approved organizations and arrange delivery directly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadWishes(wishesPage)}
                className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
              >
                Refresh Wishes
              </button>
            </div>

            {wishSuccessMsg && (
              <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
                {wishSuccessMsg}
              </div>
            )}

            {wishesError && (
              <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
                {wishesError}
              </div>
            )}

            {/* Claim Confirmation & Delivery Details Form */}
            {claimingWish && (
              <form
                onSubmit={handleConfirmClaim}
                className="mt-5 rounded-2xl border-2 border-xmasred bg-white p-5 shadow-sm"
              >
                <h3 className="font-display text-lg font-bold text-xmasred">
                  Confirm Wish Fulfilment: {claimingWish.title}
                </h3>
                <p className="mt-1 text-sm text-cocoa/85">
                  Organization: <strong>{claimingWish.organization_name}</strong> · Approximate Price:{' '}
                  <strong>{formatCurrency(claimingWish.approximate_price, 'INR')}</strong>
                </p>
                <p className="mt-2 rounded-xl bg-parchment/60 p-3 text-xs text-cocoa">
                  <strong>Organization Location:</strong>{' '}
                  {claimingWish.location_display || 'Full delivery address will be revealed right after you confirm.'}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="claim-date" className="block font-display text-xs font-bold text-cocoa">
                      Expected Delivery Date <span className="text-xmasred">*</span>
                    </label>
                    <input
                      id="claim-date"
                      type="date"
                      required
                      value={deliveryDate}
                      onChange={(e) => setDeliveryDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-time" className="block font-display text-xs font-bold text-cocoa">
                      Expected Delivery Time / Window <span className="text-xmasred">*</span>
                    </label>
                    <input
                      id="claim-time"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={deliveryTime}
                      onChange={(e) => setDeliveryTime(e.target.value)}
                      placeholder="e.g. 2:00 PM - 5:00 PM"
                      className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa focus:border-xmasred focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="submit" disabled={claimSubmitting} className="pill-btn text-sm disabled:opacity-60">
                    {claimSubmitting ? 'Confirming...' : 'Confirm Commitment'}
                  </button>
                  <button
                    type="button"
                    disabled={claimSubmitting}
                    onClick={() => setClaimingWish(null)}
                    className="rounded-full border border-cocoa/20 px-4 py-2 font-display text-xs font-bold text-cocoa hover:border-xmasred"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Available Wishes Grid */}
            {wishesLoading ? (
              <p className="mt-5 text-sm text-cocoa/75">Loading available wishes...</p>
            ) : availableWishes.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-cocoa/10 bg-parchment/60 p-5 text-center">
                <p className="text-base text-cocoa/80">
                  No available wishes at the moment. Check back soon!
                </p>
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {availableWishes.map((wish) => (
                    <article
                      key={wish.id}
                      className="flex flex-col justify-between rounded-2xl border border-cocoa/10 bg-white/85 p-5 shadow-sm"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row">
                        {wish.image_path && (
                          <img
                            src={`${API_BASE_URL}${wish.image_path}`}
                            alt={wish.title}
                            className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-xs font-bold uppercase tracking-wide text-xmasred">
                              {wish.organization_name}
                            </span>
                            <span className="rounded-full bg-gold/25 px-2.5 py-0.5 font-display text-xs font-bold text-cocoa">
                              {formatCurrency(wish.approximate_price, 'INR')}
                            </span>
                          </div>
                          <h3 className="mt-1 font-display text-lg font-bold text-cocoa">{wish.title}</h3>
                          {wish.description && <p className="mt-1 text-sm text-cocoa/80">{wish.description}</p>}
                          <p className="mt-2 text-xs text-cocoa/75">
                            <strong>Location:</strong>{' '}
                            {wish.location_display || 'Delivery details shared upon claiming'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-cocoa/10 pt-3">
                        <button
                          type="button"
                          onClick={() => handleOpenClaimForm(wish)}
                          className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
                        >
                          Fulfil This Wish
                        </button>
                        <button
                          type="button"
                          onClick={() => openAmazonGiftSearch(wish.title, wish.approximate_price, 'INR')}
                          className="rounded-full border border-cocoa/20 bg-cream px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
                        >
                          Find something on Amazon ↗
                        </button>
                      </div>
                    </article>
                  ))}
                </div>

                {wishesTotalPages > 1 && (
                  <nav
                    aria-label="Available wishes pagination"
                    className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cocoa/10 bg-parchment/60 px-5 py-3"
                  >
                    <p className="text-xs font-bold text-cocoa/75">
                      Page {wishesPage} of {wishesTotalPages} ({wishesTotal} available)
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={wishesPage <= 1}
                        onClick={() => handleWishesPageChange(wishesPage - 1)}
                        className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        disabled={wishesPage >= wishesTotalPages}
                        onClick={() => handleWishesPageChange(wishesPage + 1)}
                        className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Next →
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
        )}

        {/* Tab 2: All Those I Fulfilled */}
        {activeTab === 'fulfilled' && (
          <section
            aria-labelledby="my-fulfilled-heading"
            className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <h2 id="my-fulfilled-heading" className="font-display text-2xl font-bold text-cocoa">
              All Those I Fulfilled
            </h2>
            <p className="mt-1 text-base text-cocoa/80">
              Wishes you have claimed or fulfilled for approved organizations.
            </p>

            {wishesLoading ? (
              <p className="mt-5 text-sm text-cocoa/75">Loading your fulfilled wishes...</p>
            ) : myClaimedWishes.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-cocoa/10 bg-parchment/60 p-6 text-center">
                <p className="text-base text-cocoa/80">
                  You haven’t claimed any organization wishes yet.
                </p>
                <button
                  type="button"
                  onClick={() => switchTab('fulfil')}
                  className="pill-btn mt-4 text-sm"
                >
                  Browse Available Wishes
                </button>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {myClaimedWishes.map((claim) => (
                  <article
                    key={claim.id}
                    className="rounded-2xl border border-cocoa/15 bg-parchment/60 p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold uppercase text-xmasred">
                        {claim.organization_name}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-display text-xs font-bold uppercase ${
                          claim.status === 'fulfilled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gold/30 text-cocoa'
                        }`}
                      >
                        {claim.status}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-cocoa">{claim.title}</h3>
                    {claim.description && (
                      <p className="mt-1 text-sm text-cocoa/80">{claim.description}</p>
                    )}
                    <p className="mt-1 font-display text-xs font-bold text-xmasred">
                      Approximate Price: {formatCurrency(claim.approximate_price, 'INR')}
                    </p>

                    <div className="mt-3 rounded-xl bg-white/85 p-3 text-xs text-cocoa">
                      <p className="font-display font-bold text-cocoa">Delivery Address</p>
                      {claim.address_line1 ? (
                        <div className="mt-1 space-y-0.5 text-cocoa/85">
                          {claim.recipient_name && (
                            <p>
                              <strong>Contact:</strong> {claim.recipient_name}
                            </p>
                          )}
                          <p>{claim.address_line1}</p>
                          {claim.contact_phone && (
                            <p>
                              <strong>Phone:</strong> {claim.contact_phone}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-1 text-cocoa/85">{claim.address}</p>
                      )}
                      {claim.address_details && (
                        <p className="mt-1 text-cocoa/75">
                          <strong>Instructions:</strong> {claim.address_details}
                        </p>
                      )}
                    </div>

                    {claim.expected_delivery_date && (
                      <p className="mt-2 text-xs text-cocoa/80">
                        <strong>Expected Delivery:</strong> {formatDate(claim.expected_delivery_date)}
                        {claim.expected_delivery_time ? ` · ${claim.expected_delivery_time}` : ''}
                      </p>
                    )}
                    {claim.fulfilled_at && (
                      <p className="mt-1 text-xs font-bold text-emerald-800">
                        Confirmed received on {new Date(claim.fulfilled_at).toLocaleDateString()}.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: My Address */}
        {activeTab === 'address' && (
          <section
            aria-labelledby="my-delivery-address-heading"
            className="mx-auto max-w-2xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="my-delivery-address-heading" className="font-display text-2xl font-bold text-cocoa">
                  My Address
                </h2>
                <p className="mt-1 text-sm text-cocoa/80">
                  Save your address privately. You must save your address before creating or joining a
                  Secret Santa event. It is never shown to co-participants.
                </p>
              </div>
              {hasSavedDeliveryAddress && (
                <span className="rounded-full bg-emerald-100 px-3 py-1 font-display text-xs font-bold text-emerald-800">
                  Saved
                </span>
              )}
            </div>

            {addressMsg && (
              <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
                {addressMsg}
              </div>
            )}

            {addressError && (
              <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
                {addressError}
              </div>
            )}

            <div className="mt-5">
              <DeliveryAddressForm
                idPrefix="user-delivery"
                variant="user"
                value={myDeliveryAddress}
                onChange={setMyDeliveryAddress}
                onSubmit={handleSaveMyDeliveryAddress}
                submitting={savingAddress}
                submitLabel={hasSavedDeliveryAddress ? 'Update Address' : 'Save Address'}
              />
            </div>
          </section>
        )}

        {/* Tab 4: Apply as Organization */}
        {activeTab === 'apply' && (
          <section
            aria-labelledby="org-apply-heading"
            className="mx-auto max-w-2xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
            style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
          >
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 id="org-apply-heading" className="font-display text-2xl font-bold text-cocoa">
                  Apply as Organization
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
              <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
                {successMsg}
              </div>
            )}

            {errorMsg && (
              <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
                {errorMsg}
              </div>
            )}

            {application ? (
              <div className="mt-5 rounded-2xl border border-cocoa/10 bg-parchment/70 p-5">
                <p className="font-display text-lg font-bold text-cocoa">{application.organization_name}</p>
                {(application.address_line1 || application.location_formatted || application.city) && (
                  <p className="mt-1 text-sm text-cocoa/80">
                    Address:{' '}
                    <strong>
                      {application.address_line1
                        ? [
                            application.recipient_name,
                            application.address_line1,
                            application.contact_phone,
                          ]
                            .filter(Boolean)
                            .join(', ')
                        : application.location_formatted ||
                          [application.city, application.state, application.country].filter(Boolean).join(', ')}
                    </strong>
                  </p>
                )}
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
              <form onSubmit={handleApply} className="mt-5 space-y-4">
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

                <DeliveryAddressForm
                  idPrefix="org-apply-addr"
                  variant="organization"
                  value={orgDeliveryAddress}
                  onChange={setOrgDeliveryAddress}
                />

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
        )}
      </div>
    </DashboardLayout>
  )
}
