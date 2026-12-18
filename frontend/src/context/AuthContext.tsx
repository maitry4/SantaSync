import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, type OrganizationApplication, type User, type UserRole } from '../lib/api'
import { buildCognitoLogoutUrl } from '../lib/cognito'

const AUTH_MODE = import.meta.env.VITE_AUTH_MODE || 'dev'

interface AuthContextValue {
  user: User | null
  application: OrganizationApplication | null
  loading: boolean
  sessionMessage: string | null
  clearSessionMessage: () => void
  refreshMe: () => Promise<void>
  loginWithDev: (payload: { email: string; name: string; sub?: string }) => Promise<User>
  loginWithCognito: (token: string) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin'
    case 'organization':
      return '/organization/dashboard'
    case 'user':
    default:
      return '/dashboard'
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [application, setApplication] = useState<OrganizationApplication | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionMessage, setSessionMessage] = useState<string | null>(null)

  const refreshMe = useCallback(async () => {
    try {
      const data = await api.getMe()
      setUser(data.user)
      setApplication(data.organization_application)
    } catch (err) {
      setUser(null)
      setApplication(null)
      if (err instanceof ApiError && err.status === 401 && user !== null) {
        setSessionMessage('Your session expired. Please sign in again.')
      }
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void refreshMe()
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loginWithDev = useCallback(
    async (payload: { email: string; name: string; sub?: string }) => {
      const data = await api.devLogin(payload)
      setUser(data.user)
      setApplication(data.organization_application)
      setSessionMessage(null)
      return data.user
    },
    [],
  )

  const loginWithCognito = useCallback(async (token: string) => {
    const data = await api.createCognitoSession(token)
    setUser(data.user)
    setApplication(data.organization_application)
    setSessionMessage(null)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      setUser(null)
      setApplication(null)
      if (AUTH_MODE === 'cognito') {
        const cognitoLogoutUrl = buildCognitoLogoutUrl()
        if (cognitoLogoutUrl) {
          window.location.assign(cognitoLogoutUrl)
        }
      }
    }
  }, [])

  const clearSessionMessage = useCallback(() => {
    setSessionMessage(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        application,
        loading,
        sessionMessage,
        clearSessionMessage,
        refreshMe,
        loginWithDev,
        loginWithCognito,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
