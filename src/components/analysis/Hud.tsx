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
  const st = Math.max(-100, Math.min(100, steer))
  return (
    <div className="hud-float">
      <div className="hf-top">
        <div className="hf-speed">
          <b>{Number.isFinite(speed) ? Math.round(speed) : '–'}</b>
          <span>km/h</span>
        </div>
        <div className="hf-gear">
          <b>{gearTxt}</b>
          <span>{t('Marcha')}</span>
        </div>
      </div>
      <div className="hf-rpm">
        <span className="hf-line">
          <b className={rpmF > 0.94 ? 'limit' : ''} style={{ width: `${rpmF * 100}%` }} />
        </span>
        <em className="mono">{Math.round(rpm)} rpm</em>
      </div>
      <div className="hf-row">
        <span>{t('Acel.')}</span>
        <span className="hf-line">
          <b className="throttle" style={{ width: `${thr}%` }} />
        </span>
        <em className="mono">{Math.round(thr)}</em>
      </div>
      <div className="hf-row">
        <span>{t('Freno')}</span>
        <span className="hf-line">
          <b className="brake" style={{ width: `${brk}%` }} />
        </span>
        <em className="mono">{Math.round(brk)}</em>
      </div>
      <div className="hf-row">
        <span>{t('Volante')}</span>
        <span className="hf-line steer">
          <b style={st < 0 ? { right: '50%', width: `${-st / 2}%` } : { left: '50%', width: `${st / 2}%` }} />
        </span>
        <em className="mono">{Math.round(st)}</em>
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
