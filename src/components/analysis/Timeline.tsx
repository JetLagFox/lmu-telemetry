import { useEffect, useRef } from 'react'
import { cursor } from '../../lib/cursor'
import type { Lap, LogEvent, OffTrack } from '../../lib/types'
import { fmtClock, fmtLap } from '../../lib/format'
import { t as tr } from '../../lib/i18n'

interface Props {
  t0: number
  t1: number
  laps: Lap[]
  bestIndex: number | null
  selected: number
  compared: Set<number>
  offTracks: OffTrack[]
  logEvents: { t: number; ev: LogEvent }[]
  /** tiempo de sesión del cursor actual (o null) */
  cursorTime: (x: number) => number | null
  onSeek: (t: number) => void
  onSelectLap: (index: number) => void
}

export default function Timeline({ t0, t1, laps, bestIndex, selected, compared, offTracks, logEvents, cursorTime, onSeek, onSelectLap }: Props) {
  const headRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const ctRef = useRef(cursorTime)
  ctRef.current = cursorTime
  const span = t1 - t0 || 1
  const pct = (t: number) => `${((t - t0) / span) * 100}%`

  useEffect(() => {
    const upd = () => {
      const x = cursor.get().x
      const t = x == null ? null : ctRef.current(x)
      if (headRef.current) {
        headRef.current.style.display = t == null ? 'none' : 'block'
        if (t != null) headRef.current.style.left = pct(t)
      }
      if (labelRef.current) labelRef.current.textContent = t == null ? '' : fmtClock(t - t0)
    }
    upd()
    return cursor.subscribe(upd)
  })

  const seekFromEvent = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = t0 + ((e.clientX - r.left) / r.width) * span
    onSeek(Math.max(t0, Math.min(t1, t)))
  }

  return (
    <div className="timeline">
      <div
        className="tl-track"
        onMouseDown={seekFromEvent}
        onMouseMove={(e) => {
          if (e.buttons === 1) seekFromEvent(e)
        }}
      >
        {laps.map((l) => {
          const cls = [
            'tl-lap',
            l.index === bestIndex ? 'best' : '',
            l.pitIn || l.pitOut ? 'pit' : '',
            !l.complete ? 'partial' : '',
            l.index === selected ? 'sel' : '',
            compared.has(l.index) ? 'cmp' : '',
          ].join(' ')
          return (
            <div
              key={l.index}
              className={cls}
              style={{ left: pct(l.start), width: `${((l.end - l.start) / span) * 100}%` }}
              title={[tr('Vuelta {n}', { n: l.number }), fmtLap(l.time), tr('doble clic para analizarla'), ...(l.pitIn ? [tr('entrada a boxes')] : []), ...(l.pitOut ? [tr('salida de boxes')] : [])].join(' · ')}
              onDoubleClick={(e) => {
                e.stopPropagation()
                onSelectLap(l.index)
              }}
            >
              <span>{l.number}</span>
            </div>
          )
        })}
        {offTracks.map((o, i) => (
          <div key={'o' + i} className="tl-mark off" style={{ left: pct(o.t) }} title={tr('Salida de pista ({s} s)', { s: o.duration.toFixed(1) })} />
        ))}
        {logEvents.map((e, i) => (
          <div key={'l' + i} className={`tl-mark log ${e.ev.kind}`} style={{ left: pct(e.t) }} title={e.ev.text} />
        ))}
        <div className="tl-cursor" ref={headRef} />
      </div>
      <span className="mono small tl-now" title={tr('Tiempo de sesión')}>
        <span ref={labelRef} />
        <span className="faint"> / {fmtClock(t1 - t0)}</span>
      </span>
    </div>
  )
}
