import { useEffect, useState } from 'react'
import type { LoadedSession, SessionSummary, SharedLap } from '../../lib/types'
import { deleteRef, listSessions, saveRef } from '../../lib/db'
import { isTimedLap } from '../../lib/analysis'
import { fmtDate, fmtLap, sessionTypeLabel } from '../../lib/format'
import { decodeSharedLap } from '../../lib/share'
import { communityEnabled, downloadCommunityLap, listCommunityLaps, type CommunityLap } from '../../lib/community'
import { t } from '../../lib/i18n'
import { carBrand, entryName } from '../../lib/brands'
import { BRAND_LOGOS } from '../../lib/brandLogos'
import LapRows from './LapRows'

export type CompareItem = { key: string; kind: 'lap'; sessionId: string; lapIndex: number } | { key: string; kind: 'ref'; refId: string }

interface Props {
  session: LoadedSession
  refs: SharedLap[]
  existing: CompareItem[]
  onRefsChanged: () => void
  onAdd: (item: CompareItem) => void
  onClose: () => void
}

export default function CompareDialog({ session, refs, existing, onRefsChanged, onAdd, onClose }: Props) {
  const [tab, setTab] = useState<'mine' | 'files' | 'community'>('mine')
  const [others, setOthers] = useState<SessionSummary[]>([])
  const [community, setCommunity] = useState<CommunityLap[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const sameTrack = (t: string, l: string) => t === session.meta.track && (l || t) === (session.meta.layout || session.meta.track)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    listSessions().then((all) =>
      setOthers(
        all
          .filter((s) => s.id !== session.id && sameTrack(s.meta.track, s.meta.layout) && s.meta.carClass === session.meta.carClass)
          .sort((a, b) => b.meta.recordingTime.localeCompare(a.meta.recordingTime)),
      ),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id])

  useEffect(() => {
    if (tab !== 'community' || !communityEnabled || community) return
    listCommunityLaps({ track: session.meta.track, layout: session.meta.layout })
      .then(setCommunity)
      .catch((e) => setErr(e.message))
  }, [tab, community, session.meta.track, session.meta.layout])

  const has = (key: string) => existing.some((e) => e.key === key)
  // los mejores sectores de todas las vueltas listadas (y de esta sesión) salen en morado;
  // la diferencia se mide contra tu mejor vuelta en esta sesión
  const timed = [...others, session].flatMap((s) => s.laps.filter(isTimedLap))
  const bestSectors = [0, 1, 2].map((k) => Math.min(...timed.map((l) => l.sectors?.[k] ?? Infinity)))
  const refTime = session.bestLapIndex != null ? session.laps[session.bestLapIndex]?.time : undefined
  const trackRefs = refs.filter((r) => sameTrack(r.track, r.layout))
  const otherRefs = refs.filter((r) => !sameTrack(r.track, r.layout))

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{t('Añadir comparación')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('Cerrar')}>
            ×
          </button>
        </div>
        <p className="dim small" style={{ margin: '0 20px 12px' }}>
          {t('Circuito:')} <b>{session.meta.layout || session.meta.track}</b> · {t('Categoría:')} <b>{session.meta.carClass}</b>. {t('Los mejores sectores salen en morado; la diferencia es contra tu mejor vuelta de esta sesión.')}
        </p>
        <div className="tabs small-tabs">
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>
            {t('Mis otras sesiones ({n})', { n: others.length })}
          </button>
          <button className={tab === 'files' ? 'on' : ''} onClick={() => setTab('files')}>
            {t('Archivos .lmulap ({n})', { n: trackRefs.length })}
          </button>
          <button className={tab === 'community' ? 'on' : ''} onClick={() => setTab('community')}>
            {t('Comunidad')}
          </button>
        </div>
        <div className="modal-body">
          {err && <div className="result ko">{err}</div>}
          {tab === 'mine' && (
            <>
              {others.length === 0 && <p className="dim">{t('No tienes otras sesiones de {cls} en este circuito.', { cls: session.meta.carClass })}</p>}
              {others.map((s) => {
                // vueltas con tiempo; si la sesión no tiene ninguna completa (p. ej. solo vueltas de salida
                // o la grabación se cortó), se muestran igualmente las que tengan tiempo
                const withTime = s.laps.filter((l) => l.time > 0)
                const full = withTime.filter((l) => l.complete && !l.firstLap)
                const laps = full.length ? full : withTime
                return (
                  <div key={s.id} className="cmp-session">
                    <SessionHead s={s} />
                    {!laps.length ? (
                      <p className="faint small">{t('Esta sesión no tiene vueltas con tiempo.')}</p>
                    ) : (
                    <LapRows
                      laps={laps}
                      bestIndex={s.bestLapIndex}
                      bestTime={refTime}
                      bestSectors={bestSectors}
                      bestLabel={false}
                      isOn={(l) => has(`lap:${s.id}:${l.index}`)}
                      onPick={(l) => onAdd({ key: `lap:${s.id}:${l.index}`, kind: 'lap', sessionId: s.id, lapIndex: l.index })}
                    />
                    )}
                  </div>
                )
              })}
            </>
          )}
          {tab === 'files' && (
            <>
              <label className="btn ghost sm" style={{ marginBottom: 12 }}>
                {t('Importar .lmulap')}
                <input
                  type="file"
                  accept=".lmulap"
                  multiple
                  hidden
                  onChange={async (e) => {
                    setErr(null)
                    for (const f of [...(e.target.files ?? [])]) {
                      try {
                        await saveRef(decodeSharedLap(await f.arrayBuffer()))
                      } catch (er) {
                        setErr(`${f.name}: ${(er as Error).message}`)
                      }
                    }
                    e.target.value = ''
                    onRefsChanged()
                  }}
                />
              </label>
              <p className="faint small">{t('Otros pilotos pueden exportar una vuelta desde su análisis («Exportar vuelta») y enviártela.')}</p>
              {trackRefs.length === 0 && <p className="dim">{t('No hay vueltas importadas para este circuito.')}</p>}
              {trackRefs.map((r) => (
                <RefRow key={r.id} r={r} added={has(`ref:${r.id}`)} onAdd={() => onAdd({ key: `ref:${r.id}`, kind: 'ref', refId: r.id })} onDelete={async () => {
                  await deleteRef(r.id)
                  onRefsChanged()
                }} />
              ))}
              {otherRefs.length > 0 && <p className="faint small">{t('{n} vuelta(s) importadas de otros circuitos.', { n: otherRefs.length })}</p>}
            </>
          )}
          {tab === 'community' && (
            <>
              {!communityEnabled && (
                <div className="dim">
                  <p>{t('La comunidad no está activada en esta instalación (falta configurar Supabase). Mientras tanto podéis compartir vueltas con archivos .lmulap.')}</p>
                </div>
              )}
              {communityEnabled && !community && !err && <p className="dim">{t('Cargando…')}</p>}
              {community && community.length === 0 && <p className="dim">{t('Nadie ha publicado aún vueltas en este circuito. ¡Sé el primero!')}</p>}
              {community && community.length > 0 && (
                <table className="grid">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{t('Piloto')}</th>
                      <th>{t('Coche')}</th>
                      <th className="num">{t('Tiempo')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {community.map((c, i) => {
                      const key = `ref:community-${c.id}`
                      return (
                        <tr key={c.id}>
                          <td className="faint">{i + 1}</td>
                          <td>{c.driver}</td>
                          <td className="dim">
                            {c.car} <span className="tag">{c.car_class}</span>
                          </td>
                          <td className="num">{fmtLap(c.lap_time)}</td>
                          <td>
                            <button
                              className="btn sm red"
                              disabled={has(key) || loading === c.id}
                              onClick={async () => {
                                setLoading(c.id)
                                try {
                                  const lap = await downloadCommunityLap(c)
                                  await saveRef(lap)
                                  onRefsChanged()
                                  onAdd({ key, kind: 'ref', refId: lap.id })
                                } catch (e) {
                                  setErr((e as Error).message)
                                } finally {
                                  setLoading(null)
                                }
                              }}
                            >
                              {loading === c.id ? '…' : t('Comparar')}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export const TYPE_CLASS: Record<string, string> = { Race: 'race', Qualifying: 'quali', Practice: 'practice', Warmup: 'practice', 'Test Day': 'practice' }

/** Colores claros: el logo va oscuro para que se lea. */
function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b > 150
}

export function BrandBadge({ car, carClass }: { car: string; carClass: string }) {
  const b = carBrand(car, carClass)
  if (!b) return null
  return (
    <span className={`brand-badge ${isLight(b.color) ? 'light' : ''}`} style={{ ['--brand' as string]: b.color }}>
      <i>
        {BRAND_LOGOS[b.brand] ? (
          <svg viewBox={BRAND_LOGOS[b.brand].vb ?? '0 0 24 24'} aria-hidden="true">
            <path d={BRAND_LOGOS[b.brand].d} />
          </svg>
        ) : (
          b.brand.slice(0, 1)
        )}
      </i>
      {b.brand}
    </span>
  )
}

function SessionHead({ s }: { s: SessionSummary }) {
  const b = carBrand(s.meta.car, s.meta.carClass)
  const best = s.bestLapIndex != null ? s.laps[s.bestLapIndex] : null
  return (
    <div className="cmp-session-head">
      <span className={`type-tag ${TYPE_CLASS[s.meta.sessionType] ?? ''}`}>{sessionTypeLabel(s.meta.sessionType)}</span>
      <BrandBadge car={s.meta.car} carClass={s.meta.carClass} />
      <span className="cmp-car">
        {b?.model && <b>{b.model}</b>}
        <span className="faint">{entryName(s.meta.car) || s.meta.carClass}</span>
      </span>
      <span className="cmp-meta">
        <span className="faint small">{fmtDate(s.meta.recordingTime)}</span>
        {best && <span className="mono pb-time">{fmtLap(best.time)}</span>}
      </span>
    </div>
  )
}

function RefRow({ r, added, onAdd, onDelete }: { r: SharedLap; added: boolean; onAdd: () => void; onDelete: () => void }) {
  return (
    <div className="ref-row">
      <div>
        <b>{r.driver}</b> <span className="mono">{fmtLap(r.lapTime)}</span>
        <div className="faint small">
          {r.car} · {r.carClass} · {sessionTypeLabel(r.sessionType)} · {fmtDate(r.recordedAt)}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="btn sm red" disabled={added} onClick={onAdd}>
          {t('Comparar')}
        </button>
        <button className="icon-btn" title={t('Eliminar')} onClick={onDelete}>
          ×
        </button>
      </div>
    </div>
  )
}
