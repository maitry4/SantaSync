import { Link } from 'react-router-dom'

interface GiftCardProps {
  image: string
  imageAlt: string
  title: string
  ctaLabel: string
  href: string
  /** Small tilt (deg) so the pair feels hand-placed. */
  tilt?: number
  /** Varies the irregular outline. */
  variant?: 'a' | 'b'
}

const RADII = {
  a: '34px 26px 38px 28px / 28px 36px 26px 38px',
  b: '28px 38px 26px 34px / 36px 26px 38px 28px',
}

export default function GiftCard({ image, imageAlt, title, ctaLabel, href, tilt = 0, variant = 'a' }: GiftCardProps) {
  return (
    <article
      data-reveal="up"
      className="relative flex h-full flex-col items-center px-6 pb-8 pt-8 text-center md:px-9 md:pb-10 md:pt-10"
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {/* paper layer: wobbled outline + soft shadow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cream"
        style={{
          borderRadius: RADII[variant],
          filter: 'url(#paper-rough) drop-shadow(0 8px 12px rgba(90,50,30,0.22))',
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.6)',
        }}
      />
      <div className="relative flex w-full flex-1 flex-col items-center">
        <div className="flex h-36 w-full items-end justify-center sm:h-44 md:h-52">
          <img src={image} alt={imageAlt} loading="lazy" className="max-h-full w-auto max-w-full object-contain" />
        </div>
        <h3 className="mt-5 max-w-[17rem] font-hand text-xl font-normal leading-snug text-cocoa md:text-2xl">{title}</h3>
        <Link to={href} className="pill-btn mt-auto">
          {ctaLabel}
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  )
}
