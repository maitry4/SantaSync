import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext'
import type { UserRole } from '../../lib/api'

interface ProtectedRouteProps {
  allowedRoles: UserRole[]
  children: ReactNode
}

export function LoadingScreen({ label = 'Checking your SantaSync session...' }: { label?: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-parchment px-6 text-center text-cocoa">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-xmasred/25 border-t-xmasred" />
      <p className="mt-4 font-hand text-xl">{label}</p>
    </div>
  )
}

export default function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <LoadingScreen />
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />
  }

  return <>{children}</>
}
