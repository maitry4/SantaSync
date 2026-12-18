import { useCallback, useEffect, useState } from 'react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { api, ApiError, type AdminApplication, type ApplicationStatus } from '../lib/api'

export default function AdminDashboardPage() {
  const [applications, setApplications] = useState<AdminApplication[]>([])
  const [filter, setFilter] = useState<ApplicationStatus | ''>('pending')
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadApplications = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.getAdminApplications(filter)
      setApplications(data)
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load applications.',
      })
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    void loadApplications()
  }, [loadApplications])

  const handleDecision = async (id: string, decision: 'approve' | 'reject') => {
    setFeedback(null)
    setActionId(id)
    try {
      const updated =
        decision === 'approve' ? await api.approveApplication(id) : await api.rejectApplication(id)
      setFeedback({
        type: 'success',
        text: `${updated.organization_name} has been ${updated.status}.`,
      })
      await loadApplications()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : `Failed to ${decision} application.`,
      })
    } finally {
      setActionId(null)
    }
  }

  return (
    <DashboardLayout
      title="Admin Review Queue"
      subtitle="Review and approve or reject organization applications."
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {(['pending', ''] as const).map((statusOption) => {
            const active = filter === statusOption
            return (
              <button
                key={statusOption || 'all'}
                type="button"
                onClick={() => setFilter(statusOption)}
                className={`rounded-full px-4 py-1.5 font-display text-sm font-bold transition-colors ${
                  active
                    ? 'bg-xmasred text-cream'
                    : 'border border-cocoa/20 bg-cream text-cocoa hover:border-xmasred'
                }`}
              >
                {statusOption === 'pending' ? 'Pending Applications' : 'All Applications'}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadApplications()}
          className="rounded-full border border-cocoa/20 bg-cream px-4 py-1.5 font-display text-sm font-bold text-cocoa hover:border-xmasred hover:text-xmasred"
        >
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-xmasred/40 bg-xmasred/10 text-xmasdeep'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl bg-cream p-8 text-center shadow-sm">
          <p className="text-lg text-cocoa/80">Loading organization applications...</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-3xl bg-cream p-8 text-center shadow-sm">
          <p className="font-display text-xl font-bold text-cocoa">No applications to review</p>
          <p className="mt-1 text-cocoa/75">
            {filter === 'pending'
              ? 'All pending organization applications have been reviewed.'
              : 'No organization applications have been submitted yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <article
              key={app.id}
              className="flex flex-col justify-between gap-5 rounded-3xl bg-cream p-6 shadow-md md:flex-row md:items-center"
              style={{ boxShadow: '0 6px 16px rgba(90, 50, 30, 0.12)' }}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-xl font-bold text-cocoa">{app.organization_name}</h2>
                  <span
                    className={`rounded-full px-3 py-0.5 font-display text-xs font-bold uppercase ${
                      app.status === 'pending'
                        ? 'bg-gold/25 text-cocoa'
                        : app.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-xmasred/15 text-xmasdeep'
                    }`}
                  >
                    {app.status}
                  </span>
                </div>

                <p className="text-sm text-cocoa/85">
                  Applicant: <strong>{app.applicant_name}</strong> ({app.applicant_email})
                </p>

                {(app.address_line1 || app.location_formatted || app.city) && (
                  <p className="text-sm text-cocoa/80">
                    Address:{' '}
                    <strong>
                      {app.address_line1
                        ? [
                            app.recipient_name,
                            app.address_line1,
                            app.area_locality,
                            app.city,
                            app.state,
                            app.postal_code,
                            app.country,
                          ]
                            .filter(Boolean)
                            .join(', ')
                        : app.location_formatted || [app.city, app.state, app.country].filter(Boolean).join(', ')}
                    </strong>
                    {app.contact_phone ? ` · Phone: ${app.contact_phone}` : ''}
                  </p>
                )}

                {app.description && <p className="text-base text-cocoa/90">{app.description}</p>}

                <p className="text-xs text-cocoa/65">
                  Applied on {new Date(app.created_at).toLocaleString()}
                </p>
              </div>

              <div className="flex shrink-0 gap-3">
                <button
                  type="button"
                  disabled={actionId === app.id || app.status === 'approved'}
                  onClick={() => void handleDecision(app.id, 'approve')}
                  className="rounded-full bg-emerald-700 px-5 py-2 font-display text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {actionId === app.id ? 'Working...' : 'Approve'}
                </button>
                <button
                  type="button"
                  disabled={actionId === app.id || app.status === 'rejected'}
                  onClick={() => void handleDecision(app.id, 'reject')}
                  className="rounded-full border-2 border-xmasred bg-white px-5 py-2 font-display text-sm font-bold text-xmasred transition-colors hover:bg-xmasred hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </DashboardLayout>
  )
}
