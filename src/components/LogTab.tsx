import { Fragment, useMemo, useState, type ReactNode } from 'react'
import type { LoadedSession, LogEvent } from '../lib/types'
import { fmtClock } from '../lib/format'
import { t } from '../lib/i18n'

/** Sustituye {clave} de un texto ya traducido por nodos JSX. */
function rich(s: string, parts: Record<string, ReactNode>) {
  return s.split(/(\{\w+\})/).map((p, i) => {
    const m = /^\{(\w+)\}$/.exec(p)
    return <Fragment key={i}>{m && m[1] in parts ? parts[m[1]] : p}</Fragment>
  })
}

const KIND_LABEL: Record<LogEvent['kind'], string> = {
  session: 'Sesión',
  contact: 'Contacto',
  penalty: 'Penalización',
  damage: 'Daño',
  sector: 'Mejor sector',
  chat: 'Chat',
  info: 'Info',
  pit: 'Boxes',
}

export default function LogTab({ session }: { session: LoadedSession }) {
  const log = session.log
  const [onlyMine, setOnlyMine] = useState(false)
  const [onlySession, setOnlySession] = useState(true)
  const [kinds, setKinds] = useState<Set<string>>(new Set(['session', 'contact', 'penalty', 'damage', 'sector']))

  const events = useMemo(() => {
    if (!log) return []
    return log.events.filter((e) => {
      if (!kinds.has(e.kind)) return false
      if (onlyMine && !e.self) return false
      if (onlySession && log.offset != null) {
        const t = e.t - log.offset
        if (t < session.t0 - 5 || t > session.t1 + 5) return false
      }
      return true
    })
  }, [log, kinds, onlyMine, onlySession, session])

  if (!log)
    return (
      <div className="dim">
        <p>{t('No has subido el log de esta sesión.')}</p>
        <p className="small">
          {rich(
            t(
              'Sube el fichero {file} de {dir} correspondiente al día en que corriste: se asocia automáticamente por fecha y hora y añade contactos, penalizaciones, daños y mejores sectores.',
            ),
            { file: <code>trace_*.txt</code>, dir: <code>UserData\Log</code> },
          )}
        </p>
      </div>
    )

  return (
    <div className="log-tab">
      <div className="stat-row">
        <div className="stat card">
          <span className="faint small">{t('Fichero')}</span>
          <span className="mono">{log.fileName}</span>
        </div>
        <div className="stat card">
          <span className="faint small">{t('Versión del juego')}</span>
          <span className="mono">{log.gameVersion ?? '–'}</span>
        </div>
        <div className="stat card">
          <span className="faint small">CPU</span>
          <span className="mono small">{log.cpu ?? '–'}</span>
        </div>
      </div>
      <div className="log-filters">
        {(Object.keys(KIND_LABEL) as LogEvent['kind'][]).map((k) => (
          <label key={k} className="chk">
            <input
              type="checkbox"
              checked={kinds.has(k)}
              onChange={() =>
                setKinds((s) => {
                  const n = new Set(s)
                  if (n.has(k)) n.delete(k)
                  else n.add(k)
                  return n
                })
              }
            />
            {t(KIND_LABEL[k])}
          </label>
        ))}
        <label className="chk">
          <input type="checkbox" checked={onlyMine} onChange={() => setOnlyMine((v) => !v)} /> {t('Solo los míos')}
        </label>
        <label className="chk">
          <input type="checkbox" checked={onlySession} onChange={() => setOnlySession((v) => !v)} /> {t('Solo durante esta grabación')}
        </label>
      </div>
      <div className="panel">
        <table className="grid">
          <thead>
            <tr>
              <th>{t('Tiempo sesión')}</th>
              <th>{t('Tipo')}</th>
              <th>{t('Evento')}</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e, i) => (
              <tr key={i} className={e.self ? 'sel' : ''}>
                <td className="mono faint">{log.offset != null ? fmtClock(e.t - log.offset - session.t0) : fmtClock(e.t)}</td>
                <td>
                  <span className={`tag ${e.kind === 'penalty' ? 'red' : e.kind === 'contact' || e.kind === 'damage' ? 'orange' : e.kind === 'sector' ? 'purple' : ''}`}>
                    {t(KIND_LABEL[e.kind])}
                  </span>
                </td>
                <td>{e.text}</td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr>
                <td colSpan={3} className="dim">
                  {t('Sin eventos con estos filtros.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="faint small">{t('El tiempo se calcula a partir de la hora de grabación y el nombre del log, puede desviarse uno o dos segundos.')}</p>
    </div>
  )
}
