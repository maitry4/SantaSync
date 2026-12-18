import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import DashboardLayout from '../components/layout/DashboardLayout'
import DeliveryAddressForm, { EMPTY_DELIVERY_ADDRESS } from '../components/ui/DeliveryAddressForm'
import {
  API_BASE_URL,
  api,
  ApiError,
  type DeliveryAddressInput,
  type WishStatus,
  type Wishlist,
} from '../lib/api'
import { formatCurrency, formatDate } from '../lib/format'

const MAX_WISHES = 100

const STATUS_BADGE: Record<WishStatus, string> = {
  available: 'bg-emerald-100 text-emerald-800',
  claimed: 'bg-gold/30 text-cocoa',
  fulfilled: 'bg-cocoa/15 text-cocoa',
}

export default function OrganizationDashboardPage() {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [approximatePrice, setApproximatePrice] = useState('1000')
  const [wishAddress, setWishAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [addressDetails, setAddressDetails] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)

  // Saved organization delivery address
  const [orgSavedAddress, setOrgSavedAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [hasOrgSavedAddress, setHasOrgSavedAddress] = useState(false)
  const [savingOrgAddr, setSavingOrgAddr] = useState(false)
  const [orgAddrMsg, setOrgAddrMsg] = useState<string | null>(null)
  const [orgAddrErr, setOrgAddrErr] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [wishlists, setWishlists] = useState<Wishlist[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | WishStatus>('all')

  // Inline edit state for unclaimed wishes
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editWishAddress, setEditWishAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [editAddressDetails, setEditAddressDetails] = useState('')
  const [editImage, setEditImage] = useState<File | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  // Confirmation modal/dialog state
  const [confirmAction, setConfirmAction] = useState<{
    type: 'delete' | 'received' | 'not_received'
    wish: Wishlist
  } | null>(null)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)

  const loadWishlists = useCallback(async () => {
    setLoadingList(true)
    try {
      const data = await api.getOrganizationWishlists()
      setWishlists(data)
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load wishlists.')
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    void loadWishlists()
    void (async () => {
      try {
        const saved = await api.getMyDeliveryAddress()
        if (saved) {
          const mapped: DeliveryAddressInput = {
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
          }
          setOrgSavedAddress(mapped)
          setWishAddress(mapped)
          setHasOrgSavedAddress(true)
        }
      } catch {
        // Ignore if no saved address yet
      }
    })()
  }, [loadWishlists])

  const handleSaveOrgAddress = async (e: FormEvent) => {
    e.preventDefault()
    setOrgAddrMsg(null)
    setOrgAddrErr(null)
    setSavingOrgAddr(true)
    try {
      const saved = await api.saveMyDeliveryAddress(orgSavedAddress)
      const mapped: DeliveryAddressInput = {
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
      }
      setOrgSavedAddress(mapped)
      setHasOrgSavedAddress(true)
      setOrgAddrMsg('Organization delivery address saved.')
    } catch (err) {
      setOrgAddrErr(err instanceof ApiError ? err.message : 'Failed to save delivery address.')
    } finally {
      setSavingOrgAddr(false)
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    setImageFile(file)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSuccessMsg(null)
    setErrorMsg(null)

    const priceNum = Number(approximatePrice)
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setErrorMsg('Approximate price must be a positive amount in INR.')
      return
    }

    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('title', title.trim())
      if (description.trim()) {
        formData.append('description', description.trim())
      }
      formData.append('approximate_price', String(priceNum))
      formData.append('recipient_name', wishAddress.recipient_name.trim())
      formData.append('address_line1', wishAddress.address_line1.trim())
      formData.append('area_locality', wishAddress.area_locality.trim())
      formData.append('location_city', wishAddress.city.trim())
      formData.append('location_state', wishAddress.state.trim())
      formData.append('postal_code', wishAddress.postal_code.trim())
      formData.append('location_country', wishAddress.country.trim())
      if (wishAddress.landmark?.trim()) {
        formData.append('landmark', wishAddress.landmark.trim())
      }
      formData.append('contact_phone', wishAddress.phone.trim())
      if (wishAddress.place_id) formData.append('location_place_id', wishAddress.place_id)
      if (wishAddress.formatted_address) formData.append('location_formatted', wishAddress.formatted_address)
      if (wishAddress.latitude != null) formData.append('location_latitude', String(wishAddress.latitude))
      if (wishAddress.longitude != null) formData.append('location_longitude', String(wishAddress.longitude))
      if (addressDetails.trim()) {
        formData.append('address_details', addressDetails.trim())
      }
      if (imageFile) {
        formData.append('image', imageFile)
      }

      const created = await api.submitWishlist(formData)
      setSuccessMsg(`Wish "${created.title}" has been published!`)
      setTitle('')
      setDescription('')
      setApproximatePrice('1000')
      setAddressDetails('')
      setImageFile(null)
      setFileInputKey((k) => k + 1)
      await loadWishlists()
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to submit wish.')
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (wish: Wishlist) => {
    setEditingId(wish.id)
    setEditTitle(wish.title)
    setEditDesc(wish.description ?? '')
    setEditPrice(String(wish.approximate_price))
    setEditAddress(wish.address)
    setEditAddressDetails(wish.address_details ?? '')
    setEditWishAddress({
      recipient_name: wish.recipient_name ?? '',
      address_line1: wish.address_line1 ?? '',
      area_locality: wish.area_locality ?? '',
      city: wish.city ?? '',
      state: wish.state ?? '',
      postal_code: wish.postal_code ?? '',
      country: wish.country ?? 'India',
      landmark: wish.landmark ?? '',
      phone: wish.contact_phone ?? '',
      place_id: wish.location_place_id ?? null,
      formatted_address: wish.location_formatted ?? null,
      latitude: wish.latitude ?? null,
      longitude: wish.longitude ?? null,
    })
    setEditImage(null)
    setErrorMsg(null)
    setSuccessMsg(null)
  }

  const handleSaveEdit = async (wishId: string) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    const priceNum = Number(editPrice)
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setErrorMsg('Approximate price must be greater than zero.')
      return
    }

    setSavingEdit(true)
    try {
      const formData = new FormData()
      formData.append('title', editTitle.trim())
      formData.append('description', editDesc.trim())
      formData.append('approximate_price', String(priceNum))
      const composedEditAddress =
        editWishAddress.address_line1.trim() && editWishAddress.city.trim()
          ? [
              editWishAddress.recipient_name.trim(),
              editWishAddress.address_line1.trim(),
              editWishAddress.area_locality.trim(),
              editWishAddress.city.trim(),
              `${editWishAddress.state.trim()} ${editWishAddress.postal_code.trim()}`.trim(),
              editWishAddress.country.trim(),
            ]
              .filter(Boolean)
              .join(', ')
          : editAddress.trim()
      formData.append('address', composedEditAddress)
      formData.append('address_details', editAddressDetails.trim())
      if (editWishAddress.recipient_name.trim()) formData.append('recipient_name', editWishAddress.recipient_name.trim())
      if (editWishAddress.address_line1.trim()) formData.append('address_line1', editWishAddress.address_line1.trim())
      if (editWishAddress.area_locality.trim()) formData.append('area_locality', editWishAddress.area_locality.trim())
      if (editWishAddress.city.trim()) formData.append('location_city', editWishAddress.city.trim())
      if (editWishAddress.state.trim()) formData.append('location_state', editWishAddress.state.trim())
      if (editWishAddress.postal_code.trim()) formData.append('postal_code', editWishAddress.postal_code.trim())
      if (editWishAddress.country.trim()) formData.append('location_country', editWishAddress.country.trim())
      formData.append('landmark', editWishAddress.landmark?.trim() ?? '')
      if (editWishAddress.phone.trim()) formData.append('contact_phone', editWishAddress.phone.trim())
      if (editWishAddress.place_id) formData.append('location_place_id', editWishAddress.place_id)
      if (editWishAddress.formatted_address) formData.append('location_formatted', editWishAddress.formatted_address)
      if (editWishAddress.latitude != null) formData.append('location_latitude', String(editWishAddress.latitude))
      if (editWishAddress.longitude != null) formData.append('location_longitude', String(editWishAddress.longitude))
      if (editImage) {
        formData.append('image', editImage)
      }
      await api.updateOrganizationWish(wishId, formData)
      setEditingId(null)
      setSuccessMsg('Wish updated successfully.')
      await loadWishlists()
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to update wish.')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmAction) return
    const { type, wish } = confirmAction
    setActionBusyId(wish.id)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      if (type === 'delete') {
        await api.deleteOrganizationWish(wish.id)
        setSuccessMsg(`Deleted "${wish.title}".`)
      } else if (type === 'received') {
        await api.confirmWishReceived(wish.id)
        setSuccessMsg(`Confirmed receipt for "${wish.title}". It is now marked as fulfilled!`)
      } else if (type === 'not_received') {
        await api.markWishNotReceived(wish.id)
        setSuccessMsg(`Marked "${wish.title}" as not received. It is now available again.`)
      }
      setConfirmAction(null)
      await loadWishlists()
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Action failed.')
      setConfirmAction(null)
    } finally {
      setActionBusyId(null)
    }
  }

  const limitReached = wishlists.length >= MAX_WISHES
  const counts = {
    all: wishlists.length,
    available: wishlists.filter((w) => w.status === 'available').length,
    claimed: wishlists.filter((w) => w.status === 'claimed').length,
    fulfilled: wishlists.filter((w) => w.status === 'fulfilled').length,
  }
  const filteredWishes =
    statusFilter === 'all' ? wishlists : wishlists.filter((w) => w.status === statusFilter)

  return (
    <DashboardLayout
      title="Organization Dashboard"
      subtitle="Publish wish requests, track claimed deliveries, and confirm when items arrive."
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.15fr]">
        {/* Add Wish Form */}
        <section
          aria-labelledby="wishlist-form-title"
          className="self-start rounded-3xl bg-cream p-6 shadow-md md:p-8"
          style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="wishlist-form-title" className="font-display text-2xl font-bold text-cocoa">
              Add a Wish Request
            </h2>
            <span className="rounded-full bg-gold/25 px-3 py-1 font-display text-xs font-bold text-cocoa">
              {wishlists.length} / {MAX_WISHES} wishes
            </span>
          </div>
          <p className="mt-1 text-sm text-cocoa/80">
            Describe the requested item and delivery logistics only. Never include children’s names,
            photographs, or personal details of beneficiaries.
          </p>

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

          {limitReached ? (
            <div className="mt-5 rounded-2xl border border-gold bg-gold/15 p-4 text-sm font-bold text-cocoa">
              You have reached the maximum limit of {MAX_WISHES} wish requests.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="wishlist-title" className="block font-display text-sm font-bold text-cocoa">
                  Item Name <span className="text-xmasred">*</span>
                </label>
                <input
                  id="wishlist-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Winter Warm Blankets (Pack of 2)"
                  className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wishlist-price" className="block font-display text-sm font-bold text-cocoa">
                  Approximate Price (INR ₹) <span className="text-xmasred">*</span>
                </label>
                <input
                  id="wishlist-price"
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={approximatePrice}
                  onChange={(e) => setApproximatePrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wishlist-desc" className="block font-display text-sm font-bold text-cocoa">
                  Description / Details <span className="font-hand font-normal text-cocoa/70">(optional)</span>
                </label>
                <textarea
                  id="wishlist-desc"
                  maxLength={2000}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="General specs, quantity, or sizing notes (no beneficiary personal details)."
                  className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-cocoa/10 bg-parchment/50 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold text-cocoa">
                    Wish Delivery Address
                  </p>
                  {hasOrgSavedAddress && (
                    <button
                      type="button"
                      onClick={() => setWishAddress(orgSavedAddress)}
                      className="rounded-full border border-cocoa/20 bg-white px-3 py-1 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
                    >
                      Use Saved Org Address
                    </button>
                  )}
                </div>
                <DeliveryAddressForm
                  idPrefix="wish-addr"
                  value={wishAddress}
                  onChange={setWishAddress}
                />
              </div>

              <div>
                <label htmlFor="wishlist-address-details" className="block font-display text-sm font-bold text-cocoa">
                  Additional Delivery Instructions{' '}
                  <span className="font-hand font-normal text-cocoa/70">(optional)</span>
                </label>
                <input
                  id="wishlist-address-details"
                  type="text"
                  maxLength={500}
                  value={addressDetails}
                  onChange={(e) => setAddressDetails(e.target.value)}
                  placeholder="e.g. Gate 2, Near Central Park, PIN 560038, Drop at reception"
                  className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wishlist-image" className="block font-display text-sm font-bold text-cocoa">
                  Product Image <span className="font-hand font-normal text-cocoa/70">(optional)</span>
                </label>
                <input
                  key={fileInputKey}
                  id="wishlist-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="mt-1 block w-full text-sm text-cocoa file:mr-4 file:rounded-full file:border-0 file:bg-xmasred/10 file:px-4 file:py-2 file:font-display file:text-xs file:font-bold file:text-xmasred hover:file:bg-xmasred/20"
                />
                <p className="mt-1 text-xs text-cocoa/70">
                  JPEG, PNG, or WEBP up to 5 MB. Item photo only.
                </p>
              </div>

              <div className="pt-2">
                <button type="submit" disabled={submitting} className="pill-btn disabled:opacity-60">
                  {submitting ? 'Publishing...' : 'Publish Wish'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Submitted Wishes & Delivery Tracking */}
        <section aria-labelledby="submitted-wishlists-title" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="submitted-wishlists-title" className="font-display text-2xl font-bold text-cocoa">
              Your Wishes
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'available', 'claimed', 'fulfilled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-full px-3 py-1 font-display text-xs font-bold capitalize transition-colors ${
                    statusFilter === tab
                      ? 'bg-xmasred text-cream'
                      : 'border border-cocoa/20 bg-cream text-cocoa hover:border-xmasred'
                  }`}
                >
                  {tab} ({counts[tab]})
                </button>
              ))}
            </div>
          </div>

          {confirmAction && (
            <div className="rounded-2xl border-2 border-xmasred bg-white p-5 shadow-md">
              <h3 className="font-display text-lg font-bold text-xmasred">
                {confirmAction.type === 'delete' && 'Delete Unclaimed Wish?'}
                {confirmAction.type === 'received' && 'Confirm Delivery Received?'}
                {confirmAction.type === 'not_received' && 'Mark Delivery as Not Received?'}
              </h3>
              <p className="mt-1 text-sm text-cocoa/85">
                {confirmAction.type === 'delete' &&
                  `Are you sure you want to delete "${confirmAction.wish.title}"? This cannot be undone.`}
                {confirmAction.type === 'received' &&
                  `Confirm that "${confirmAction.wish.title}" has been delivered to your organization. This will mark the wish as fulfilled.`}
                {confirmAction.type === 'not_received' &&
                  `Marking "${confirmAction.wish.title}" as not received will clear the current claim and make the wish available for another user to fulfil.`}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actionBusyId === confirmAction.wish.id}
                  onClick={handleConfirmAction}
                  className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream disabled:opacity-60"
                >
                  {actionBusyId === confirmAction.wish.id ? 'Processing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === confirmAction.wish.id}
                  onClick={() => setConfirmAction(null)}
                  className="rounded-full border border-cocoa/20 px-4 py-1.5 font-display text-xs font-bold text-cocoa"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {loadingList ? (
            <div className="rounded-3xl bg-cream p-6 text-cocoa/80 shadow-sm">
              Loading your wishes...
            </div>
          ) : filteredWishes.length === 0 ? (
            <div className="rounded-3xl bg-cream p-6 text-cocoa/80 shadow-sm">
              No wishes in this view yet.
            </div>
          ) : (
            filteredWishes.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-3xl bg-cream p-5 shadow-md"
                style={{ boxShadow: '0 6px 14px rgba(90, 50, 30, 0.12)' }}
              >
                {editingId === item.id ? (
                  <div className="space-y-3">
                    <p className="font-display text-sm font-bold text-xmasred">Edit Wish</p>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa"
                      placeholder="Item name"
                    />
                    <input
                      type="number"
                      min="1"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa"
                      placeholder="Approximate price (INR)"
                    />
                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa"
                      placeholder="Description (optional)"
                    />
                    <DeliveryAddressForm
                      idPrefix={`edit-wish-${item.id}`}
                      value={editWishAddress}
                      onChange={setEditWishAddress}
                      showLocationSearch={false}
                    />
                    <input
                      type="text"
                      value={editAddressDetails}
                      onChange={(e) => setEditAddressDetails(e.target.value)}
                      className="w-full rounded-xl border border-cocoa/20 bg-white px-3 py-2 text-sm text-cocoa"
                      placeholder="Additional delivery instructions (optional)"
                    />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setEditImage(e.target.files?.[0] ?? null)}
                      className="block w-full text-xs text-cocoa"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => handleSaveEdit(item.id)}
                        className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream"
                      >
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-full border border-cocoa/20 px-4 py-1.5 font-display text-xs font-bold text-cocoa"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 sm:flex-row">
                    {item.image_path && (
                      <img
                        src={`${API_BASE_URL}${item.image_path}`}
                        alt={item.title}
                        className="h-28 w-28 shrink-0 rounded-2xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-display text-xs font-bold uppercase ${
                            STATUS_BADGE[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                        <span className="font-display text-sm font-bold text-xmasred">
                          {formatCurrency(item.approximate_price, 'INR')}
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-display text-lg font-bold text-cocoa">{item.title}</h3>
                      {item.description && <p className="mt-1 text-sm text-cocoa/85">{item.description}</p>}
                      <p className="mt-2 text-xs text-cocoa/75">
                        <strong>Delivery Address:</strong> {item.address}
                      </p>
                      {item.address_details && (
                        <p className="mt-1 text-xs text-cocoa/70">
                          <strong>Address Details:</strong> {item.address_details}
                        </p>
                      )}
                      {(item.city || item.state || item.country) && (
                        <p className="mt-1 text-xs text-cocoa/70">
                          <strong>City / Region:</strong>{' '}
                          {[item.city, item.state, item.country].filter(Boolean).join(', ')}
                        </p>
                      )}

                      {item.status === 'claimed' && (
                        <div className="mt-3 rounded-2xl border border-gold/60 bg-white/80 p-3 text-xs text-cocoa">
                          <p className="font-display font-bold text-cocoa">
                            Claimed by: {item.claimed_by_name ?? 'A SantaSync Supporter'}
                            {item.claimed_by_email ? ` (${item.claimed_by_email})` : ''}
                          </p>
                          {item.expected_delivery_date && (
                            <p className="mt-1">
                              <strong>Expected Delivery:</strong> {formatDate(item.expected_delivery_date)}
                              {item.expected_delivery_time ? ` · ${item.expected_delivery_time}` : ''}
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'received', wish: item })}
                              className="rounded-full bg-emerald-700 px-3.5 py-1.5 font-display text-xs font-bold text-white hover:bg-emerald-800"
                            >
                              Confirm Received
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'not_received', wish: item })}
                              className="rounded-full border border-xmasred/40 bg-cream px-3.5 py-1.5 font-display text-xs font-bold text-xmasdeep hover:bg-xmasred hover:text-cream"
                            >
                              Not Received
                            </button>
                          </div>
                        </div>
                      )}

                      {item.status === 'fulfilled' && (
                        <p className="mt-2 text-xs font-bold text-emerald-800">
                          Fulfilled{item.claimed_by_name ? ` by ${item.claimed_by_name}` : ''}
                          {item.fulfilled_at ? ` on ${new Date(item.fulfilled_at).toLocaleDateString()}` : ''}.
                        </p>
                      )}

                      {item.status === 'available' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded-full border border-cocoa/20 bg-white px-3.5 py-1 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'delete', wish: item })}
                            className="rounded-full border border-xmasred/30 bg-white px-3.5 py-1 font-display text-xs font-bold text-xmasdeep hover:bg-xmasred hover:text-cream"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>

      {/* Organization Default Delivery Address */}
      <section
        aria-labelledby="org-saved-address-heading"
        className="mt-10 rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="org-saved-address-heading" className="font-display text-2xl font-bold text-cocoa">
              Organization Delivery Address
            </h2>
            <p className="mt-1 text-sm text-cocoa/80">
              Save your organization’s complete delivery address so it pre-fills new wish requests.
              Full addresses are only revealed to supporters who claim a wish.
            </p>
          </div>
          {hasOrgSavedAddress && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-display text-xs font-bold text-emerald-800">
              Saved
            </span>
          )}
        </div>

        {orgAddrMsg && (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
            {orgAddrMsg}
          </div>
        )}
        {orgAddrErr && (
          <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
            {orgAddrErr}
          </div>
        )}

        <div className="mt-5">
          <DeliveryAddressForm
            idPrefix="org-default-addr"
            value={orgSavedAddress}
            onChange={setOrgSavedAddress}
            onSubmit={handleSaveOrgAddress}
            submitting={savingOrgAddr}
            submitLabel={hasOrgSavedAddress ? 'Update Organization Address' : 'Save Organization Address'}
          />
        </div>
      </section>
    </DashboardLayout>
  )
}
