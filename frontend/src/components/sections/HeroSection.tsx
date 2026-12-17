import { Link } from 'react-router-dom'
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext'
import { img } from '../../lib/assets'
import { Burst } from '../ui/DecorativeStar'

/**
 * The tag text "Open your gift" is normally painted into hero.webp.
 * If your hero.webp has a blank tag, set this to true to overlay it as live text.
 */
const OVERLAY_TAG_TEXT = false

export default function HeroSection() {
  const { user } = useAuth()
  const authHref = user ? getDashboardPathForRole(user.role) : '/login'

  return (
    <section
      data-section="hero"
      aria-labelledby="hero-title"
      className="sticky top-0 z-0 h-[84svh] min-h-[460px] overflow-hidden bg-parchment md:h-svh"
    >
      <Link to="/" data-hero-brand className="absolute left-4 top-4 z-20 block md:left-8 md:top-6" aria-label="SantaSync home">
        <img src={img('logo')} alt="SantaSync" className="h-auto w-32 md:w-52" />
      </Link>

      <Link
        to={authHref}
        className="pill-btn absolute right-4 top-4 z-20 px-5 py-2 text-sm md:right-8 md:top-6 md:px-6 md:py-2.5 md:text-base"
      >
        {user ? 'Dashboard' : 'Sign in'}
      </Link>

      <Burst className="absolute right-4 top-20 z-10 hidden -scale-x-100 md:block" />

      <div data-hero-art className="absolute inset-0 flex items-center justify-center px-3 pb-8 pt-20 md:px-8 md:pt-24">
        <div className="relative flex max-h-full max-w-full justify-center">
          <img
            src={img('hero')}
            alt="A big red Christmas gift box with a ribbon bow and a tag that says Open your gift"
            className="max-h-[68svh] w-auto max-w-full object-contain md:max-h-[78svh]"
            fetchPriority="high"
          />
          {OVERLAY_TAG_TEXT && (
            <p
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[57%] -translate-x-1/2 -translate-y-1/2 -rotate-[8deg] text-center font-display text-[clamp(1.5rem,6vw,4.5rem)] font-bold leading-tight text-xmasred"
            >
              Open
              <br />
              your gift
            </p>
          )}
        </div>
      </div>

      <h1 id="hero-title" className="sr-only">
        SantaSync — Open your gift
      </h1>
    </section>
  )
}
