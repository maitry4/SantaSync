import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/layout/DashboardLayout'
import { getDashboardPathForRole, useAuth } from '../context/AuthContext'
import { completeCognitoCallback } from '../lib/cognito'

export default function AuthCallbackPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { loginWithCognito } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    void (async () => {
      try {
        const { token, returnTo } = await completeCognitoCallback(location.search)
        const user = await loginWithCognito(token)
        const safeTarget =
          returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//')
            ? returnTo
            : getDashboardPathForRole(user.role)
        navigate(safeTarget, { replace: true })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.')
      }
    })()
  }, [location.search, loginWithCognito, navigate])

  return (
    <DashboardLayout title="Signing you in..." subtitle="Completing Google authentication.">
      <div className="mx-auto max-w-md rounded-3xl bg-cream p-8 text-center shadow-md">
        {error ? (
          <>
            <p className="font-display text-lg font-bold text-xmasdeep">Sign-in Failed</p>
            <p className="mt-2 text-sm text-cocoa/85">{error}</p>
            <Link to="/login" className="pill-btn mt-6 text-sm">
              Back to Sign In
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-xmasred/25 border-t-xmasred" />
            <p className="mt-4 text-sm text-cocoa/80">Verifying your account...</p>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
