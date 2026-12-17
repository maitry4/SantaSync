import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { LoadingScreen } from '../components/auth/ProtectedRoute'
import { getDashboardPathForRole, useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

const AUTH_MODE = import.meta.env.VITE_AUTH_MODE || 'dev'

const DEV_PRESETS = [
  {
    label: 'Normal User (Alice)',
    name: 'Alice Claus',
    email: 'alice@example.com',
  },
  {
    label: 'Second Normal User (Bob)',
    name: 'Bob Elf',
    email: 'bob@example.com',
  },
  {
    label: 'Seeded Admin',
    name: 'SantaSync Admin',
    email: 'admin@santasync.local',
  },
]

export default function LoginPage() {
  const { user, loading, sessionMessage, clearSessionMessage, loginWithDev } = useAuth()
  const location = useLocation()
  const fromPath = (location.state as { from?: string } | null)?.from
  const [showDevPicker, setShowDevPicker] = useState(false)
  const [name, setName] = useState('Alice Claus')
  const [email, setEmail] = useState('alice@example.com')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) {
    return <LoadingScreen />
  }

  if (user) {
    const safeTarget =
      fromPath && fromPath.startsWith('/') && !fromPath.startsWith('//')
        ? fromPath
        : getDashboardPathForRole(user.role)
    return <Navigate to={safeTarget} replace />
  }

  const handleGoogleClick = () => {
    clearSessionMessage()
    setError(null)
    if (AUTH_MODE === 'dev') {
      setShowDevPicker(true)
      return
    }
    setError('AWS Cognito Google OAuth PKCE redirect is configured for production deployment only.')
  }

  const handleDevSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await loginWithDev({ name: name.trim(), email: email.trim() })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please check that the backend is running.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardLayout
      title="Welcome to SantaSync"
      subtitle="Sign in with your Google account to host, join, or give."
    >
      <div className="mx-auto max-w-lg">
        <div
          className="relative rounded-3xl bg-cream p-6 shadow-md md:p-10"
          style={{ boxShadow: '0 8px 20px rgba(90, 50, 30, 0.14)' }}
        >
          {sessionMessage && (
            <div className="mb-5 rounded-2xl border border-gold bg-gold/15 px-4 py-3 text-sm text-cocoa">
              {sessionMessage}
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm text-xmasdeep">
              {error}
            </div>
          )}

          <div className="text-center">
            <h2 className="font-display text-2xl font-bold text-cocoa">Sign in</h2>
            <p className="mt-2 text-base text-cocoa/80">
              One-click Google sign-in — no passwords to remember.
            </p>

            <button
              type="button"
              onClick={handleGoogleClick}
              className="mt-6 inline-flex w-full items-center justify-center gap-3 rounded-full border-2 border-cocoa/15 bg-white px-6 py-3.5 font-display text-base font-bold text-cocoa shadow-sm transition-transform hover:-translate-y-0.5 hover:border-xmasred/40"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>
          </div>

          {AUTH_MODE === 'dev' && showDevPicker && (
            <form onSubmit={handleDevSubmit} className="mt-7 border-t border-cocoa/15 pt-6">
              <div className="mb-4 rounded-2xl bg-parchment px-4 py-2.5 text-xs text-cocoa/85">
                <strong className="font-display text-xmasred">Local Development Mode:</strong> Simulates a
                Google-authenticated identity for testing roles locally. Disabled in production.
              </div>

              <div className="mb-4">
                <p className="mb-2 font-display text-xs font-bold uppercase tracking-wide text-cocoa/70">
                  Quick Test Identities
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEV_PRESETS.map((preset) => (
                    <button
                      key={preset.email}
                      type="button"
                      onClick={() => {
                        setName(preset.name)
                        setEmail(preset.email)
                      }}
                      className="rounded-full border border-cocoa/20 bg-parchment px-3 py-1 text-xs font-bold text-cocoa transition-colors hover:border-xmasred hover:text-xmasred"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="dev-name" className="block font-display text-sm font-bold text-cocoa">
                    Display Name
                  </label>
                  <input
                    id="dev-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                    placeholder="e.g. Alice Claus"
                  />
                </div>

                <div>
                  <label htmlFor="dev-email" className="block font-display text-sm font-bold text-cocoa">
                    Google Email
                  </label>
                  <input
                    id="dev-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-cocoa/20 bg-white px-3.5 py-2.5 text-base text-cocoa focus:border-xmasred focus:outline-none"
                    placeholder="e.g. alice@example.com"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="pill-btn w-full justify-center disabled:opacity-60"
                >
                  {submitting ? 'Signing in...' : 'Simulate Google Sign-In'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}
