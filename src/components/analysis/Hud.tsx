import { useMemo } from 'react'
import { useCursor } from '../../lib/cursor'
import { fmtDelta, fmtLap } from '../../lib/format'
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
  const rpmF = Math.min(1, rpm / maxRpm)
  const gearTxt = !Number.isFinite(gear) ? '–' : gear === 0 ? 'N' : gear < 0 ? 'R' : String(gear)
  return (
    <div className="hud-float hx">
      <div className="hx-rpm">
        <b className={rpmF > 0.94 ? 'limit' : ''} style={{ width: `${rpmF * 100}%` }} />
      </div>
      <div className="hx-main">
        <div className="hx-cell hx-speed">
          <b className="hx-num">{Number.isFinite(speed) ? Math.round(speed) : '–'}</b>
          <span>km/h</span>
        </div>
        <div className="hx-cell">
          <b className="hx-num gear">{gearTxt}</b>
          <span className="mono">{Math.round(rpm)} rpm</span>
        </div>
        <div className="hx-sep" />
        <div className="hx-cell" title={t('Freno {b}% · Acelerador {t}%', { b: Math.round(brk), t: Math.round(thr) })}>
          <div className="hx-pedals">
            <i>
              <b className="throttle" style={{ height: `${thr}%` }} />
            </i>
            <i>
              <b className="brake" style={{ height: `${brk}%` }} />
            </i>
          </div>
          <span>{t('Acel.')} · {t('Freno')}</span>
        </div>
        <div className="hx-cell">
          <svg className="hx-wheel" viewBox="-22 -22 44 44" style={{ transform: `rotate(${steer * 2.7}deg)` }} aria-hidden="true">
            <path d="M-18 -7 Q-18 -15 -10 -15 H10 Q18 -15 18 -7 V3 Q18 13 8 13 H-8 Q-18 13 -18 3 Z" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M-17 -1 H-6 M6 -1 H17 M0 4 V12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            <rect x="-7" y="-5" width="14" height="9" rx="3" fill="#fff" />
            <rect x="-1.6" y="-17" width="3.2" height="5" rx="1" fill="#ff1d43" />
          </svg>
          <span>{t('Volante')}</span>
        </div>
      </div>
      {traces.length > 1 && (
        <div className="hf-duel">
          <span />
          <span>{t('Vel.')}</span>
          <span>{t('Marcha')}</span>
          <span>{t('Acel.')}</span>
          <span>{t('Freno')}</span>
          <span>{t('Tiempo')}</span>
          {traces.slice(0, 2).map((tr, i) => {
            const sp = g('Ground Speed', i)
            const ge = g('Gear', i)
            const th = Math.max(0, Math.min(100, g('Throttle Pos', i) ?? 0))
            const br = Math.max(0, Math.min(100, g('Brake Pos', i) ?? 0))
            const dv = i === 1 && sp != null && speed != null ? sp - speed : null
            return [
              <i key={`c${i}`} className={i ? 'ref' : ''} style={{ background: tr.color }} />,
              <span key={`s${i}`} className="mono hd-num">
                {sp != null && Number.isFinite(sp) ? Math.round(sp) : '–'}
                {dv != null && Math.abs(dv) >= 1 && <small className={dv > 0 ? 'loss' : 'gain'}>{dv > 0 ? '+' : '−'}{Math.abs(Math.round(dv))}</small>}
              </span>,
              <span key={`g${i}`} className={`mono hd-num ${i === 1 && ge != null && ge !== gear ? 'diff' : ''}`}>
                {ge == null || !Number.isFinite(ge) ? '–' : ge === 0 ? 'N' : ge < 0 ? 'R' : ge}
              </span>,
              <span key={`t${i}`} className="hd-bar">
                <b className="throttle" style={{ width: `${th}%` }} />
              </span>,
              <span key={`b${i}`} className="hd-bar">
                <b className="brake" style={{ width: `${br}%` }} />
              </span>,
              <span key={`d${i}`} className="mono hd-time">
                {i === 0 ? ((g('Time', 0) ?? 0) > 0 ? fmtLap(g('Time', 0)) : '0:00.000') : <span className={(g('Delta', 1) ?? 0) > 0 ? 'loss' : 'gain'}>{fmtDelta(g('Delta', 1))}</span>}
              </span>,
            ]
          })}
        </div>
      )}
    </div>
  )
}
