import { useSyncExternalStore } from 'react'
import { syncNow, syncStore } from '../lib/desktop'
import { t } from '../lib/i18n'

/** Estado de la sincronización con las carpetas del juego (solo escritorio). */
export default function SyncBadge() {
  const s = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  const label = s.running
    ? t('Importando {n}/{total}', { n: Math.min(s.done + 1, s.total), total: s.total })
    : s.waiting
      ? t('Esperando a que termine la sesión')
      : t('Sincronizado')
  return (
    <button
      className={`sync-badge ${s.running ? 'busy' : ''}`}
      onClick={() => syncNow()}
      title={s.current ?? t('Las sesiones nuevas se cargan solas. Pulsa para comprobar ahora.')}
    >
      <i />
      {label}
    </button>
  )
}
