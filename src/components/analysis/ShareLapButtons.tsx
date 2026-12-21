import { useState } from 'react'
import type { LapTrace, LoadedSession } from '../../lib/types'
import { downloadSharedLap, traceToShared } from '../../lib/share'
import { communityEnabled, publishLap } from '../../lib/community'
import { t } from '../../lib/i18n'

export default function ShareLapButtons({ session, trace }: { session: LoadedSession; trace: LapTrace }) {
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'error'>('idle')
  const [msg, setMsg] = useState('')
  const lap = trace.lapIndex != null ? session.laps[trace.lapIndex] : null
  const own = trace.sessionId === session.id
  if (!own || !lap) return null
  const canPublish = lap.complete && !lap.pitIn && !lap.pitOut

  return (
    <div className="share-box">
      <button className="btn sm ghost" onClick={() => downloadSharedLap(traceToShared(trace, session))}>
        {t('Exportar vuelta (.lmulap)')}
      </button>
      {communityEnabled && (
        <button
          className="btn sm"
          disabled={!canPublish || state === 'busy' || state === 'ok'}
          title={canPublish ? t('Publica esta vuelta para que otros se comparen contigo') : t('Solo vueltas completas sin paso por boxes')}
          onClick={async () => {
            const name = prompt(t('Nombre público con el que se mostrará la vuelta:'), session.meta.driver)
            if (!name) return
            setState('busy')
            try {
              await publishLap(traceToShared(trace, session, name.trim()))
              setState('ok')
              setMsg(t('¡Vuelta publicada!'))
            } catch (e) {
              setState('error')
              setMsg((e as Error).message)
            }
          }}
        >
          {state === 'busy' ? t('Publicando…') : t('Publicar en comunidad')}
        </button>
      )}
      {msg && <span className={`small ${state === 'error' ? 'loss' : 'gain'}`}>{msg}</span>}
    </div>
  )
}
