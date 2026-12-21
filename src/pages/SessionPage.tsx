import { useEffect, useState } from 'react'
import TrackThumb from '../components/TrackThumb'
import { BrandBadge, TYPE_CLASS } from '../components/analysis/CompareDialog'
import { getSession, getSessionData } from '../lib/db'
import { bestLapIndex, detectLaps, detectOffTracks, estimateTrackLength } from '../lib/analysis'
import type { LoadedSession } from '../lib/types'
import { fmtDate, fmtLap, sessionTypeLabel } from '../lib/format'
import AnalysisView from '../components/analysis/AnalysisView'
import LapsTab from '../components/LapsTab'
import SetupTab from '../components/SetupTab'
import LogTab from '../components/LogTab'
import { navigate } from '../App'
import { Logo } from '../components/Header'
import { t } from '../lib/i18n'

const TABS = [
  { id: 'laps', label: 'Tiempos' },
  { id: 'analysis', label: 'Telemetría' },
  { id: 'setup', label: 'Setup' },
  { id: 'log', label: 'Eventos' },
]

const cache = new Map<string, LoadedSession>()

export async function loadSession(id: string): Promise<LoadedSession | null> {
  const c = cache.get(id)
  if (c) return c
  const [s, d] = await Promise.all([getSession(id), getSessionData(id)])
  if (!s || !d) return null
  // Recalcula el análisis al abrir: así las mejoras del algoritmo llegan sin volver a importar
  const input = { channels: d.channels, events: d.events, t0: s.t0, t1: s.t1, sessionType: s.meta.sessionType }
  const offTracks = detectOffTracks(input)
  const laps = detectLaps(input, offTracks)
  const loaded: LoadedSession = {
    ...s,
    offTracks,
    laps,
    bestLapIndex: bestLapIndex(laps),
    trackLength: estimateTrackLength(input, laps),
    channels: d.channels,
    events: d.events,
  }
  cache.set(id, loaded)
  // Mantén como mucho 3 sesiones en memoria
  while (cache.size > 3) cache.delete(cache.keys().next().value!)
  return loaded
}

export function invalidateSession(id: string) {
  cache.delete(id)
}

export default function SessionPage({ id, tab = 'laps', lap }: { id: string; tab?: string; lap?: number }) {
  const [session, setSession] = useState<LoadedSession | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    loadSession(id).then((s) => alive && setSession(s))
    return () => {
      alive = false
    }
  }, [id])

  if (session === undefined) return <div className="center-msg display">{t('Cargando sesión…')}</div>
  if (session === null)
    return (
      <div className="center-msg">
        <p>{t('No se encontró la sesión.')}</p>
        <a className="btn red" href="#/">
          {t('Volver')}
        </a>
      </div>
    )

  const best = session.bestLapIndex != null ? session.laps[session.bestLapIndex] : null
  const m = session.meta

  return (
    <div className={`session-page ${tab === 'analysis' ? 'full' : ''}`}>
      {tab !== 'analysis' && (
      <header className="sbar">
        <a href="#/" className="sbar-home" title={t('Mis sesiones')}>
          <Logo size={18} />
        </a>
        <TrackThumb layout={m.layout || m.track} sessionId={id} size={44} />
        <div className="sbar-title">
          <h1>{m.layout || m.track}</h1>
          <span className="sbar-meta">
            <span className={`type-tag ${TYPE_CLASS[m.sessionType] ?? ''}`}>{sessionTypeLabel(m.sessionType)}</span>
            {m.carClass && <span className="tag">{m.carClass}</span>}
            <BrandBadge car={m.car} carClass={m.carClass} />
            <span>{fmtDate(m.recordingTime)}</span>
          </span>
        </div>
        <nav className="sbar-tabs">
          {TABS.map((tb) => (
            <button key={tb.id} className={tab === tb.id ? 'on' : ''} onClick={() => navigate(`/session/${id}/${tb.id}`)}>
              {t(tb.label)}
            </button>
          ))}
        </nav>
        <button className="btn red sbar-go" onClick={() => navigate(`/session/${id}/analysis${best ? `/${best.index}` : ''}`)}>
          {t('Ver telemetría')} →
        </button>
        <div className="sbar-best" title={`${m.car || t('Coche desconocido')} · ${m.driver} · ${m.weather}`}>
          <span className="lbl">{t('Mejor vuelta')}</span>
          <span className="mono">{fmtLap(best?.time)}</span>
        </div>
      </header>
      )}
      <div className="tab-body" key={tab}>
        {tab === 'analysis' && <AnalysisView session={session} initialLap={lap} />}
        {tab === 'laps' && <LapsTab session={session} />}
        {tab === 'setup' && <SetupTab session={session} />}
        {tab === 'log' && <LogTab session={session} />}
      </div>
    </div>
  )
}
