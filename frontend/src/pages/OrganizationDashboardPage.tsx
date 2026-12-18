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
  type WishlistStatusCounts,
} from '../lib/api'
import { formatCurrency, formatDate } from '../lib/format'

const MAX_WISHES = 100
const PAGE_SIZE = 6

type OrgTab = 'add' | 'wishes' | 'address'

const STATUS_BADGE: Record<WishStatus, string> = {
  available: 'bg-emerald-100 text-emerald-800',
  claimed: 'bg-gold/30 text-cocoa',
  fulfilled: 'bg-cocoa/15 text-cocoa',
}

const EMPTY_COUNTS: WishlistStatusCounts = {
  all: 0,
  available: 0,
  claimed: 0,
  fulfilled: 0,
}

export default function OrganizationDashboardPage() {
  const [activeTab, setActiveTab] = useState<OrgTab>('add')

  // Add Wish state
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [approximatePrice, setApproximatePrice] = useState('1000')
  const [addressDetails, setAddressDetails] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)

  // Saved organization delivery address
  const [orgSavedAddress, setOrgSavedAddress] = useState<DeliveryAddressInput>({
    ...EMPTY_DELIVERY_ADDRESS,
  })
  const [hasOrgSavedAddress, setHasOrgSavedAddress] = useState(false)
  const [loadingOrgAddr, setLoadingOrgAddr] = useState(true)
  const [savingOrgAddr, setSavingOrgAddr] = useState(false)
  const [orgAddrMsg, setOrgAddrMsg] = useState<string | null>(null)
  const [orgAddrErr, setOrgAddrErr] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Paginated Wishes state
  const [wishlists, setWishlists] = useState<Wishlist[]>([])
  const [counts, setCounts] = useState<WishlistStatusCounts>(EMPTY_COUNTS)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalWishes, setTotalWishes] = useState(0)
  const [loadingList, setLoadingList] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | WishStatus>('all')

  // Inline edit state for unclaimed wishes
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editPrice, setEditPrice] = useState('')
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

  const loadWishlists = useCallback(
    async (targetPage: number = page, targetFilter: 'all' | WishStatus = statusFilter) => {
      setLoadingList(true)
      try {
        const data = await api.getOrganizationWishlistsPaginated({
          status: targetFilter === 'all' ? undefined : targetFilter,
          page: targetPage,
          pageSize: PAGE_SIZE,
        })
        setWishlists(data.items)
        setCounts(data.counts)
        setPage(data.page)
        setTotalPages(data.total_pages)
        setTotalWishes(data.total)
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load wishlists.')
      } finally {
        setLoadingList(false)
      }
    },
    [page, statusFilter],
  )

  useEffect(() => {
    void loadWishlists(1, 'all')
    void (async () => {
      setLoadingOrgAddr(true)
      try {
        const saved = await api.getMyDeliveryAddress()
        if (saved) {
          setOrgSavedAddress({
            recipient_name: saved.recipient_name,
            address_line1: saved.address_line1,
            phone: saved.phone,
          })
          setHasOrgSavedAddress(true)
        }
      } catch {
        // Ignore if no saved address yet
      } finally {
        setLoadingOrgAddr(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const handleSaveOrgAddress = async (e: FormEvent) => {
    e.preventDefault()
    setOrgAddrMsg(null)
    setOrgAddrErr(null)

    const validationError = validateAddressFields(orgSavedAddress)
    if (validationError) {
      setOrgAddrErr(validationError)
      return
    }

    setSavingOrgAddr(true)
    try {
      const saved = await api.saveMyDeliveryAddress({
        recipient_name: orgSavedAddress.recipient_name.trim(),
        address_line1: orgSavedAddress.address_line1.trim(),
        phone: orgSavedAddress.phone.trim(),
      })
      setOrgSavedAddress({
        recipient_name: saved.recipient_name,
        address_line1: saved.address_line1,
        phone: saved.phone,
      })
      setHasOrgSavedAddress(true)
      setOrgAddrMsg('Organization address saved! New wishes will use this address automatically.')
    } catch (err) {
      setOrgAddrErr(err instanceof ApiError ? err.message : 'Failed to save organization address.')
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

    if (!hasOrgSavedAddress) {
      setErrorMsg('Please save your organization address in the "Add / Edit Address" tab first.')
      return
    }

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
      formData.append('recipient_name', orgSavedAddress.recipient_name.trim())
      formData.append('address_line1', orgSavedAddress.address_line1.trim())
      formData.append('contact_phone', orgSavedAddress.phone.trim())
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
      await loadWishlists(1, statusFilter)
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
    setEditAddressDetails(wish.address_details ?? '')
    setEditWishAddress({
      recipient_name: wish.recipient_name ?? orgSavedAddress.recipient_name ?? '',
      address_line1: wish.address_line1 ?? wish.address ?? '',
      phone: wish.contact_phone ?? orgSavedAddress.phone ?? '',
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
    const addrError = validateAddressFields(editWishAddress)
    if (addrError) {
      setErrorMsg(addrError)
      return
    }

    setSavingEdit(true)
    try {
      const formData = new FormData()
      formData.append('title', editTitle.trim())
      formData.append('description', editDesc.trim())
      formData.append('approximate_price', String(priceNum))
      const composedEditAddress = [
        editWishAddress.recipient_name.trim(),
        editWishAddress.address_line1.trim(),
        editWishAddress.phone.trim() ? `Phone: ${editWishAddress.phone.trim()}` : '',
      ]
        .filter(Boolean)
        .join(', ')
      formData.append('address', composedEditAddress)
      formData.append('address_details', editAddressDetails.trim())
      formData.append('recipient_name', editWishAddress.recipient_name.trim())
      formData.append('address_line1', editWishAddress.address_line1.trim())
      formData.append('contact_phone', editWishAddress.phone.trim())
      if (editImage) {
        formData.append('image', editImage)
      }
      await api.updateOrganizationWish(wishId, formData)
      setEditingId(null)
      setSuccessMsg('Wish updated successfully.')
      await loadWishlists(page, statusFilter)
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
      await loadWishlists(page, statusFilter)
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Action failed.')
      setConfirmAction(null)
    } finally {
      setActionBusyId(null)
    }
  }

  const handleFilterChange = (nextFilter: 'all' | WishStatus) => {
    setStatusFilter(nextFilter)
    setPage(1)
    void loadWishlists(1, nextFilter)
  }

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) return
    setPage(nextPage)
    void loadWishlists(nextPage, statusFilter)
  }

  const limitReached = counts.all >= MAX_WISHES

  const tabs: { id: OrgTab; label: string }[] = [
    { id: 'add', label: 'Add Wish' },
    { id: 'wishes', label: `View Organization Wishes (${counts.all})` },
    { id: 'address', label: 'Add / Edit Address' },
  ]

  return (
    <DashboardLayout
      title="Organization Dashboard"
      subtitle="Publish wish requests, track claimed deliveries, and manage your organization address."
    >
      {/* Three-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Organization dashboard sections"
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
              onClick={() => setActiveTab(tab.id)}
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

      {/* Tab 1: Add Wish */}
      {activeTab === 'add' && (
        <section
          aria-labelledby="wishlist-form-title"
          className="mx-auto max-w-2xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
          style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="wishlist-form-title" className="font-display text-2xl font-bold text-cocoa">
              Add a Wish Request
            </h2>
            <span className="rounded-full bg-gold/25 px-3 py-1 font-display text-xs font-bold text-cocoa">
              {counts.all} / {MAX_WISHES} wishes
            </span>
          </div>
          <p className="mt-1 text-sm text-cocoa/80">
            Describe the requested item only. Never include children’s names, photographs, or personal
            details of beneficiaries.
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

          {!loadingOrgAddr && !hasOrgSavedAddress && (
            <div className="mt-5 rounded-2xl border border-gold bg-gold/15 p-4 text-sm text-cocoa">
              <p className="font-display font-bold">Organization Address Required</p>
              <p className="mt-1">
                Save your organization’s delivery address once in <strong>Add / Edit Address</strong> so it
                can be attached automatically to every wish you publish.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('address')}
                className="mt-3 rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
              >
                Go to Add / Edit Address →
              </button>
            </div>
          )}

          {hasOrgSavedAddress && (
            <div className="mt-5 rounded-2xl border border-cocoa/15 bg-parchment/60 p-4 text-xs text-cocoa">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-cocoa">
                  Using Saved Organization Address
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('address')}
                  className="font-display text-xs font-bold text-xmasred hover:underline"
                >
                  Edit Address
                </button>
              </div>
              <p className="mt-1.5 text-cocoa/85">
                <strong>Contact:</strong> {orgSavedAddress.recipient_name} ·{' '}
                <strong>Phone:</strong> {orgSavedAddress.phone}
              </p>
              <p className="mt-0.5 text-cocoa/85">
                <strong>Address:</strong> {orgSavedAddress.address_line1}
              </p>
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
                  placeholder="e.g. Gate 2, Drop at reception between 10 AM and 6 PM"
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
                <button
                  type="submit"
                  disabled={submitting || !hasOrgSavedAddress}
                  className="pill-btn disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish Wish'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Tab 2: View Organization Wishes */}
      {activeTab === 'wishes' && (
        <section aria-labelledby="submitted-wishlists-title" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="submitted-wishlists-title" className="font-display text-2xl font-bold text-cocoa">
              Organization Wishes
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'available', 'claimed', 'fulfilled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleFilterChange(tab)}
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

          {successMsg && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
              {errorMsg}
            </div>
          )}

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
          ) : wishlists.length === 0 ? (
            <div className="rounded-3xl bg-cream p-6 text-cocoa/80 shadow-sm">
              No wishes in this view yet.
            </div>
          ) : (
            <div className="space-y-4">
              {wishlists.map((item) => (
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
                        variant="organization"
                        value={editWishAddress}
                        onChange={setEditWishAddress}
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
                            <strong>Delivery Instructions:</strong> {item.address_details}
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
              ))}

              {/* Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label="Organization wishes pagination"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-cream px-5 py-3 shadow-sm"
                >
                  <p className="text-xs font-bold text-cocoa/75">
                    Page {page} of {totalPages} ({totalWishes} total)
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => handlePageChange(page - 1)}
                      className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => handlePageChange(page + 1)}
                      className="rounded-full border border-cocoa/20 bg-white px-4 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred hover:text-xmasred disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Next →
                    </button>
                  </div>
                </nav>
              )}
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Add / Edit Address */}
      {activeTab === 'address' && (
        <section
          aria-labelledby="org-saved-address-heading"
          className="mx-auto max-w-2xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
          style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="org-saved-address-heading" className="font-display text-2xl font-bold text-cocoa">
                {hasOrgSavedAddress ? 'Edit Organization Address' : 'Add Organization Address'}
              </h2>
              <p className="mt-1 text-sm text-cocoa/80">
                This address is used automatically for future wishes you publish. Full addresses are
                only revealed to supporters who claim a wish.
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
            {loadingOrgAddr ? (
              <p className="text-sm text-cocoa/75">Loading saved address...</p>
            ) : (
              <DeliveryAddressForm
                idPrefix="org-default-addr"
                variant="organization"
                value={orgSavedAddress}
                onChange={setOrgSavedAddress}
                onSubmit={handleSaveOrgAddress}
                submitting={savingOrgAddr}
                submitLabel={hasOrgSavedAddress ? 'Update Organization Address' : 'Save Organization Address'}
              />
            )}
          </div>
        </section>
      )}
    </DashboardLayout>
  )
}
