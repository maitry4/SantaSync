import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import DeliveryAddressForm, { EMPTY_DELIVERY_ADDRESS } from '../components/ui/DeliveryAddressForm'
import LocationSelector from '../components/ui/LocationSelector'
import { useAuth } from '../context/AuthContext'
import {
  API_BASE_URL,
  api,
  ApiError,
  type DeliveryAddressInput,
  type LocationData,
  type PublicWish,
  type SecretSantaEvent,
  type UserClaimedWish,
} from '../lib/api'
import { img } from '../lib/assets'
import { formatCurrency, formatDate, openAmazonGiftSearch } from '../lib/format'
import { formatLocationSummary } from '../lib/location'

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

  const [events, setEvents] = useState<SecretSantaEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)

  // Fulfil a Wish state
  const [availableWishes, setAvailableWishes] = useState<PublicWish[]>([])
  const [myClaimedWishes, setMyClaimedWishes] = useState<UserClaimedWish[]>([])
  const [wishesLoading, setWishesLoading] = useState(true)
  const [wishesError, setWishesError] = useState<string | null>(null)
  const [wishSuccessMsg, setWishSuccessMsg] = useState<string | null>(null)
  const [claimingWish, setClaimingWish] = useState<PublicWish | null>(null)
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [claimSubmitting, setClaimSubmitting] = useState(false)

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
  const [savingAddress, setSavingAddress] = useState(false)
  const [addressMsg, setAddressMsg] = useState<string | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)

  // Participant city profile state
  const [profileLocation, setProfileLocation] = useState<LocationData | null>(null)
  const [showCityToParticipants, setShowCityToParticipants] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileMsg, setProfileMsg] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  useEffect(() => {
    if (user?.role === 'organization' || application?.status === 'approved') {
      navigate('/organization/dashboard', { replace: true })
    }
  }, [user, application, navigate])

  useEffect(() => {
    if (!user) return
    if (user.city || user.location_formatted || user.location_place_id) {
      setProfileLocation({
        place_id: user.location_place_id ?? null,
        formatted_address: user.location_formatted ?? null,
        city: user.city ?? null,
        state: user.state ?? null,
        country: user.country ?? null,
      })
    } else {
      setProfileLocation(null)
    }
    setShowCityToParticipants(Boolean(user.show_city_to_participants))
  }, [user])

  const loadWishes = useCallback(async () => {
    setWishesLoading(true)
    setWishesError(null)
    try {
      const [avail, claims] = await Promise.all([
        api.getAvailableWishes(),
        api.getMyClaimedWishes(),
      ])
      setAvailableWishes(avail)
      setMyClaimedWishes(claims)
    } catch (err) {
      setWishesError(err instanceof ApiError ? err.message : 'Unable to load available wishes.')
    } finally {
      setWishesLoading(false)
    }
  }, [])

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
    void loadWishes()
    void (async () => {
      try {
        const addr = await api.getMyDeliveryAddress()
        if (active && addr) {
          setMyDeliveryAddress({
            recipient_name: addr.recipient_name,
            address_line1: addr.address_line1,
            area_locality: addr.area_locality,
            city: addr.city,
            state: addr.state,
            postal_code: addr.postal_code,
            country: addr.country,
            landmark: addr.landmark ?? '',
            phone: addr.phone,
            place_id: addr.place_id ?? null,
            formatted_address: addr.formatted_address ?? null,
            latitude: addr.latitude ?? null,
            longitude: addr.longitude ?? null,
          })
          setHasSavedDeliveryAddress(true)
        }
      } catch {
        // Keep empty form if address cannot be loaded
      }
    })()
    return () => {
      active = false
    }
  }, [loadWishes])

  const handleOptionClick = (id: 'host' | 'join' | 'fulfil') => {
    if (id === 'host') {
      navigate('/events/new')
      return
    }
    if (id === 'join') {
      navigate('/events/join')
      return
    }
    document.getElementById('fulfil-wish-section')?.scrollIntoView({ behavior: 'smooth' })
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
      await loadWishes()
    } catch (err) {
      setWishesError(err instanceof ApiError ? err.message : 'Unable to claim this wish.')
      setClaimingWish(null)
      await loadWishes()
    } finally {
      setClaimSubmitting(false)
    }
  }

  const handleSaveProfileLocation = async (e: FormEvent) => {
    e.preventDefault()
    setProfileMsg(null)
    setProfileError(null)
    setSavingProfile(true)
    try {
      await api.updateProfileLocation({
        location: profileLocation,
        show_city_to_participants: profileLocation ? showCityToParticipants : false,
      })
      await refreshMe()
      setProfileMsg(
        profileLocation
          ? 'Your city preferences have been saved.'
          : 'Your city has been cleared from your profile.',
      )
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Failed to update city preferences.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSaveMyDeliveryAddress = async (e: FormEvent) => {
    e.preventDefault()
    setAddressMsg(null)
    setAddressError(null)
    setSavingAddress(true)
    try {
      const saved = await api.saveMyDeliveryAddress(myDeliveryAddress)
      setMyDeliveryAddress({
        recipient_name: saved.recipient_name,
        address_line1: saved.address_line1,
        area_locality: saved.area_locality,
        city: saved.city,
        state: saved.state,
        postal_code: saved.postal_code,
        country: saved.country,
        landmark: saved.landmark ?? '',
        phone: saved.phone,
        place_id: saved.place_id ?? null,
        formatted_address: saved.formatted_address ?? null,
        latitude: saved.latitude ?? null,
        longitude: saved.longitude ?? null,
      })
      setHasSavedDeliveryAddress(true)
      setAddressMsg('Your complete delivery address has been saved.')
    } catch (err) {
      setAddressError(err instanceof ApiError ? err.message : 'Failed to save delivery address.')
    } finally {
      setSavingAddress(false)
    }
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
        delivery_address: orgDeliveryAddress,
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

      {/* Fulfil a Wish Section */}
      <section
        id="fulfil-wish-section"
        aria-labelledby="fulfil-wish-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="fulfil-wish-heading" className="font-display text-2xl font-bold text-cocoa">
              Fulfil a Wish
            </h2>
            <p className="mt-1 text-base text-cocoa/80">
              Browse wishes from approved organizations, find gifts within budget, and arrange delivery directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadWishes()}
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
                      {wish.location_display || 'City / delivery details shared upon claiming'}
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
        )}

        {/* My Claimed Wishes */}
        {myClaimedWishes.length > 0 && (
          <div className="mt-8 border-t border-cocoa/10 pt-6">
            <h3 className="font-display text-xl font-bold text-cocoa">My Claimed Wishes</h3>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {myClaimedWishes.map((claim) => (
                <div
                  key={claim.id}
                  className="rounded-2xl border border-cocoa/15 bg-parchment/60 p-4"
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
                  <p className="mt-1 font-display text-base font-bold text-cocoa">{claim.title}</p>
                  <div className="mt-2 rounded-xl bg-white/80 p-3 text-xs text-cocoa">
                    <p className="font-display font-bold text-cocoa">Complete Delivery Address</p>
                    {claim.address_line1 ? (
                      <div className="mt-1 space-y-0.5 text-cocoa/85">
                        {claim.recipient_name && (
                          <p>
                            <strong>Recipient:</strong> {claim.recipient_name}
                          </p>
                        )}
                        <p>{claim.address_line1}</p>
                        <p>
                          {[claim.area_locality, claim.city, claim.state, claim.postal_code]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                        {claim.country && <p>{claim.country}</p>}
                        {claim.landmark && (
                          <p>
                            <strong>Landmark:</strong> {claim.landmark}
                          </p>
                        )}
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
                    <p className="mt-1 text-xs text-cocoa/80">
                      <strong>Expected Delivery:</strong> {formatDate(claim.expected_delivery_date)}
                      {claim.expected_delivery_time ? ` · ${claim.expected_delivery_time}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* My Private Delivery Address Section */}
      <section
        aria-labelledby="my-delivery-address-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="my-delivery-address-heading" className="font-display text-2xl font-bold text-cocoa">
              My Delivery Address
            </h2>
            <p className="mt-1 text-base text-cocoa/80">
              Save your complete delivery address privately. It is never shown to Secret Santa co-participants.
            </p>
          </div>
          {hasSavedDeliveryAddress && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-display text-xs font-bold text-emerald-800">
              Saved
            </span>
          )}
        </div>

        {addressMsg && (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {addressMsg}
          </div>
        )}

        {addressError && (
          <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            {addressError}
          </div>
        )}

        <div className="mt-5">
          <DeliveryAddressForm
            idPrefix="user-delivery"
            value={myDeliveryAddress}
            onChange={setMyDeliveryAddress}
            onSubmit={handleSaveMyDeliveryAddress}
            submitting={savingAddress}
            submitLabel={hasSavedDeliveryAddress ? 'Update Delivery Address' : 'Save Delivery Address'}
          />
        </div>
      </section>

      {/* Participant City & Privacy Preferences */}
      <section
        aria-labelledby="profile-location-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <h2 id="profile-location-heading" className="font-display text-2xl font-bold text-cocoa">
          My City & Privacy
        </h2>
        <p className="mt-1 text-base text-cocoa/80">
          Optionally share your city for Secret Santa exchanges. Your exact address and coordinates are never stored or shown.
        </p>

        {profileMsg && (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {profileMsg}
          </div>
        )}

        {profileError && (
          <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            {profileError}
          </div>
        )}

        <form onSubmit={handleSaveProfileLocation} className="mt-5 space-y-4 md:max-w-xl">
          <LocationSelector
            id="profile-city"
            label="My City"
            mode="city"
            value={profileLocation}
            onChange={(loc) => {
              setProfileLocation(loc)
              if (!loc) setShowCityToParticipants(false)
            }}
            placeholder="Search for your city..."
            helperText="Only your city name is stored — never your street address or coordinates."
          />

          <label className="flex items-start gap-2.5 text-sm text-cocoa">
            <input
              type="checkbox"
              checked={showCityToParticipants}
              disabled={!profileLocation}
              onChange={(e) => setShowCityToParticipants(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-cocoa/30 text-xmasred focus:ring-xmasred disabled:opacity-50"
            />
            <span>Show my city to other participants in my Secret Santa events</span>
          </label>

          <div>
            <button type="submit" disabled={savingProfile} className="pill-btn text-sm disabled:opacity-60">
              {savingProfile ? 'Saving...' : 'Save City Preferences'}
            </button>
          </div>
        </form>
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
            {(application.address_line1 || application.location_formatted || application.city) && (
              <p className="mt-1 text-sm text-cocoa/80">
                Address:{' '}
                <strong>
                  {application.address_line1
                    ? [
                        application.recipient_name,
                        application.address_line1,
                        application.area_locality,
                        application.city,
                        application.state,
                        application.postal_code,
                        application.country,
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

            <div className="md:col-span-2">
              <DeliveryAddressForm
                idPrefix="org-apply-addr"
                value={orgDeliveryAddress}
                onChange={setOrgDeliveryAddress}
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
