import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { img } from '../lib/assets'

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
              onClick={() => setSelectedPlaceholder(option.title)}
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
