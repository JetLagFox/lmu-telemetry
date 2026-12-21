import { useEffect, useState } from 'react'
import { desktop, type UpdateState } from '../lib/desktop'
import { t } from '../lib/i18n'

/** Aviso de versión nueva (solo escritorio). La instalada se descarga sola; la portable enlaza a la descarga. */
export default function UpdateNotice() {
  const [u, setU] = useState<UpdateState>({ state: 'idle' })
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    desktop?.getUpdate?.().then(setU)
    return desktop?.onUpdate?.((s) => {
      setU(s)
      setHidden(false)
    })
  }, [])

  if (hidden || (u.state !== 'ready' && u.state !== 'available')) return null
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
      <button className="un-x" onClick={() => setHidden(true)} title={t('Más tarde')}>
        ×
      </button>
    </div>
  )
}
