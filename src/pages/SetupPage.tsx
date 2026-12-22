import { useEffect, useState } from 'react'
import { desktop, resetSyncIndex, startAutoSync, syncNow, type DesktopConfig } from '../lib/desktop'
import { Logo } from '../components/Header'
import { t } from '../lib/i18n'
import { checkForUpdate, useUpdate } from '../lib/updates'

/** Primera pantalla de la app de escritorio: dónde guarda el juego la telemetría y los logs. */
export default function SetupPage({ onDone, initial }: { onDone: () => void; initial?: DesktopConfig | null }) {
  const [cfg, setCfg] = useState<DesktopConfig>({ telemetryDir: initial?.telemetryDir ?? '', logDir: initial?.logDir ?? '' })
  const [found, setFound] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState('')
  const u = useUpdate()

  useEffect(() => {
    desktop?.getConfig().then(({ config, defaults, version }) => {
      setVersion(version)
      setFound(defaults.found)
      if (!config && !initial) setCfg({ telemetryDir: defaults.telemetryDir, logDir: defaults.logDir })
    })
  }, [initial])

  const pick = async (key: keyof DesktopConfig, title: string) => {
    const p = await desktop?.pickFolder(title, cfg[key])
    if (p) setCfg((c) => ({ ...c, [key]: p }))
  }

  const save = async () => {
    if (!desktop) return
    setSaving(true)
    setError(null)
    const r = await desktop.setConfig(cfg)
    setSaving(false)
    if (!r.ok) {
      setError(r.error === 'log' ? t('No se encuentra la carpeta de logs.') : t('No se encuentra la carpeta de telemetría.'))
      return
    }
    const changed = initial && (initial.telemetryDir !== cfg.telemetryDir || initial.logDir !== cfg.logDir)
    if (changed) resetSyncIndex()
    startAutoSync()
    syncNow({ initial: true })
    onDone()
  }

  return (
    <div className="setup">
      <div className="setup-card fade-up">
        <Logo size={30} />
        <h1>{initial ? t('Carpetas del juego') : t('Bienvenido')}</h1>
        <p className="dim">
          {t('Indica dónde guarda Le Mans Ultimate la telemetría y los logs. La app los vigila y carga cada sesión nueva automáticamente: no tienes que subir nada.')}
        </p>
        {found === true && !initial && <p className="setup-ok">✓ {t('Hemos encontrado la instalación del juego.')}</p>}
        {found === false && !initial && <p className="setup-warn">{t('No encontramos el juego en la ruta de Steam habitual. Elige las carpetas a mano.')}</p>}

        <label className="setup-field">
          <span>{t('Telemetría')}</span>
          <div>
            <input type="text" value={cfg.telemetryDir} onChange={(e) => setCfg({ ...cfg, telemetryDir: e.target.value })} spellCheck={false} />
            <button className="btn ghost sm" onClick={() => pick('telemetryDir', t('Carpeta Telemetry de Le Mans Ultimate'))}>
              {t('Elegir…')}
            </button>
          </div>
          <small>…\Le Mans Ultimate\UserData\Telemetry</small>
        </label>
        <label className="setup-field">
          <span>{t('Logs')}</span>
          <div>
            <input type="text" value={cfg.logDir} onChange={(e) => setCfg({ ...cfg, logDir: e.target.value })} spellCheck={false} />
            <button className="btn ghost sm" onClick={() => pick('logDir', t('Carpeta Log de Le Mans Ultimate'))}>
              {t('Elegir…')}
            </button>
          </div>
          <small>…\Le Mans Ultimate\UserData\Log · {t('opcional: añade contactos, penalizaciones y mensajes de carrera')}</small>
        </label>
        {error && <p className="setup-warn">{error}</p>}
        <div className="setup-actions">
          {initial && (
            <button className="btn ghost" onClick={onDone}>
              {t('Cancelar')}
            </button>
          )}
          <button className="btn red" onClick={save} disabled={saving || !cfg.telemetryDir}>
            {initial ? t('Guardar') : t('Empezar')}
          </button>
        </div>
        {initial && version && (
          <div className="setup-version">
            <span>
              LMU Telemetry <b className="mono">{version}</b>
              <span className="faint">
                {' · '}
                {u.state === 'checking'
                  ? t('Buscando actualizaciones…')
                  : u.state === 'none'
                    ? t('Tienes la última versión')
                    : u.state === 'downloading'
                      ? t('Descargando la versión {v}', { v: u.version ?? '' })
                      : u.state === 'ready' || u.state === 'available'
                        ? t('Nueva versión {v}', { v: u.version ?? '' })
                        : u.state === 'error'
                          ? t('No se pudo comprobar: {e}', { e: u.message ?? '' })
                          : ''}
              </span>
            </span>
            <button className="pop-link" disabled={u.state === 'checking' || u.state === 'downloading'} onClick={() => checkForUpdate()}>
              {t('Buscar actualizaciones')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
