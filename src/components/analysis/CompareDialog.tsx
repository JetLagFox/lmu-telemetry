import { useEffect, useState } from 'react'
import type { LoadedSession, SessionSummary, SharedLap } from '../../lib/types'
import { deleteRef, listSessions, saveRef } from '../../lib/db'
import { isTimedLap } from '../../lib/analysis'
import { fmtDate, fmtLap, sessionTypeLabel } from '../../lib/format'
import { decodeSharedLap } from '../../lib/share'
import { communityEnabled, downloadCommunityLap, listCommunityLaps, type CommunityLap } from '../../lib/community'
import { t } from '../../lib/i18n'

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
    listSessions().then((all) => setOthers(all.filter((s) => s.id !== session.id && sameTrack(s.meta.track, s.meta.layout))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id])

  useEffect(() => {
    if (tab !== 'community' || !communityEnabled || community) return
    listCommunityLaps({ track: session.meta.track, layout: session.meta.layout })
      .then(setCommunity)
      .catch((e) => setErr(e.message))
  }, [tab, community, session.meta.track, session.meta.layout])

  const has = (key: string) => existing.some((e) => e.key === key)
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
          {t('Circuito:')} <b>{session.meta.layout || session.meta.track}</b>. {t('Solo se pueden comparar vueltas del mismo trazado.')}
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
              {others.length === 0 && <p className="dim">{t('No tienes otras sesiones en este circuito.')}</p>}
              {others.map((s) => (
                <div key={s.id} className="cmp-session">
                  <div className="cmp-session-head">
                    <span className="tag red">{sessionTypeLabel(s.meta.sessionType)}</span>
                    <b>{s.meta.car || s.meta.carClass}</b>
                    <span className="faint small">{fmtDate(s.meta.recordingTime)}</span>
                  </div>
                  <div className="lap-chips">
                    {s.laps
                      .filter(isTimedLap)
                      .sort((a, b) => a.time - b.time)
                      .map((l) => {
                        const key = `lap:${s.id}:${l.index}`
                        return (
                          <button
                            key={l.index}
                            className={`lap-chip mono ${l.index === s.bestLapIndex ? 'best' : ''}`}
                            disabled={has(key)}
                            onClick={() => onAdd({ key, kind: 'lap', sessionId: s.id, lapIndex: l.index })}
                          >
                            {t('V{n}', { n: l.number })} {fmtLap(l.time)}
                          </button>
                        )
                      })}
                  </div>
                </div>
              ))}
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
