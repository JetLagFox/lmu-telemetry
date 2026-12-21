import { useMemo, useState } from 'react'
import { useCursor } from '../../lib/cursor'
import { baseOf, channelInfo, displayUnit, GROUP_ORDER, surfaceName, wheelOf } from '../../lib/channels'
import { fmtDelta, fmtLap } from '../../lib/format'
import { t } from '../../lib/i18n'

export interface PanelTrace {
  label: string
  color: string
}

interface Props {
  keys: string[]
  units: Record<string, string>
  traces: PanelTrace[]
  /** valores (ya escalados para mostrar) de cada canal para cada traza en x */
  valuesAt: (x: number, keys: string[]) => Record<string, number[]>
  header: (x: number) => { label: string; value: string }[]
  onAddChart: (key: string) => void
  chartKeys: Set<string>
  /** oculta el HUD (cuando ya se muestra sobre el mapa) */
  hideHud?: boolean
  onClose?: () => void
  onReset?: () => void
}

const HUD_KEYS = ['Ground Speed', 'Gear', 'Engine RPM', 'Throttle Pos', 'Brake Pos', 'Steering Pos', 'G Force Lat', 'G Force Long', 'Delta', 'Time']

export default function DataPanel({ keys, units, traces, valuesAt, header, onAddChart, chartKeys, hideHud, onClose, onReset }: Props) {
  const { x } = useCursor()
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const allKeys = useMemo(() => [...new Set([...HUD_KEYS, ...keys])], [keys])
  const vals = useMemo(() => (x == null ? {} : valuesAt(x, allKeys)), [x, allKeys, valuesAt])

  const grouped = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const m = new Map<string, string[]>()
    for (const k of keys) {
      if (k === 'X' || k === 'Y' || k === 'Time') continue
      const info = channelInfo(k)
      if (f && !info.label.toLowerCase().includes(f) && !k.toLowerCase().includes(f)) continue
      m.set(info.group, [...(m.get(info.group) ?? []), k])
    }
    return [...m.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]))
  }, [keys, filter])

  const v0 = (k: string) => vals[k]?.[0]
  const fmt = (k: string, v: number | undefined) => {
    if (v == null || !Number.isFinite(v)) return '–'
    if (baseOf(k) === 'SurfaceTypes') return surfaceName(v)
    if (k === 'Gear') return v === 0 ? 'N' : v < 0 ? 'R' : String(v)
    return v.toFixed(channelInfo(k).decimals)
  }

  const throttle = v0('Throttle Pos') ?? 0
  const brake = v0('Brake Pos') ?? 0
  const steer = v0('Steering Pos') ?? 0
  const gLat = v0('G Force Lat') ?? 0
  const gLong = v0('G Force Long') ?? 0
  const head = x == null ? [] : header(x)

  return (
    <div className="data-panel panel">
      <div className="panel-title">
        <span>{t('Canales')}</span>
        <span className="faint small mono">{head.map((h) => `${h.label} ${h.value}`).join(' · ')}</span>
        {onReset && (
          <button className="ghost-icon" onClick={onReset} title={t('Volver a las gráficas por defecto')}>
            {t('Por defecto')}
          </button>
        )}
        {onClose && (
          <button className="icon-btn" onClick={onClose} title={t('Cerrar')}>
            ×
          </button>
        )}
      </div>
      {hideHud ? null : x == null ? (
        <div className="dp-empty dim">{t('Pasa el ratón por una gráfica, el mapa o la línea de tiempo.')}</div>
      ) : (
        <>
          <div className="hud">
            <div className="hud-speed">
              <span className="hud-big mono">{fmt('Ground Speed', v0('Ground Speed'))}</span>
              <span className="faint small">km/h</span>
            </div>
            <div className="hud-gear">
              <span className="hud-big mono">{fmt('Gear', v0('Gear'))}</span>
              <span className="faint small">{t('marcha')}</span>
            </div>
            <div className="hud-rpm">
              <span className="mono">{fmt('Engine RPM', v0('Engine RPM'))}</span>
              <span className="faint small">rpm</span>
            </div>
            <div className="hud-pedals">
              <div className="pedal">
                <div className="pedal-bar brake" style={{ height: `${Math.min(100, Math.max(0, brake))}%` }} />
              </div>
              <div className="pedal">
                <div className="pedal-bar throttle" style={{ height: `${Math.min(100, Math.max(0, throttle))}%` }} />
              </div>
            </div>
            <div className="hud-wheel" title={t('Volante {v}%', { v: steer.toFixed(1) })}>
              <svg viewBox="-20 -20 40 40" style={{ transform: `rotate(${steer * 2.7}deg)` }}>
                <circle r="16" fill="none" stroke="#fff" strokeWidth="3" />
                <path d="M-16 0h32M0 0v16" stroke="#fff" strokeWidth="3" />
                <rect x="-1.5" y="-19" width="3" height="5" fill="#ff1d43" />
              </svg>
            </div>
            <div className="hud-gg" title={`G lat ${gLat.toFixed(2)} · G long ${gLong.toFixed(2)}`}>
              <svg viewBox="-22 -22 44 44">
                <circle r="20" fill="none" stroke="rgba(255,255,255,.2)" />
                <circle r="10" fill="none" stroke="rgba(255,255,255,.12)" />
                <path d="M-20 0h40M0 -20v40" stroke="rgba(255,255,255,.12)" />
                <circle cx={Math.max(-20, Math.min(20, -gLat * 6.6))} cy={Math.max(-20, Math.min(20, gLong * 6.6))} r="3" fill="#ffc531" />
              </svg>
            </div>
          </div>
          {traces.length > 1 && (
            <div className="dp-traces">
              {traces.map((tr, i) => (
                <div key={i} className="dp-trace">
                  <span className="dot" style={{ background: tr.color }} />
                  <span className="ellipsis">{tr.label}</span>
                  <span className="mono">{fmtLap(vals['Time']?.[i])}</span>
                  {i > 0 && (
                    <span className={`mono ${(vals['Delta']?.[i] ?? 0) > 0 ? 'loss' : 'gain'}`}>{fmtDelta(vals['Delta']?.[i])}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className="dp-filter">
        <input type="search" placeholder={t('Buscar canal…  (clic en un canal: añadir/quitar gráfica)')} value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <div className="dp-list">
        {grouped.map(([g, ks]) => {
          const wheelBases = [...new Set(ks.filter((k) => wheelOf(k)).map(baseOf))]
          const singles = ks.filter((k) => !wheelOf(k))
          return (
            <div key={g} className="dp-group">
              <button className="dp-group-title" onClick={() => setCollapsed((c) => ({ ...c, [g]: !c[g] }))}>
                <span>{collapsed[g] ? '▸' : '▾'}</span> {g}
              </button>
              {!collapsed[g] && (
                <>
                  {singles.map((k) => (
                    <Row key={k} k={k} unit={displayUnit(k, units[k] ?? '').unit} values={vals[k]} traces={traces} fmt={fmt} onAdd={onAddChart} on={chartKeys.has(k)} />
                  ))}
                  {wheelBases.map((b) => (
                    <WheelRow key={b} base={b} unit={displayUnit(b + ' FL', units[b + ' FL'] ?? '').unit} vals={vals} traces={traces} fmt={fmt} onAdd={onAddChart} chartKeys={chartKeys} />
                  ))}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Row({
  k,
  unit,
  values,
  traces,
  fmt,
  onAdd,
  on,
}: {
  k: string
  unit: string
  values?: number[]
  traces: PanelTrace[]
  fmt: (k: string, v: number | undefined) => string
  onAdd: (k: string) => void
  on: boolean
}) {
  return (
    <div className={`dp-row ${on ? 'on' : ''}`} onClick={() => onAdd(k)} title={t('Clic para añadir/quitar gráfica')}>
      <span className="dp-label">{channelInfo(k).label}</span>
      <span className="dp-vals">
        {traces.map((tr, i) => (
          <span key={i} className="mono" style={{ color: traces.length > 1 ? tr.color : undefined }}>
            {fmt(k, values?.[i])}
          </span>
        ))}
      </span>
      <span className="dp-unit faint">{unit}</span>
    </div>
  )
}

function WheelRow({
  base,
  unit,
  vals,
  traces,
  fmt,
  onAdd,
  chartKeys,
}: {
  base: string
  unit: string
  vals: Record<string, number[]>
  traces: PanelTrace[]
  fmt: (k: string, v: number | undefined) => string
  onAdd: (k: string) => void
  chartKeys: Set<string>
  /** oculta el HUD (cuando ya se muestra sobre el mapa) */
  hideHud?: boolean
  onClose?: () => void
}) {
  const k = (w: string) => `${base} ${w}`
  const cell = (w: string) => (
    <span className={`wheel-cell mono ${chartKeys.has(k(w)) ? 'on' : ''}`} onClick={() => onAdd(k(w))} title={channelInfo(k(w)).label}>
      {fmt(k(w), vals[k(w)]?.[0])}
      {traces.length > 1 && <small style={{ color: traces[1].color }}>{fmt(k(w), vals[k(w)]?.[1])}</small>}
    </span>
  )
  return (
    <div className="dp-wheel">
      <span className="dp-label">{channelInfo(base).label}</span>
      <div className="wheel-grid">
        {cell('FL')}
        {cell('FR')}
        {cell('RL')}
        {cell('RR')}
      </div>
      <span className="dp-unit faint">{unit}</span>
    </div>
  )
}
