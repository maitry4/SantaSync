import { useMemo } from 'react'

interface TornEdgeProps {
  /** Fill colour of the paper layer (should match the section it belongs to). */
  color: string
  /** Changes the shape of the tear so no two edges look identical. */
  seed?: number
  /** Soft shadow cast upwards onto the layer beneath. */
  shadow?: boolean
  className?: string
}

const W = 1200
const H = 40

function buildEdge(seed: number): string {
  let s = (seed * 9301 + 49297) % 233280
  const rand = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  const pts: string[] = []
  for (let x = 0; x <= W; x += 16) {
    const wave = Math.sin(x / 130 + seed) * H * 0.16 + Math.sin(x / 47 + seed * 2) * H * 0.07
    const y = H * 0.5 + wave + (rand() - 0.5) * H * 0.3
    pts.push(`${x} ${y.toFixed(1)}`)
  }
  return pts.join(' L')
}

/**
 * A torn-paper strip. Place it as the first child of a `relative` section:
 * it sits directly above the section's top edge and overlaps the layer above.
 */
export default function TornEdge({ color, seed = 1, shadow = true, className = '' }: TornEdgeProps) {
  const line = useMemo(() => buildEdge(seed), [seed])
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none absolute bottom-[calc(100%-1px)] left-0 h-5 w-full md:h-9 ${className}`}
      style={shadow ? { filter: 'drop-shadow(0 -3px 4px rgba(90, 50, 30, 0.28))' } : undefined}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
    >
      <path d={`M0 ${H + 2} L${line} L${W} ${H + 2} Z`} fill={color} />
      <path
        d={`M${line}`}
        fill="none"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
