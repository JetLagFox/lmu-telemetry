import { useTrackShape } from '../lib/trackShape'

/** Circuito visto desde arriba: trazo fino con la meta marcada. */
export default function TrackThumb({ layout, sessionId, size = 56, className = '' }: { layout: string; sessionId?: string; size?: number; className?: string }) {
  const shape = useTrackShape(layout, sessionId)
  const pad = 6
  if (!shape)
    return <span className={`track-thumb empty ${className}`} style={{ width: size, height: size }} aria-hidden />
  const d = 'M' + shape.pts.map(([x, y]) => `${x} ${y}`).join('L') + 'Z'
  const [fx, fy] = shape.pts[0]
  return (
    <svg
      className={`track-thumb ${className}`}
      width={size}
      height={size}
      viewBox={`${-pad + (shape.w - 100) / 2} ${-pad + (shape.h - 100) / 2} ${100 + pad * 2} ${100 + pad * 2}`}
      aria-hidden
    >
      <path d={d} className="tt-line" vectorEffect="non-scaling-stroke" />
      <circle cx={fx} cy={fy} r={4} className="tt-start" />
    </svg>
  )
}
