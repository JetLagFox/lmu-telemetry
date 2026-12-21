import { useEffect, useRef } from 'react'
import { cursor } from '../../lib/cursor'
import { traceAt } from '../../lib/analysis'
import { fmtLap } from '../../lib/format'
import type { LapTrace } from '../../lib/types'

function findIndex(arr: ArrayLike<number>, v: number) {
  let lo = 0,
    hi = arr.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arr[mid] < v) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Barra de progreso de la vuelta (como la de un vídeo): tiempo de vuelta, sectores y arrastre. */
export default function LapScrubber({ main }: { main: LapTrace }) {
  const fillRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const T = main.channels['Time']
  const total = T[T.length - 1] || main.lapTime

  useEffect(() => {
    const upd = () => {
      const x = cursor.get().x
      const tr = x == null ? 0 : traceAt(main, 'Time', x)
      const t = Number.isFinite(tr) ? tr : 0
      const f = Math.max(0, Math.min(1, t / total)) * 100
      if (fillRef.current) fillRef.current.style.width = `${f}%`
      if (knobRef.current) knobRef.current.style.left = `${f}%`
      if (timeRef.current) timeRef.current.textContent = t > 0 ? fmtLap(t) : '0:00.000'
    }
    upd()
    return cursor.subscribe(upd)
  }, [main, total])

  const seek = (clientX: number) => {
    const r = barRef.current!.getBoundingClientRect()
    const t = Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * total
    cursor.set(main.dist[findIndex(T, t)], 'scrubber')
  }

  const sectorMarks = main.sectors ? [main.sectors[0], main.sectors[0] + main.sectors[1]] : []

  return (
    <div className="scrubber">
      <div
        className="scrub-bar"
        ref={barRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          seek(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) seek(e.clientX)
        }}
      >
        <div className="scrub-rail">
          <div className="scrub-fill" ref={fillRef} />
          {sectorMarks.map((t, i) => (
            <i key={i} className="scrub-sector" style={{ left: `${(t / total) * 100}%` }} />
          ))}
        </div>
        <div className="scrub-knob" ref={knobRef} />
      </div>
      <span className="scrub-time mono">
        <span ref={timeRef}>0:00.000</span>
        <span className="faint"> / {fmtLap(main.lapTime)}</span>
      </span>
    </div>
  )
}
