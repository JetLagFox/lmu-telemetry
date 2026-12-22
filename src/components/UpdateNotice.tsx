import { useState } from 'react'
import { desktop } from '../lib/desktop'
import { useUpdate } from '../lib/updates'
import { t } from '../lib/i18n'

/** Aviso de versión nueva (solo escritorio): se ve mientras se descarga y cuando está lista. */
export default function UpdateNotice() {
  const u = useUpdate()
  const [hidden, setHidden] = useState<string | null>(null)

  if (u.state === 'downloading')
    return (
      <div className="update-notice slim">
        <span className="un-dot busy" />
        <div>
          <b>{t('Descargando la versión {v}', { v: u.version ?? '' })}</b>
          <span className="un-bar">
            <i style={{ width: `${u.percent ?? 0}%` }} />
          </span>
        </div>
        <span className="mono faint">{u.percent ?? 0}%</span>
      </div>
    )

  if ((u.state !== 'ready' && u.state !== 'available') || hidden === `${u.state}:${u.version}`) return null
  return (
    <div className="update-notice">
      <span className="un-dot" />
      <div>
        <b>{t('Nueva versión {v}', { v: u.version ?? '' })}</b>
        <small className="faint">
          {u.state === 'ready' ? t('Descargada. Se instala al reiniciar la app.') : t('Disponible para descargar.')}
        </small>
      </div>
      {u.state === 'ready' ? (
        <button className="btn red sm" onClick={() => desktop?.installUpdate?.()}>
          {t('Reiniciar y actualizar')}
        </button>
      ) : (
        <button className="btn red sm" onClick={() => u.url && desktop?.openExternal(u.url)}>
          {t('Descargar')}
        </button>
      )}
      <button className="un-x" onClick={() => setHidden(`${u.state}:${u.version}`)} title={t('Más tarde')}>
        ×
      </button>
    </div>
  )
}
