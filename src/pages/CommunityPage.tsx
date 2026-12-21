import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { communityEnabled, deleteCommunityLap, downloadCommunityLap, listCommunityLaps, myUserId, type CommunityLap } from '../lib/community'
import { listRefs, saveRef } from '../lib/db'
import { fmtDate, fmtLap, sessionTypeLabel } from '../lib/format'
import type { SharedLap } from '../lib/types'
import { t } from '../lib/i18n'

/** Sustituye {clave} de un texto ya traducido por nodos JSX (negritas, código…). */
function rich(s: string, parts: Record<string, ReactNode>) {
  return s.split(/(\{\w+\})/).map((p, i) => {
    const m = /^\{(\w+)\}$/.exec(p)
    return <Fragment key={i}>{m && m[1] in parts ? parts[m[1]] : p}</Fragment>
  })
}

export default function CommunityPage() {
  const [laps, setLaps] = useState<CommunityLap[] | null>(null)
  const [refs, setRefs] = useState<SharedLap[]>([])
  const [track, setTrack] = useState('')
  const [cls, setCls] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [me, setMe] = useState<string | null>(null)
  const [saved, setSaved] = useState<Set<string>>(new Set())

  useEffect(() => {
    listRefs().then(setRefs)
    if (!communityEnabled) return
    myUserId().then(setMe)
    listCommunityLaps({})
      .then(setLaps)
      .catch((e) => setErr(e.message))
  }, [])

  const tracks = useMemo(() => [...new Set([...(laps ?? []).map((l) => l.track), ...refs.map((r) => r.track)])].sort(), [laps, refs])
  const classes = useMemo(() => [...new Set((laps ?? []).map((l) => l.car_class ?? '').filter(Boolean))].sort(), [laps])
  const filtered = (laps ?? []).filter((l) => (!track || l.track === track) && (!cls || l.car_class === cls))

  return (
    <div className="community">
      <h1 style={{ fontSize: 44, marginBottom: 8 }}>{t('Comunidad')}</h1>
      <p className="dim" style={{ maxWidth: 720 }}>
        {t('Compara tus vueltas con las de otros pilotos. Solo se comparten vueltas sueltas (telemetría remuestreada), nunca tus ficheros completos ni tus logs.')}
      </p>

      {!communityEnabled && (
        <div className="card" style={{ padding: 20, margin: '20px 0' }}>
          <h3 style={{ marginBottom: 8 }}>{t('Modo local')}</h3>
          <p className="dim small">
            {rich(
              t(
                'Esta instalación no tiene configurado el servidor de comunidad (Supabase, plan gratuito; ver README). Aun así puedes compartir vueltas: en el análisis pulsa {export} y envía el fichero; quien lo reciba lo arrastra a la página principal o lo importa desde {import}.',
              ),
              { export: <b>{t('Exportar vuelta (.lmulap)')}</b>, import: <b>{t('Comparación → Añadir → Archivos .lmulap')}</b> },
            )}
          </p>
        </div>
      )}

      {communityEnabled && (
        <>
          <div style={{ display: 'flex', gap: 12, margin: '20px 0' }}>
            <select value={track} onChange={(e) => setTrack(e.target.value)}>
              <option value="">{t('Todos los circuitos')}</option>
              {tracks.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">{t('Todas las clases')}</option>
              {classes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          {err && <div className="result ko">{err}</div>}
          {!laps && !err && <p className="dim">{t('Cargando…')}</p>}
          {laps && (
            <div className="panel">
              <table className="grid">
                <thead>
                  <tr>
                    <th>{t('Circuito')}</th>
                    <th>{t('Piloto')}</th>
                    <th>{t('Coche')}</th>
                    <th>{t('Sesión')}</th>
                    <th className="num">{t('Tiempo')}</th>
                    <th>{t('Publicada')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => (
                    <tr key={l.id}>
                      <td>{l.layout || l.track}</td>
                      <td>{l.driver}</td>
                      <td className="dim">
                        {l.car} {l.car_class && <span className="tag">{l.car_class}</span>}
                      </td>
                      <td className="dim">{sessionTypeLabel(l.session_type ?? '')}</td>
                      <td className="num">{fmtLap(l.lap_time)}</td>
                      <td className="faint small">{fmtDate(l.created_at)}</td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn sm red"
                          disabled={saved.has(l.id)}
                          onClick={async () => {
                            try {
                              await saveRef(await downloadCommunityLap(l))
                              setSaved((s) => new Set(s).add(l.id))
                            } catch (e) {
                              setErr((e as Error).message)
                            }
                          }}
                        >
                          {saved.has(l.id) ? t('Guardada') : t('Guardar como referencia')}
                        </button>
                        {me === l.owner && (
                          <button
                            className="btn sm ghost"
                            onClick={async () => {
                              if (!confirm(t('¿Retirar esta vuelta de la comunidad?'))) return
                              await deleteCommunityLap(l)
                              setLaps((ls) => (ls ?? []).filter((x) => x.id !== l.id))
                            }}
                          >
                            {t('Retirar')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="dim">
                        {t('Aún no hay vueltas publicadas.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h2 style={{ margin: '32px 0 12px' }}>{t('Mis referencias guardadas')}</h2>
      {refs.length === 0 && <p className="dim">{t('No tienes vueltas de referencia guardadas.')}</p>}
      <div className="session-grid">
        {refs.map((r) => (
          <div key={r.id} className="session-card">
            <div className="sc-top">
              <span className="tag red">{r.carClass}</span>
            </div>
            <div className="sc-car">{r.layout || r.track}</div>
            <div className="sc-best">
              <span className="faint small">{r.driver}</span>
              <span className="mono big">{fmtLap(r.lapTime)}</span>
            </div>
            <div className="sc-foot faint small">
              <span>{r.car}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
