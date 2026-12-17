import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { img } from '../../lib/assets'
import { useAuth } from '../../context/AuthContext'
import { DecorativeStar } from '../ui/DecorativeStar'
import TornEdge from '../ui/TornEdge'

interface DashboardLayoutProps {
  title: string
  subtitle?: string
  children: ReactNode
}

const ROLE_LABELS: Record<string, string> = {
  user: 'Normal User',
  organization: 'Organization',
  admin: 'Admin',
}

export default function DashboardLayout({ title, subtitle, children }: DashboardLayoutProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative min-h-svh bg-parchment text-cocoa flex flex-col">
      {/* Shared paper-rough SVG filter matching landing page cards */}
      <svg aria-hidden="true" focusable="false" width="0" height="0" className="absolute">
        <filter id="paper-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      {/* Top Navigation */}
      <header className="relative z-20 border-b border-cocoa/10 bg-cream/70 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-8 md:py-4">
          <Link to="/" aria-label="SantaSync home" className="block shrink-0">
            <img src={img('logo')} alt="SantaSync" className="h-auto w-28 md:w-40" />
          </Link>

          {user ? (
            <div className="flex flex-wrap items-center justify-end gap-3 md:gap-4">
              <div className="text-right leading-tight">
                <p className="font-display text-sm font-bold text-cocoa md:text-base">{user.name}</p>
                <p className="text-xs text-cocoa/75 md:text-sm">
                  {user.email} ·{' '}
                  <span className="inline-block rounded-full bg-gold/25 px-2 py-0.5 font-display text-xs font-bold text-cocoa">
                    {ROLE_LABELS[user.role] ?? user.role}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-full border-2 border-xmasred bg-cream px-4 py-1.5 font-display text-sm font-bold text-xmasred transition-colors hover:bg-xmasred hover:text-cream"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              to="/"
              className="rounded-full border-2 border-cocoa/20 bg-cream px-4 py-1.5 font-display text-sm font-bold text-cocoa transition-colors hover:border-xmasred hover:text-xmasred"
            >
              Back to Home
            </Link>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8 md:py-12">
        <DecorativeStar className="pointer-events-none absolute right-6 top-6 hidden opacity-80 md:block" />
        <div className="mb-8 md:mb-10">
          <h1 className="font-display text-3xl font-bold text-cocoa md:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 font-hand text-lg text-cocoa/80 md:text-xl">{subtitle}</p>}
        </div>
        {children}
      </main>

      {/* Subtle Red Torn-Paper Footer */}
      <footer className="relative mt-12 h-10 bg-xmasred md:h-12">
        <TornEdge color="#c8302b" seed={30} />
      </footer>
    </div>
  )
}
