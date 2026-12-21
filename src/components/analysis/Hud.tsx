import { useMemo } from 'react'
import { useCursor } from '../../lib/cursor'
import { fmtDelta, fmtLap } from '../../lib/format'
import { t } from '../../lib/i18n'

const KEYS = ['Ground Speed', 'Gear', 'Engine RPM', 'Throttle Pos', 'Brake Pos', 'Steering Pos', 'G Force Lat', 'G Force Long', 'Delta', 'Time']
const LIGHTS = 12

interface Props {
  valuesAt: (x: number, keys: string[]) => Record<string, number[]>
  traces: { label: string; color: string }[]
  maxRpm?: number
}

/**
 * Instrumentación flotante sobre el mapa. Al comparar, cada vuelta tiene exactamente
 * el mismo bloque (uno debajo del otro) para poder compararlas columna a columna.
 */
export default function Hud({ valuesAt, traces, maxRpm = 8000 }: Props) {
  const { x } = useCursor()
  const v = useMemo(() => (x == null ? null : valuesAt(x, KEYS)), [x, valuesAt])
  if (!v) return <div className="hud-float empty">{t('Haz clic en la telemetría o pulsa reproducir')}</div>
  const duel = traces.length > 1
  const rows = duel ? [0, 1] : [0]
  const mainGear = v['Gear']?.[0]

  return (
    <div className={`hud-float ${duel ? 'duel' : ''}`}>
      {rows.map((i) => {
        const g = (k: string) => v[k]?.[i]
        const speed = g('Ground Speed') ?? NaN
        const gear = g('Gear') ?? NaN
        const rpm = g('Engine RPM') ?? 0
        const thr = Math.max(0, Math.min(100, g('Throttle Pos') ?? 0))
        const brk = Math.max(0, Math.min(100, g('Brake Pos') ?? 0))
        const steer = g('Steering Pos') ?? 0
        const gLat = g('G Force Lat') ?? 0
        const gLong = g('G Force Long') ?? 0
        const rpmF = Math.min(1, rpm / maxRpm)
        const tr = traces[i]
        const delta = g('Delta')
        return (
          <div key={i} className={`hf-block ${i ? 'ref' : ''}`}>
            {duel && (
              <div className="hf-who">
                <i className={i ? 'ref' : ''} style={i ? { borderColor: tr.color } : { background: tr.color }} />
                <span>{i ? tr.label.split(' · ')[0] : t('Tú')}</span>
                <em className={`mono ${i ? ((delta ?? 0) > 0 ? 'loss' : 'gain') : ''}`}>
                  {i ? fmtDelta(delta) : (g('Time') ?? 0) > 0 ? fmtLap(g('Time')) : '0:00.000'}
                </em>
              </div>
            )}
            <div className="hf-lights">
              {Array.from({ length: LIGHTS }, (_, k) => {
                const lit = rpmF > 0.55 + (k / LIGHTS) * 0.42
                // sin brillos ni arcoíris: blancas y las últimas en rojo, como el corte
                const c = k < LIGHTS - 3 ? 'rgba(255,255,255,.85)' : '#ff1d43'
                return <i key={k} style={lit ? { background: c } : undefined} />
              })}
            </div>
            <div className="hf-main">
              <div className="hf-speed">
                <span className="hf-big">{Number.isFinite(speed) ? Math.round(speed) : '–'}</span>
                <span className="hf-lbl">km/h</span>
              </div>
              <div className={`hf-gear ${i && gear !== mainGear ? 'diff' : ''}`}>
                <span>{!Number.isFinite(gear) ? '–' : gear === 0 ? 'N' : gear < 0 ? 'R' : gear}</span>
                <span className="hf-lbl">{Math.round(rpm)} rpm</span>
              </div>
              <div className="hf-pedals" title={t('Freno {b}% · Acelerador {t}%', { b: Math.round(brk), t: Math.round(thr) })}>
                <div className="hf-pedal">
                  <div className="brake" style={{ height: `${brk}%` }} />
                </div>
                <div className="hf-pedal">
                  <div className="throttle" style={{ height: `${thr}%` }} />
                </div>
              </div>
              <svg className="hf-wheel" viewBox="-20 -20 40 40" style={{ transform: `rotate(${steer * 2.7}deg)` }}>
                <circle r="15" fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="2.5" />
                <path d="M-15 1h30M0 1v14" stroke="rgba(255,255,255,.85)" strokeWidth="2.5" />
                <rect x="-1.25" y="-17.5" width="2.5" height="5" rx="1" fill="#ff1d43" />
              </svg>
              <svg className="hf-gg" viewBox="-22 -22 44 44" aria-label={t('Fuerzas G')}>
                <circle r="20" fill="none" stroke="rgba(255,255,255,.18)" />
                <circle r="10" fill="none" stroke="rgba(255,255,255,.1)" />
                <circle cx={Math.max(-20, Math.min(20, -gLat * 6.6))} cy={Math.max(-20, Math.min(20, gLong * 6.6))} r="3.2" fill="#fff" />
              </svg>
            </div>
          </div>
        )
      })}
    </div>
  )
}
