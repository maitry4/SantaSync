import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { api, ApiError } from '../lib/api'

export default function JoinEventPage() {
  const navigate = useNavigate()

  const [inviteInput, setInviteInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const extractCode = (raw: string): string => {
    const trimmed = raw.trim()
    const match = trimmed.match(/\/invite\/([A-Za-z0-9]+)/i)
    if (match?.[1]) {
      return match[1].toUpperCase()
    }
    return trimmed.toUpperCase()
  }

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const code = extractCode(inviteInput)
    if (code.length < 4) {
      setError('Please enter a valid invite code or invitation link.')
      return
    }

    setSubmitting(true)
    try {
      const joined = await api.joinEvent(code)
      navigate(`/events/${joined.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to join event.')
    } finally {
      setSubmitting(false)
    }
  }

  const handlePreview = () => {
    setError(null)
    const code = extractCode(inviteInput)
    if (code.length < 4) {
      setError('Please enter a valid invite code or invitation link.')
      return
    }
    navigate(`/invite/${encodeURIComponent(code)}`)
  }

  return (
    <DashboardLayout
      title="Join Existing Secret Santa"
      subtitle="Enter the invite code or paste the invitation link shared by your host."
    >
      <div className="mb-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1 font-display text-sm font-bold text-xmasred hover:underline"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <section
        className="mx-auto max-w-xl rounded-3xl bg-cream p-6 shadow-md md:p-8"
        style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
      >
        <h2 className="font-display text-2xl font-bold text-cocoa">Enter Invite Code</h2>
        <p className="mt-1 text-base text-cocoa/80">
          You can join directly or preview the event details first.
        </p>

        {error && (
          <div className="mt-5 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
            {error}
          </div>
        )}

        <form onSubmit={handleJoin} className="mt-6 space-y-5">
          <div>
            <label htmlFor="invite-code" className="block font-display text-sm font-bold text-cocoa">
              Invite Code or Link <span className="text-xmasred">*</span>
            </label>
            <input
              id="invite-code"
              type="text"
              required
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="e.g. X7K9P2M4QA or http://localhost:5173/invite/..."
              className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 font-mono text-base text-cocoa focus:border-xmasred focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={submitting} className="pill-btn disabled:opacity-60">
              {submitting ? 'Joining...' : 'Join Event'}
            </button>
            <button
              type="button"
              onClick={handlePreview}
              className="rounded-full border-2 border-cocoa/20 bg-white px-5 py-2.5 font-display text-sm font-bold text-cocoa transition-colors hover:border-xmasred hover:text-xmasred"
            >
              Preview Event First
            </button>
          </div>
        </form>
      </section>
    </DashboardLayout>
  )
}
