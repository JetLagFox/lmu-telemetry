import { useMemo } from 'react'
import type { Lap, SessionSummary } from '../lib/types'
import { isTimedLap } from '../lib/analysis'
import { fmtDate, fmtLap, fmtSector, sessionTypeLabel } from '../lib/format'
import { t } from '../lib/i18n'
import TrackThumb from './TrackThumb'
import { carBrand, entryName } from '../lib/brands'

const carLabel = (car: string, cls: string) => {
  const b = carBrand(car, cls)
  return b ? `${b.brand} ${b.model}`.trim() : entryName(car) || t('Coche desconocido')
}

const CLASS_ORDER = ['HYPERCAR', 'HY', 'LMH', 'LMDH', 'LMP2', 'LMP3', 'GTE', 'LMGT3', 'GT3']
const classRank = (c: string) => {
  const i = CLASS_ORDER.indexOf(c.toUpperCase())
  return i < 0 ? 99 : i
}

interface Row {
  carClass: string
  best: { lap: Lap; session: SessionSummary }
  bestSectors: [number, number, number]
  laps: number
  sessions: number
}

/** Mejores tiempos históricos por circuito y clase, calculados con todas tus sesiones. */
export default function Records({ sessions }: { sessions: SessionSummary[] }) {
  const tracks = useMemo(() => {
    const m = new Map<string, Map<string, Row>>()
    for (const s of sessions) {
      const track = s.meta.layout || s.meta.track
      const cls = s.meta.carClass || '—'
      const timed = s.laps.filter(isTimedLap)
      if (!timed.length) continue
      const byClass = m.get(track) ?? new Map<string, Row>()
      m.set(track, byClass)
      let row = byClass.get(cls)
      for (const lap of timed) {
        if (!row) {
          row = { carClass: cls, best: { lap, session: s }, bestSectors: [Infinity, Infinity, Infinity], laps: 0, sessions: 0 }
          byClass.set(cls, row)
        }
        if (lap.time < row.best.lap.time) row.best = { lap, session: s }
        lap.sectors?.forEach((sv, i) => (row!.bestSectors[i] = Math.min(row!.bestSectors[i], sv)))
        row.laps++
      }
      if (row) row.sessions++
    }
    return [...m.entries()]
      .map(([track, byClass]) => ({ track, rows: [...byClass.values()].sort((a, b) => classRank(a.carClass) - classRank(b.carClass)) }))
      .sort((a, b) => a.track.localeCompare(b.track))
  }, [sessions])

  if (!tracks.length) return null

  return (
    <section className="records">
      <div className="section-head">
        <h2 className="outline-title">{t('Mejores tiempos')}</h2>
        <span className="faint small">{t('Récords personales por circuito y clase, con todas tus sesiones')}</span>
      </div>
      <div className="records-grid">
        {tracks.map(({ track, rows }, ti) => (
          <div key={track} className="record-card fade-up" style={{ animationDelay: `${Math.min(ti, 6) * 0.08}s` }}>
            <div className="rec-head">
              <TrackThumb layout={track} sessionId={rows[0]?.best.session.id} size={84} className="big" />
              <div>
                <h3>{track}</h3>
                <span className="faint small">{t('{n} vueltas en {s} sesiones', { n: rows.reduce((a, r) => a + r.laps, 0), s: rows.reduce((a, r) => a + r.sessions, 0) })}</span>
              </div>
            </div>
            <div className="rec-table">
              <div className="rec-row head">
                <span>{t('Clase')}</span>
                <span>{t('Mejor vuelta')}</span>
                <span>S1</span>
                <span>S2</span>
                <span>S3</span>
                <span>{t('Ideal')}</span>
                <span />
              </div>
              {rows.map((r) => {
                const ideal = r.bestSectors.every(Number.isFinite) ? r.bestSectors[0] + r.bestSectors[1] + r.bestSectors[2] : null
                const { lap, session } = r.best
                return (
                  <a
                    key={r.carClass}
                    className="rec-row"
                    href={`#/session/${session.id}/analysis/${lap.index}`}
                    title={`${session.meta.car || t('Coche desconocido')} · ${sessionTypeLabel(session.meta.sessionType)} · ${fmtDate(session.meta.recordingTime)} · ${t('{n} vueltas en {s} sesiones', { n: r.laps, s: r.sessions })}`}
                  >
                    <span className="rec-class">{r.carClass}</span>
                    <span className="rec-best">
                      <b className="mono">{fmtLap(lap.time)}</b>
                      <small>
                        {carLabel(session.meta.car, session.meta.carClass)} · {fmtDate(session.meta.recordingTime)}
                      </small>
                    </span>
                    {[0, 1, 2].map((k) => {
                      const sv = lap.sectors?.[k]
                      const isBest = sv != null && Math.abs(sv - r.bestSectors[k]) < 0.0005
                      return (
                        <span key={k} className={`mono rec-sec ${isBest ? 'pb' : ''}`}>
                          {sv != null ? fmtSector(sv) : '–'}
                        </span>
                      )
                    })}
                    <span className="mono rec-ideal">{ideal ? fmtLap(ideal) : '–'}</span>
                    <span className="rec-go">→</span>
                  </a>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
