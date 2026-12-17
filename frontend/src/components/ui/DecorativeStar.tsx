interface DoodleProps {
  className?: string
  color?: string
}

/** Chunky, slightly wonky 5-point star. */
export function DecorativeStar({ className = '', color = '#e8a24a' }: DoodleProps) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 40 40" className={`h-6 w-6 md:h-9 md:w-9 ${className}`}>
      <path
        d="M20 3.5l4.9 10.6 11.6 1.4-8.6 7.9 2.3 11.5L20 29.1l-10.2 5.8 2.3-11.5-8.6-7.9 11.6-1.4z"
        fill={color}
        stroke={color}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Three short hand-drawn "sparkle" dashes. Mirror with `-scale-x-100`. */
export function Burst({ className = '', color = '#c8302b' }: DoodleProps) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 60 60" className={`h-10 w-10 md:h-14 md:w-14 ${className}`}>
      <g stroke={color} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M8 10l16 7" />
        <path d="M5 30h19" />
        <path d="M8 52l16-9" />
      </g>
    </svg>
  )
}

export function Heart({ className = '', color = '#c8302b' }: DoodleProps) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 40 36" className={`h-5 w-5 md:h-7 md:w-7 ${className}`}>
      <path
        d="M20 32C8 23 4 17 4 11.5 4 7 7.5 4 11.5 4c3.4 0 6.4 2 8.5 5.5C22.100 6 25.100 4 28.500 4 32.500 4 36 7 36 11.500 36 17 32 23 20 32z"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Hand-drawn red underline swash used under headings. */
export function Underline({ className = '', color = '#c8302b' }: DoodleProps) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 260 14" preserveAspectRatio="none" className={`h-3 w-full ${className}`}>
      <path d="M3 9c40-6 80-7 130-5s85 2 124-1" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
