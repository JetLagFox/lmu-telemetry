import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { syncStore } from '../lib/desktop'
import { Logo } from './Header'
import { t } from '../lib/i18n'

/**
 * Carga de sesiones bien visible: a pantalla completa en la primera carga
 * (al abrir la app o tras elegir carpetas) y como aviso grande abajo en las siguientes.
 */
export default function SyncOverlay() {
  const s = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  const [toast, setToast] = useState<string | null>(null)
  // la pantalla de carga se mantiene un momento mínimo: si no, en un PC rápido es un parpadeo
  const [hold, setHold] = useState(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    if (!s.initial) return
    setHold(true)
    // el temporizador no depende de que la carga siga activa: si termina antes, igualmente se quita
    clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => setHold(false), 1500)
  }, [s.initial])
  useEffect(() => () => clearTimeout(holdTimer.current), [])

  // al terminar una importación en segundo plano, aviso de lo que ha entrado
  useEffect(() => {
    if (s.running || !s.lastImported.length) return
    const n = s.lastImported.filter((r) => r.sessionId).length
    if (!n) return
    setToast(n === 1 ? t('Nueva sesión cargada') : t('{n} sesiones nuevas cargadas', { n }))
    const id = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(id)
  }, [s.running, s.lastImported])

  const pct = s.total ? Math.round(((s.done + 0.5) / s.total) * 100) : 0
  const file = s.current?.split(' · ')[0]
  const step = s.current?.split(' · ').slice(1).join(' · ')

  if ((s.initial && (s.running || s.total === 0)) || hold)
    return (
      <div className="sync-overlay">
        <div className="so-card">
          <Logo size={34} />
          <h2 className="outline-title">{t('Cargando')}</h2>
          <p className="so-lead">
            {s.total
              ? t('Importando tus sesiones de Le Mans Ultimate · {n} de {total}', { n: Math.min(s.done + 1, s.total), total: s.total })
              : t('Buscando sesiones en tus carpetas…')}
          </p>
          <div className="so-bar">
            <b style={{ width: s.total ? `${pct}%` : '30%' }} className={s.total ? '' : 'indet'} />
          </div>
          {file && (
            <p className="so-file mono">
              {file}
              {step && <span className="faint"> · {step}</span>}
            </p>
          )}
          <p className="faint small">{t('La primera vez puede tardar un poco si tienes muchas sesiones. Después, cada sesión nueva se carga sola.')}</p>
        </div>
      </div>
    )

  if (s.running)
    return (
      <div className="sync-toast">
        <span className="st-spin" />
        <span>
          <b>{t('Cargando sesión nueva…')}</b>
          {file && <small className="mono faint">{file}</small>}
        </span>
        <span className="mono">
          {Math.min(s.done + 1, s.total)}/{s.total}
        </span>
      </div>
    )

  if (toast)
    return (
      <div className="sync-toast done">
        <span className="st-ok">✓</span>
        <b>{toast}</b>
      </div>
    )
  return null
}
