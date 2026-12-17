import { useRef, type ReactNode } from 'react'
import { useScrollAnimations } from '../../hooks/useScrollAnimations'

interface ScrollExperienceProps {
  children: ReactNode
}

/** Wraps the page: owns the scroll choreography and shared SVG filters. */
export default function ScrollExperience({ children }: ScrollExperienceProps) {
  const rootRef = useRef<HTMLElement>(null)
  useScrollAnimations(rootRef)

  return (
    <>
      {/* Shared "hand-cut paper" wobble used by cards */}
      <svg aria-hidden="true" focusable="false" width="0" height="0" className="absolute">
        <filter id="paper-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <main ref={rootRef} className="relative">
        {children}
      </main>
    </>
  )
}
