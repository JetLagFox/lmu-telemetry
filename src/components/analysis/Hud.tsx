import { useMemo } from 'react'
import { useCursor } from '../../lib/cursor'
import { fmtDelta } from '../../lib/format'
import { t } from '../../lib/i18n'

const KEYS = ['Ground Speed', 'Gear', 'Engine RPM', 'Throttle Pos', 'Brake Pos', 'Steering Pos', 'G Force Lat', 'G Force Long', 'Delta', 'Time']

interface Props {
  valuesAt: (x: number, keys: string[]) => Record<string, number[]>
  traces: { label: string; color: string }[]
  maxRpm?: number
}

/** Instrumentación flotante sobre el mapa con lo esencial en el cabezal. */
export default function Hud({ valuesAt, traces, maxRpm = 8000 }: Props) {
  const { x } = useCursor()
  const v = useMemo(() => (x == null ? null : valuesAt(x, KEYS)), [x, valuesAt])
  if (!v) return <div className="hud-float empty">{t('Haz clic en la telemetría o pulsa reproducir')}</div>
  const g = (k: string, i = 0) => v[k]?.[i]
  const speed = g('Ground Speed') ?? NaN
  const gear = g('Gear') ?? NaN
  const rpm = g('Engine RPM') ?? 0
  const thr = Math.max(0, Math.min(100, g('Throttle Pos') ?? 0))
  const brk = Math.max(0, Math.min(100, g('Brake Pos') ?? 0))
  const steer = g('Steering Pos') ?? 0
  const gLat = g('G Force Lat') ?? 0
  const gLong = g('G Force Long') ?? 0
  const rpmF = Math.min(1, rpm / maxRpm)
  const LIGHTS = 12
  return (
    <div className="hud-float">
      <div className="hf-lights">
        {Array.from({ length: LIGHTS }, (_, i) => {
          const lit = rpmF > 0.55 + (i / LIGHTS) * 0.42
          // sin brillos ni arcoíris: blancas y las últimas en rojo, como el corte
          const c = i < LIGHTS - 3 ? 'rgba(255,255,255,.85)' : '#ff1d43'
          return <i key={i} style={lit ? { background: c } : undefined} />
        })}
      </div>
      <div className="hf-main">
        <div className="hf-speed">
          <span className="hf-big">{Number.isFinite(speed) ? Math.round(speed) : '–'}</span>
          <span className="hf-lbl">km/h</span>
        </div>
        <div className="hf-gear">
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
      {traces.length > 1 && (() => {
        // la vuelta de referencia: una fila pequeña alineada con las columnas de arriba
        const tr = traces[1]
        const sp = g('Ground Speed', 1)
        const ge = g('Gear', 1)
        const th = Math.max(0, Math.min(100, g('Throttle Pos', 1) ?? 0))
        const br = Math.max(0, Math.min(100, g('Brake Pos', 1) ?? 0))
        const dv = sp != null && Number.isFinite(sp) && Number.isFinite(speed) ? sp - speed : null
        const dt = g('Delta', 1)
        return (
          <div className="hf-ref" title={tr.label}>
            <span className="hr-speed mono">
              <i style={{ borderColor: tr.color }} />
              {sp != null && Number.isFinite(sp) ? Math.round(sp) : '–'}
              {dv != null && Math.abs(dv) >= 1 && (
                <small className={dv > 0 ? 'loss' : 'gain'}>
                  {dv > 0 ? '+' : '−'}
                  {Math.abs(Math.round(dv))}
                </small>
              )}
            </span>
            <span className={`hr-gear mono ${ge != null && ge !== gear ? 'diff' : ''}`}>
              {ge == null || !Number.isFinite(ge) ? '–' : ge === 0 ? 'N' : ge < 0 ? 'R' : ge}
            </span>
            <span className="hf-pedals hr-pedals">
              <span className="hf-pedal">
                <span className="brake" style={{ height: `${br}%` }} />
              </span>
              <span className="hf-pedal">
                <span className="throttle" style={{ height: `${th}%` }} />
              </span>
            </span>
            <span className={`hr-delta mono ${(dt ?? 0) > 0 ? 'loss' : 'gain'}`}>{fmtDelta(dt)}</span>
          </div>
        )
      })()}
    </div>
  )
}
