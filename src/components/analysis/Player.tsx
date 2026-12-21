import { useEffect, useRef, useState } from 'react'
import { cursor } from '../../lib/cursor'
import { traceAt } from '../../lib/analysis'
import type { LapTrace } from '../../lib/types'
import Icon from '../ui/Icon'
import Popover from '../ui/Popover'
import { t } from '../../lib/i18n'

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 30]

/** Reproduce la telemetría en tiempo real (o acelerado) moviendo el cursor. */
export default function Player({ mode, main, t0, t1 }: { mode: 'lap' | 'session'; main: LapTrace | null; t0: number; t1: number }) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const st = useRef({ mode, main, t0, t1, speed })
  st.current = { mode, main, t0, t1, speed }

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * st.current.speed
      last = now
      const { mode, main, t0, t1 } = st.current
      const x = cursor.get().x
      if (mode === 'session') {
        let t = (x ?? t0) + dt
        if (t > t1) t = t0
        cursor.set(t, 'player')
      } else if (main) {
        const T = main.channels['Time']
        const e = (x == null ? 0 : traceAt(main, 'Time', x)) + dt
        if (e >= T[T.length - 1]) cursor.set(main.dist[0], 'player')
        else {
          let lo = 0,
            hi = T.length - 1
          while (lo < hi) {
            const mid = (lo + hi) >> 1
            if (T[mid] < e) lo = mid + 1
            else hi = mid
          }
          const i = Math.max(1, lo)
          const f = (e - T[i - 1]) / (T[i] - T[i - 1] || 1)
          cursor.set(main.dist[i - 1] + f * (main.dist[i] - main.dist[i - 1]), 'player')
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault()
        setPlaying((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="player">
      <button className={`play-btn ${playing ? 'on' : ''}`} onClick={() => setPlaying((p) => !p)} title={t('Reproducir / pausa (espacio)')}>
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
      <Popover side="top" triggerClass="speed-btn" title={t('Velocidad de reproducción')} className="speed-pop" trigger={() => <span className="mono">{speed}×</span>}>
        {(close) => (
          <>
            <div className="pop-label">{t('Velocidad')}</div>
            <div className="speed-grid">
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  className={sp === speed ? 'on' : ''}
                  onClick={() => {
                    setSpeed(sp)
                    close()
                  }}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </>
        )}
      </Popover>
    </div>
  )
}
