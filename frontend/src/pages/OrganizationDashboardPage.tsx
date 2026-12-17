import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { API_BASE_URL, api, ApiError, type Wishlist } from '../lib/api'

export default function OrganizationDashboardPage() {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)

  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [wishlists, setWishlists] = useState<Wishlist[]>([])
  const [loadingList, setLoadingList] = useState(true)

  const loadWishlists = useCallback(async () => {
    setLoadingList(true)
    try {
      const data = await api.getOrganizationWishlists()
      setWishlists(data)
    } catch {
      // Keep page usable even if list fetch fails
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    void loadWishlists()
  }, [loadWishlists])

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    setImageFile(file)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSuccessMsg(null)
    setErrorMsg(null)
    setSubmitting(true)

    try {
      const formData = new FormData()
      formData.append('title', title.trim())
      formData.append('description', description.trim())
      formData.append('address', address.trim())
      if (imageFile) {
        formData.append('image', imageFile)
      }

      const created = await api.submitWishlist(formData)
      setSuccessMsg(`Wishlist "${created.title}" has been submitted!`)
      setTitle('')
      setDescription('')
      setAddress('')
      setImageFile(null)
      setFileInputKey((k) => k + 1)
      await loadWishlists()
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to submit wishlist.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardLayout
      title="Organization Dashboard"
      subtitle="Submit a wishlist for an item your organization needs."
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.1fr_1fr]">
        {/* Wishlist Submission Form */}
        <section
          aria-labelledby="wishlist-form-title"
          className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
          style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
        >
          <h2 id="wishlist-form-title" className="font-display text-2xl font-bold text-cocoa">
            Submit a Wishlist
          </h2>
          <p className="mt-1 text-sm text-cocoa/80">
            Please describe the requested item only. Do not include personal information or photographs of individual beneficiaries.
          </p>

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

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="wishlist-title" className="block font-display text-sm font-bold text-cocoa">
                Wishlist Title / Item Name <span className="text-xmasred">*</span>
              </label>
              <input
                id="wishlist-title"
                type="text"
                required
                minLength={2}
                maxLength={255}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Winter Coats & Warm Blankets"
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="wishlist-desc" className="block font-display text-sm font-bold text-cocoa">
                Description of Desired Item <span className="text-xmasred">*</span>
              </label>
              <textarea
                id="wishlist-desc"
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the item, quantity, or general sizing/specs needed."
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="wishlist-address" className="block font-display text-sm font-bold text-cocoa">
                Organization Address <span className="text-xmasred">*</span>
              </label>
              <input
                id="wishlist-address"
                type="text"
                required
                minLength={5}
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street address, city, and postal code for delivery"
                className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="wishlist-image" className="block font-display text-sm font-bold text-cocoa">
                Image of Desired Item <span className="font-hand font-normal text-cocoa/70">(optional)</span>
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
                JPEG, PNG, or WEBP up to 5 MB. Item image only (no photos of beneficiaries).
              </p>
            </div>

            <div className="pt-2">
              <button type="submit" disabled={submitting} className="pill-btn disabled:opacity-60">
                {submitting ? 'Submitting...' : 'Submit Wishlist'}
              </button>
            </div>
          </form>
        </section>

        {/* Submitted Wishlists */}
        <section aria-labelledby="submitted-wishlists-title" className="space-y-4">
          <h2 id="submitted-wishlists-title" className="font-display text-2xl font-bold text-cocoa">
            Your Submitted Wishlists
          </h2>

          {loadingList ? (
            <div className="rounded-3xl bg-cream p-6 text-cocoa/80 shadow-sm">
              Loading your wishlists...
            </div>
          ) : wishlists.length === 0 ? (
            <div className="rounded-3xl bg-cream p-6 text-cocoa/80 shadow-sm">
              No wishlists submitted yet. Use the form to add your first item request.
            </div>
          ) : (
            wishlists.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-3xl bg-cream p-5 shadow-md"
                style={{ boxShadow: '0 6px 14px rgba(90, 50, 30, 0.12)' }}
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  {item.image_path && (
                    <img
                      src={`${API_BASE_URL}${item.image_path}`}
                      alt={item.title}
                      className="h-28 w-28 shrink-0 rounded-2xl object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-lg font-bold text-cocoa">{item.title}</h3>
                    <p className="mt-1 text-sm text-cocoa/85">{item.description}</p>
                    <p className="mt-2 text-xs text-cocoa/70">
                      <strong>Delivery Address:</strong> {item.address}
                    </p>
                    <p className="mt-1 text-xs text-cocoa/60">
                      Submitted {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      </div>
    </DashboardLayout>
  )
}
