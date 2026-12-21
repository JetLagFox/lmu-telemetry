import { useEffect, useRef } from 'react'
import uPlot from 'uplot'
import { cursor, xRange } from '../../lib/cursor'
import { channelInfo, displayUnit } from '../../lib/channels'
import { t } from '../../lib/i18n'

export interface SeriesData {
  label: string
  color: string
  data: ArrayLike<number>
  dash?: boolean
  width?: number
}

export interface ChartDef {
  id: string
  keys: string[]
  title: string
  unit: string
  height: number
  series: SeriesData[]
  step?: boolean
  range?: [number, number]
  zeroLine?: boolean
  /** color del canal (título y escala) */
  color?: string
}

interface Props {
  x: Float64Array
  xKind: 'dist' | 'time'
  charts: ChartDef[]
  markers?: ChartMarker[]
  onRemove?: (id: string) => void
  onMove?: (id: string, dir: -1 | 1) => void
}

function clean(a: ArrayLike<number>): ArrayLike<number | null> {
  let hasNaN = false
  for (let i = 0; i < a.length; i++)
    if (!Number.isFinite(a[i])) {
      hasNaN = true
      break
    }
  if (!hasNaN) return a
  const out = new Array<number | null>(a.length)
  for (let i = 0; i < a.length; i++) out[i] = Number.isFinite(a[i]) ? a[i] : null
  return out
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1, 7), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Degradado suave bajo la curva principal. */
function areaFill(color: string) {
  return (u: uPlot) => {
    const g = u.ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height)
    g.addColorStop(0, hexA(color, 0.24))
    g.addColorStop(1, hexA(color, 0))
    return g
  }
}

export interface ChartMarker {
  x: number
  label: string
  /** 'corner': marca discreta de curva (T1, T2…) */
  kind?: 'corner'
  major?: boolean
}

function fmtX(kind: 'dist' | 'time', v: number) {
  if (kind === 'dist') return v >= 1000 ? `${(v / 1000).toFixed(2)} km` : `${Math.round(v)} m`
  const m = Math.floor(v / 60)
  const s = Math.floor(v % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function Charts({ x, xKind, charts, markers, onRemove, onMove }: Props) {
  return (
    <div className="charts">
      {charts.map((c, i) => (
        <Chart
          key={c.id}
          x={x}
          xKind={xKind}
          def={c}
          showAxis={i === charts.length - 1}
          showLabels={i === 0}
          markers={markers}
          onRemove={onRemove}
          onMove={onMove}
        />
      ))}
    </div>
  )
}

function Chart({
  x,
  xKind,
  def,
  showAxis,
  showLabels,
  markers,
  onRemove,
  onMove,
}: {
  showLabels?: boolean
  x: Float64Array
  xKind: 'dist' | 'time'
  def: ChartDef
  showAxis: boolean
  markers?: ChartMarker[]
  onRemove?: (id: string) => void
  onMove?: (id: string, dir: -1 | 1) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const plotRef = useRef<uPlot | null>(null)
  const valuesRef = useRef<HTMLDivElement>(null)
  const markersRef = useRef(markers)
  markersRef.current = markers
  const showLabelsRef = useRef(showLabels)
  showLabelsRef.current = showLabels
  const defRef = useRef(def)
  defRef.current = def

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const myId = 'chart:' + def.id
    const data: uPlot.AlignedData = [x as unknown as number[], ...def.series.map((s) => clean(s.data) as number[])]
    let headFn: (() => void) | null = null
    const opts: uPlot.Options = {
      width: el.clientWidth,
      height: el.clientHeight || def.height,
      padding: [8, 4, 0, 16],
      legend: { show: false },
      cursor: {
        // sin selección por arrastre: arrastrar mueve el cabezal, la rueda hace zoom
        drag: { x: false, y: false, setScale: false },
        points: { show: false },
        y: false,
      },
      scales: {
        x: { time: false },
        y: def.range ? { range: [def.range[0] - (def.range[1] - def.range[0]) * 0.08, def.range[1] + (def.range[1] - def.range[0]) * 0.08] } : { range: (_u, mn, mx) => (mn === mx ? [mn - 1, mx + 1] : [mn - (mx - mn) * 0.05, mx + (mx - mn) * 0.05]) },
      },
      axes: [
        {
          show: showAxis,
          stroke: 'rgba(255,255,255,0.38)',
          grid: { stroke: 'rgba(255,255,255,0.035)', width: 1 },
          ticks: { show: false },
          values: (_u, vals) => vals.map((v) => fmtX(xKind, v)),
          size: showAxis ? 24 : 0,
          font: '500 10px Inter',
        },
        {
          // escala discreta a la derecha, en el color del canal
          side: 1,
          stroke: def.color ? hexA(def.color, 0.55) : 'rgba(255,255,255,0.4)',
          grid: { stroke: 'rgba(255,255,255,0.045)', width: 1 },
          ticks: { show: false },
          splits: (_u, _i, mn, mx) => (def.range ? [def.range[0], def.range[1]] : [mn + (mx - mn) * 0.14, mx - (mx - mn) * 0.14]),
          values: (_u, vals) => vals.map((v) => (Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v).toString() : Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1))),
          size: 34,
          gap: 4,
          font: '500 9px "JetBrains Mono", monospace',
        },
      ],
      series: [
        {},
        ...def.series.map((s, i) => ({
          stroke: s.color,
          width: s.width ?? (i === 0 ? 1.6 : 1.3),
          fill: i === 0 && def.zeroLine && def.series.length === 1 ? 'rgba(255,77,94,0.16)' : i === 0 && !def.zeroLine && s.color.startsWith('#') ? areaFill(s.color) : undefined,
          fillTo: def.zeroLine ? 0 : undefined,
          dash: s.dash ? [2, 3] : undefined,
          paths: def.step ? uPlot.paths.stepped!({ align: 1 }) : undefined,
          points: { show: false },
        })),
      ],
      hooks: {
        setScale: [() => headFn?.()],
        drawClear: [
          (u) => {
            // ceros y marcadores (sectores)
            const ctx = u.ctx
            ctx.save()
            if (defRef.current.zeroLine) {
              const y0 = u.valToPos(0, 'y', true)
              ctx.strokeStyle = 'rgba(255,255,255,0.35)'
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(u.bbox.left, y0)
              ctx.lineTo(u.bbox.left + u.bbox.width, y0)
              ctx.stroke()
            }
            for (const m of markersRef.current ?? []) {
              const px = u.valToPos(m.x, 'x', true)
              if (px < u.bbox.left || px > u.bbox.left + u.bbox.width) continue
              const dpr = devicePixelRatio || 1
              if (m.kind === 'corner') {
                // curva: línea muy tenue y número arriba (solo en la primera gráfica)
                ctx.strokeStyle = m.major ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)'
                ctx.lineWidth = dpr
                ctx.beginPath()
                ctx.moveTo(px, u.bbox.top)
                ctx.lineTo(px, u.bbox.top + u.bbox.height)
                ctx.stroke()
                if (showLabelsRef.current) {
                  ctx.font = `700 ${9 * dpr}px Inter, sans-serif`
                  ctx.fillStyle = m.major ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.4)'
                  ctx.textAlign = 'center'
                  ctx.textBaseline = 'top'
                  ctx.fillText(m.label, px, u.bbox.top + 18 * dpr)
                  ctx.textAlign = 'start'
                }
                continue
              }
              // franja suave + línea nítida: el sector se lee sin tapar las curvas
              ctx.fillStyle = 'rgba(255,197,49,0.07)'
              ctx.fillRect(px - 3 * dpr, u.bbox.top, 6 * dpr, u.bbox.height)
              ctx.strokeStyle = 'rgba(255,197,49,0.75)'
              ctx.lineWidth = 1.25 * dpr
              ctx.setLineDash([4 * dpr, 3 * dpr])
              ctx.beginPath()
              ctx.moveTo(px, u.bbox.top)
              ctx.lineTo(px, u.bbox.top + u.bbox.height)
              ctx.stroke()
              ctx.setLineDash([])
              if (showLabelsRef.current && m.label) {
                ctx.font = `700 ${10 * dpr}px Inter, sans-serif`
                const w = ctx.measureText(m.label).width + 8 * dpr
                const h = 15 * dpr
                ctx.fillStyle = '#ffc531'
                ctx.beginPath()
                ctx.roundRect(px + 3 * dpr, u.bbox.top, w, h, 3 * dpr)
                ctx.fill()
                ctx.fillStyle = '#0a0e2e'
                ctx.textBaseline = 'middle'
                ctx.fillText(m.label, px + 7 * dpr, u.bbox.top + h / 2 + 0.5 * dpr)
              }
            }
            ctx.restore()
          },
        ],
      },
    }
    const u = new uPlot(opts, data, el)
    plotRef.current = u
    const r = xRange.get()
    if (r) u.setScale('x', { min: r[0], max: r[1] })

    // cabezal (posición seleccionada): línea roja fija; el hover solo muestra una guía tenue
    const head = document.createElement('div')
    head.className = 'playhead'
    u.over.appendChild(head)
    function placeHead() {
      const st = cursor.get()
      if (st.x == null) {
        head.style.display = 'none'
        return
      }
      const left = u.valToPos(st.x, 'x')
      head.style.display = left < 0 || left > u.over.clientWidth ? 'none' : 'block'
      head.style.transform = `translateX(${left}px)`
    }

    headFn = placeHead

    const syncCursor = () => {
      const st = cursor.get()
      placeHead()
      if (st.x == null) return
      // valores en el cabezal al lado del título
      const vEl = valuesRef.current
      if (vEl) {
        const xs = x
        let lo = 0,
          hi = xs.length - 1
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (xs[mid] < st.x) lo = mid + 1
          else hi = mid
        }
        const d = defRef.current
        const info = channelInfo(d.keys[0] ?? '')
        const dec = d.keys[0] === 'Delta' ? 3 : info.decimals
        vEl.innerHTML = d.series
          .map((s) => {
            const v = s.data[lo]
            return `<span style="color:${s.color}">${Number.isFinite(v) ? v.toFixed(dec) : '–'}</span>`
          })
          .join('')
      }
    }
    const unsubC = cursor.subscribe(syncCursor)
    const xmin = x[0],
      xmax = x[x.length - 1]
    const unsubR = xRange.subscribe(() => {
      const r = xRange.get() ?? [xmin, xmax]
      if (u.scales.x.min !== r[0] || u.scales.x.max !== r[1]) u.setScale('x', { min: r[0], max: r[1] })
    })

    // clic o arrastre: mueve el cabezal (y con él el mapa)
    const valAt = (clientX: number) => {
      const rect = u.over.getBoundingClientRect()
      return Math.max(xmin, Math.min(xmax, u.posToVal(clientX - rect.left, 'x')))
    }
    let scrubbing = false
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      scrubbing = true
      cursor.set(valAt(e.clientX), myId)
    }
    const onMove = (e: MouseEvent) => {
      if (scrubbing) cursor.set(valAt(e.clientX), myId)
    }
    const onUp = () => {
      scrubbing = false
    }
    // rueda: zoom centrado en el ratón · Mayús+rueda o desplazamiento horizontal: mover
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const mn = u.scales.x.min!,
        mx = u.scales.x.max!
      const w = mx - mn
      const fullW = xmax - xmin
      let nmn: number, nw: number
      const horizontal = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)
      if (horizontal) {
        const rect = u.over.getBoundingClientRect()
        const d = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
        nw = w
        nmn = mn + (d / rect.width) * w
      } else {
        const at = valAt(e.clientX)
        const minW = Math.max(fullW / 4000, xKind === 'dist' ? 15 : 0.5)
        nw = Math.max(minW, Math.min(fullW, w * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.002))))
        nmn = at - ((at - mn) / w) * nw
      }
      nmn = Math.max(xmin, Math.min(xmax - nw, nmn))
      xRange.set(nw >= fullW - 1e-9 ? null : [nmn, nmn + nw])
    }
    u.over.addEventListener('mousedown', onDown)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    u.over.addEventListener('wheel', onWheel, { passive: false })
    u.over.addEventListener('dblclick', () => xRange.set(null))
    syncCursor()

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) u.setSize({ width: el.clientWidth, height: el.clientHeight })
    })
    ro.observe(el)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      unsubC()
      unsubR()
      ro.disconnect()
      u.destroy()
      plotRef.current = null
    }
  }, [x, def, xKind, showAxis])

  const unit = def.unit || (def.keys[0] ? displayUnit(def.keys[0], '').unit : '')
  return (
    <div className="chart" style={{ flexGrow: def.height / 110, minHeight: Math.round(def.height * 0.4) }}>
      <div className="chart-head">
        <span className="chart-title" style={{ color: def.color ?? (def.series.length === 1 ? def.series[0].color : undefined) }}>
          {def.title}
          {unit && <span className="faint"> · {unit}</span>}
        </span>
        <span className="chart-values mono" ref={valuesRef} />
        <span className="chart-actions">
          {onMove && (
            <>
              <button title={t('Subir')} onClick={() => onMove(def.id, -1)}>
                ↑
              </button>
              <button title={t('Bajar')} onClick={() => onMove(def.id, 1)}>
                ↓
              </button>
            </>
          )}
          {onRemove && def.id !== 'delta' && (
            <button title={t('Quitar gráfica')} onClick={() => onRemove(def.id)}>
              ×
            </button>
          )}
        </span>
      </div>
      <div ref={ref} className="chart-plot" title={t('Clic/arrastrar: mover el cabezal · rueda: zoom · Mayús+rueda: desplazar · doble clic: ver todo')} />
    </div>
  )
}
