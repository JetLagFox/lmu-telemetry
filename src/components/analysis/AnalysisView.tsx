import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Lap, LapTrace, LoadedSession, SharedLap } from '../../lib/types'
import { cursor, xRange } from '../../lib/cursor'
import { channelInfo, displayUnit, DEFAULT_CHARTS, GROUP_ORDER, TRACE_COLORS } from '../../lib/channels'
import { cornerLapInfo, detectCorners, outsideEdgeAt } from '../../lib/corners'
import { buildTrackOutline, deltaOnGrid, distAtTime, isDiscrete, isTimedLap, project, sampleChannel, sampleChannelNearest, sampleEvent, seriesAtTimes, traceAt, traceOnGrid } from '../../lib/analysis'
import { lapTrace } from '../../lib/traces'
import { sharedToTrace } from '../../lib/share'
import { listRefs } from '../../lib/db'
import { loadSession } from '../../pages/SessionPage'
import { fmtClock, fmtDate, fmtDelta, fmtLap, fmtSector, sessionTypeLabel } from '../../lib/format'
import { navigate } from '../../App'
import LapScrubber from './LapScrubber'
import TrackMap, { type ColorMode, type MapCorner, type MapMain } from './TrackMap'
import Charts, { type ChartDef } from './Charts'
import DataPanel from './DataPanel'
import Timeline from './Timeline'
import Player from './Player'
import CompareDialog, { type CompareItem } from './CompareDialog'
import ShareLapButtons from './ShareLapButtons'
import Hud from './Hud'
import CornerCard from './CornerCard'
import Popover from '../ui/Popover'
import LangPicker from '../LangPicker'
import Icon from '../ui/Icon'
import { t } from '../../lib/i18n'

type Mode = 'lap' | 'session'
const SESSION_HZ = 50

function loadCharts(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem('lmu.charts.v3') ?? 'null')
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v
  } catch {
    /* */
  }
  return DEFAULT_CHARTS.map((c) => c[0])
}

function scaleArr(key: string, unit: string, a: ArrayLike<number>): Float32Array {
  const { scale, offset } = displayUnit(key, unit)
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i++) out[i] = a[i] * scale + offset
  return out
}

function findIndex(arr: ArrayLike<number>, v: number) {
  let lo = 0,
    hi = arr.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arr[mid] < v) lo = mid + 1
    else hi = mid
  }
  return lo
}

export default function AnalysisView({ session, initialLap }: { session: LoadedSession; initialLap?: number }) {
  const [mode, setMode] = useState<Mode>('lap')
  const [mainLap, setMainLap] = useState<number>(() => initialLap ?? session.bestLapIndex ?? Math.max(0, session.laps.findIndex((l) => l.complete)))
  const [compare, setCompare] = useState<CompareItem[]>([])
  const [charts, setCharts] = useState<string[]>(loadCharts)
  const [colorMode, setColorMode] = useState<ColorMode>('inputs')
  const [traces, setTraces] = useState<LapTrace[]>([])
  const [refs, setRefs] = useState<SharedLap[]>([])
  const [dialog, setDialog] = useState(false)
  const [dataOpen, setDataOpen] = useState(false)
  const pendingSeek = useRef<number | null>(null)

  useEffect(() => {
    localStorage.setItem('lmu.charts.v3', JSON.stringify(charts))
  }, [charts])

  useEffect(() => {
    listRefs().then(setRefs)
  }, [dialog])

  // Construcción de trazas (vuelta principal + comparaciones)
  useEffect(() => {
    let alive = true
    ;(async () => {
      const out: LapTrace[] = []
      const main = lapTrace(session, mainLap, TRACE_COLORS[0])
      if (main) out.push(main)
      let ci = 1
      for (const item of compare) {
        const color = TRACE_COLORS[ci % TRACE_COLORS.length]
        if (item.kind === 'lap') {
          const s = item.sessionId === session.id ? session : await loadSession(item.sessionId)
          if (!s) continue
          const other = item.sessionId === session.id
          const lap = s.laps[item.lapIndex]
          const tr = lapTrace(s, item.lapIndex, color, other ? undefined : `${s.meta.driver.split(' ')[0]} ${t('V{n}', { n: lap?.number ?? '–' })} · ${fmtLap(lap?.time)} (${s.meta.recordingTime.slice(5, 10)})`)
          if (tr) out.push(tr)
        } else {
          const ref = refs.find((r) => r.id === item.refId)
          if (ref) out.push(sharedToTrace(ref, color))
        }
        ci++
      }
      if (alive) setTraces(out)
    })()
    return () => {
      alive = false
    }
  }, [session, mainLap, compare, refs])

  const main = traces[0] ?? null

  // Al cambiar de vuelta, aplica un posicionamiento pendiente o resetea zoom
  useEffect(() => {
    if (!main) return
    if (cursor.get().x == null && mode === 'lap') cursor.set(main.dist[0], 'init')
    if (pendingSeek.current != null && mode === 'lap') {
      const e = pendingSeek.current - (main.startT ?? 0)
      const i = findIndex(main.channels['Time'], e)
      cursor.set(main.dist[i], 'seek')
      pendingSeek.current = null
    }
  }, [main, mode])

  useEffect(() => {
    xRange.set(null)
  }, [mode, mainLap])

  // ---------- rejilla X ----------
  const sessionTimes = useMemo(() => {
    const n = Math.floor((session.t1 - session.t0) * SESSION_HZ)
    const a = new Float64Array(n)
    for (let i = 0; i < n; i++) a[i] = session.t0 + i / SESSION_HZ
    return a
  }, [session])

  const x = mode === 'lap' ? (main?.dist ?? new Float64Array(0)) : sessionTimes

  const unitOf = useCallback((k: string) => session.channels[k]?.unit ?? session.events[k]?.unit ?? main?.units[k] ?? '', [session, main])

  const sessionSeries = useRef(new Map<string, Float32Array>())
  useEffect(() => {
    sessionSeries.current.clear()
  }, [session])
  const getSessionSeries = useCallback(
    (k: string) => {
      let a = sessionSeries.current.get(k)
      if (!a) {
        a = scaleArr(k, unitOf(k), seriesAtTimes(session, k, sessionTimes))
        sessionSeries.current.set(k, a)
      }
      return a
    },
    [session, sessionTimes, unitOf],
  )

  // ---------- gráficas ----------
  const chartDefs: ChartDef[] = useMemo(() => {
    if (!main) return []
    const defs: ChartDef[] = []
    if (mode === 'lap' && traces.length > 1 && window.innerHeight > 760) {
      defs.push({
        id: 'delta',
        keys: ['Delta'],
        title: t('Delta vs {lap}', { lap: main.label }),
        unit: 's',
        height: 120,
        zeroLine: true,
        series: traces.slice(1).map((tr) => ({ label: tr.label, color: tr.color, data: deltaOnGrid(tr, main, main.dist), width: 1.8 })),
      })
    }
    for (const k of charts) {
      const info = channelInfo(k)
      const unit = displayUnit(k, unitOf(k)).unit
      const step = isDiscrete(k) || !!session.events[k]
      let series
      if (mode === 'lap') {
        series = traces.map((tr, i) => ({
          label: tr.label,
          color: traces.length > 1 ? tr.color : info.color,
          data: scaleArr(k, unitOf(k), i === 0 ? (tr.channels[k] ?? new Float32Array(main.dist.length).fill(NaN)) : traceOnGrid(tr, k, main.dist)),
        }))
      } else {
        series = [{ label: info.label, color: info.color, data: getSessionSeries(k) }]
      }
      defs.push({ id: k, keys: [k], title: info.label, unit, height: k === 'Gear' ? 90 : 110, series, step, range: info.range })
    }
    return defs
  }, [main, traces, charts, mode, getSessionSeries, unitOf, session])

  // curvas: se detectan sobre la mejor vuelta para que T1, T2… no cambien al elegir otra
  const corners = useMemo(() => {
    const ref = session.bestLapIndex != null ? lapTrace(session, session.bestLapIndex, '#fff') : null
    return ref ? detectCorners(ref) : []
  }, [session])

  const markers = useMemo(() => {
    if (!main) return []
    if (mode === 'lap') {
      const T = main.channels['Time']
      const sec = main.sectors ? [main.sectors[0], main.sectors[0] + main.sectors[1]].map((t, i) => ({ x: main.dist[findIndex(T, t)], label: `S${i + 2}` })) : []
      const cor = corners.map((c) => ({ x: c.apex, label: `T${c.n}`, kind: 'corner' as const, major: c.major }))
      return [...sec, ...cor]
    }
    return session.laps.map((l) => ({ x: l.start, label: t('V{n}', { n: l.number }) }))
  }, [main, mode, session, corners])

  // ---------- canales disponibles ----------
  const allKeys = useMemo(() => {
    const ks = new Set<string>()
    if (mode === 'lap' && main) Object.keys(main.channels).forEach((k) => ks.add(k))
    else {
      Object.keys(session.channels).forEach((k) => ks.add(k))
      Object.keys(session.events).forEach((k) => ks.add(k))
    }
    return [...ks].sort((a, b) => {
      const ga = GROUP_ORDER.indexOf(channelInfo(a).group)
      const gb = GROUP_ORDER.indexOf(channelInfo(b).group)
      return ga - gb || channelInfo(a).label.localeCompare(channelInfo(b).label)
    })
  }, [mode, main, session])

  const units = useMemo(() => {
    const u: Record<string, string> = {}
    for (const k of allKeys) u[k] = unitOf(k)
    return u
  }, [allKeys, unitOf])

  // ---------- valores en el cursor ----------
  const valuesAt = useCallback(
    (xv: number, keys: string[]) => {
      const out: Record<string, number[]> = {}
      if (mode === 'lap') {
        const times = traces.map((tr) => traceAt(tr, 'Time', xv))
        for (const k of keys) {
          if (k === 'Delta') out[k] = times.map((t) => t - times[0])
          else if (k === 'Time') out[k] = times
          else {
            const { scale, offset } = displayUnit(k, unitOf(k))
            out[k] = traces.map((tr) => traceAt(tr, k, xv) * scale + offset)
          }
        }
      } else {
        for (const k of keys) {
          const { scale, offset } = displayUnit(k, unitOf(k))
          const ch = session.channels[k]
          const ev = session.events[k]
          let v = NaN
          if (ch) v = isDiscrete(k) ? sampleChannelNearest(ch, session.t0, xv) : sampleChannel(ch, session.t0, xv)
          else if (ev) v = sampleEvent(ev, xv)
          else if (k === 'Time') {
            const lap = session.laps.find((l) => xv >= l.start && xv < l.end)
            v = lap ? xv - lap.start : NaN
          }
          out[k] = [v * scale + offset]
        }
      }
      return out
    },
    [mode, traces, session, unitOf],
  )

  const header = useCallback(
    (xv: number) => {
      if (mode === 'lap') return [{ label: t('Dist'), value: `${Math.round(xv)} m` }]
      const lap = session.laps.find((l) => xv >= l.start && xv < l.end)
      return [
        { label: t('Sesión'), value: fmtClock(xv - session.t0) },
        { label: t('Vuelta'), value: lap ? String(lap.number) : '–' },
      ]
    },
    [mode, session],
  )

  // ---------- mapa ----------
  const sessionPath = useMemo(() => {
    const lat = session.channels['GPS Latitude']
    const lon = session.channels['GPS Longitude']
    if (!lat || !lon) return null
    const n = lat.data.length
    const X = new Float32Array(n)
    const Y = new Float32Array(n)
    for (let i = 0; i < n; i++) [X[i], Y[i]] = project(lat.data[i], lon.data[i])
    return { X, Y, color: '#fff' }
  }, [session])

  const outline = useMemo(
    () => buildTrackOutline({ ...session, sessionType: session.meta.sessionType }, session.laps, session.trackLength),
    [session],
  )

  const cornerInfo = useMemo(
    () => (mode === 'lap' ? traces.map((tr) => corners.map((c, j) => cornerLapInfo(tr, c, corners[j - 1]))) : []),
    [corners, traces, mode],
  )

  const mapCorners: MapCorner[] = useMemo(() => {
    if (mode !== 'lap' || !outline || !corners.length) return []
    const L = session.trackLength
    return corners.map((c, j) => {
      const prev = corners[j - 1]
      const lab = outsideEdgeAt(outline, c.apex, L, c.dir === 'L' ? 'R' : 'L') ?? [NaN, NaN]
      // la etiqueta va por dentro de la curva, algo separada del borde
      const boards: MapCorner['boards'] = []
      for (const b of [300, 200, 100]) {
        const d = c.turnIn - b
        if (d < 0 || (prev && d < prev.exit + 10)) continue
        const p = outsideEdgeAt(outline, d, L, c.dir)
        if (p) boards.push({ x: p[0], y: p[1], text: String(b) })
      }
      const brakes: MapCorner['brakes'] = []
      traces.forEach((tr, i) => {
        const info = cornerInfo[i]?.[j]
        if (!info || info.brakeAt == null) return
        const d = info.brakeAt
        const hx = traceAt(tr, 'X', d + 3) - traceAt(tr, 'X', d - 3)
        const hy = traceAt(tr, 'Y', d + 3) - traceAt(tr, 'Y', d - 3)
        brakes.push({
          x: traceAt(tr, 'X', d),
          y: traceAt(tr, 'Y', d),
          heading: Math.atan2(hy, hx),
          color: tr.color,
          text: `${info.brakeToTurnIn} m`,
          main: i === 0,
        })
      })
      return { label: `T${c.n}`, major: c.major, lx: lab[0], ly: lab[1], boards, brakes, side: c.dir === 'L' ? 1 : -1 }
    })
  }, [mode, outline, corners, cornerInfo, traces, session])

  const mapMain: MapMain | null = useMemo(() => {
    if (!main) return null
    let deltaRate: Float32Array | undefined
    if (traces.length > 1) {
      const d = deltaOnGrid(main, traces[1], main.dist) // >0: principal más lenta
      const W = 15
      deltaRate = new Float32Array(d.length)
      for (let i = 0; i < d.length; i++) {
        const a = d[Math.max(0, i - W)]
        const b = d[Math.min(d.length - 1, i + W)]
        deltaRate[i] = Number.isFinite(a) && Number.isFinite(b) ? b - a : 0
      }
    }
    return {
      X: main.channels['X'] ?? [],
      Y: main.channels['Y'] ?? [],
      throttle: main.channels['Throttle Pos'],
      brake: main.channels['Brake Pos'],
      speed: main.channels['Ground Speed'],
      gear: main.channels['Gear'],
      deltaRate,
    }
  }, [main, traces])

  const markersAt = useCallback(
    (xv: number) => {
      if (mode === 'lap')
        return traces.map((tr, i) => {
          // el comparado va donde estaba en el mismo segundo de vuelta (como un fantasma), no a la misma distancia
          const tMain = traceAt(traces[0], 'Time', xv)
          const d = i === 0 || !Number.isFinite(tMain) ? xv : distAtTime(tr, tMain)
          const x = traceAt(tr, 'X', d)
          const y = traceAt(tr, 'Y', d)
          // rumbo: hacia dónde va el coche unos metros más adelante
          const ax = traceAt(tr, 'X', d + 4) - traceAt(tr, 'X', d - 4)
          const ay = traceAt(tr, 'Y', d + 4) - traceAt(tr, 'Y', d - 4)
          const heading = Number.isFinite(ax) && Number.isFinite(ay) && (ax || ay) ? Math.atan2(ay, ax) : undefined
          const label = i === 0 ? t('Tú') : tr.label.split(' · ')[0]
          return { x, y, color: tr.color, heading, label }
        })
      const lat = session.channels['GPS Latitude']
      const lon = session.channels['GPS Longitude']
      if (!lat || !lon) return []
      const at = (tt: number) => project(sampleChannel(lat, session.t0, tt), sampleChannel(lon, session.t0, tt))
      const [px, py] = at(xv)
      const [ax, ay] = at(xv + 0.3)
      const [bx, by] = at(xv - 0.3)
      const dx = ax - bx,
        dy = ay - by
      return [{ x: px, y: py, color: TRACE_COLORS[0], heading: dx || dy ? Math.atan2(dy, dx) : undefined }]
    },
    [mode, traces, session],
  )

  const offPoints = useMemo(() => {
    const lat = session.channels['GPS Latitude']
    const lon = session.channels['GPS Longitude']
    if (!lat || !lon) return []
    const lap = session.laps[mainLap]
    return session.offTracks
      .filter((o) => mode === 'session' || (lap && o.t >= lap.start && o.t < lap.end))
      .map((o) => {
        const [x, y] = project(sampleChannel(lat, session.t0, o.t), sampleChannel(lon, session.t0, o.t))
        return { x, y, color: '#ffc531' }
      })
  }, [session, mode, mainLap])

  const onPick = useCallback(
    (i: number) => {
      if (!main) return
      if (mode === 'lap') cursor.set(main.dist[i], 'map')
      else cursor.set((main.startT ?? 0) + main.channels['Time'][i], 'map')
    },
    [main, mode],
  )

  // ---------- conversión tiempo de sesión <-> cursor ----------
  const cursorTime = useCallback(
    (xv: number) => {
      if (mode === 'session') return xv
      if (!main || main.startT == null) return null
      return main.startT + traceAt(main, 'Time', xv)
    },
    [mode, main],
  )

  const lapAt = (t: number) => session.laps.findIndex((l) => t >= l.start && t < l.end)

  const seek = (t: number) => {
    if (mode === 'session') {
      cursor.set(t, 'timeline')
      const li = lapAt(t)
      if (li >= 0 && li !== mainLap) setMainLap(li)
      return
    }
    const li = lapAt(t)
    if (li < 0) return
    if (li === mainLap && main) {
      const i = findIndex(main.channels['Time'], t - (main.startT ?? 0))
      cursor.set(main.dist[i], 'timeline')
    } else {
      pendingSeek.current = t
      setMainLap(li)
    }
  }

  const switchMode = (m: Mode) => {
    if (m === mode) return
    const xv = cursor.get().x
    const t = xv == null ? null : cursorTime(xv)
    setMode(m)
    if (t == null) return
    if (m === 'session') cursor.set(t, 'mode')
    else {
      const li = lapAt(t)
      if (li >= 0 && li !== mainLap) setMainLap(li)
      pendingSeek.current = t
    }
  }

  const toggleChart = (k: string) =>
    k === '__default' ? setCharts(DEFAULT_CHARTS.map((c) => c[0])) : setCharts((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]))
  const comparedHere = useMemo(() => new Set(compare.filter((c) => c.kind === 'lap' && c.sessionId === session.id).map((c) => (c as { lapIndex: number }).lapIndex)), [compare, session.id])

  const toggleCompareLap = (idx: number) => {
    const key = `lap:${session.id}:${idx}`
    setCompare((c) => (c.some((x) => x.key === key) ? c.filter((x) => x.key !== key) : [...c, { key, kind: 'lap', sessionId: session.id, lapIndex: idx }]))
  }

  const logEvents = useMemo(() => {
    const log = session.log
    if (!log || log.offset == null) return []
    return log.events
      .filter((e) => e.kind !== 'session' && e.kind !== 'chat')
      .map((ev) => ({ t: ev.t - log.offset!, ev }))
      .filter((e) => e.t >= session.t0 && e.t <= session.t1)
  }, [session])

  const chartKeySet = useMemo(() => new Set(charts), [charts])

  const mainLapObj = session.laps[mainLap]
  const m = session.meta
  const panelTraces = mode === 'lap' ? traces.map((t) => ({ label: t.label, color: t.color })) : [{ label: t('Sesión'), color: '#fff' }]
  const colorModes = [
    ['inputs', t('Pedales')],
    ['speed', t('Velocidad')],
    ['gear', t('Marcha')],
    ...(mode === 'lap' && traces.length > 1 ? [['delta', t('Ganancia / pérdida')]] : []),
  ] as [ColorMode, string][]

  // la telemetría se superpone en la parte baja; el mapa centra el coche en el hueco libre
  const [showTele, setShowTele] = useState(true)
  const [vh, setVh] = useState(() => window.innerHeight)
  useEffect(() => {
    const on = () => setVh(window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const shortScreen = vh <= 760
  const TRANSPORT_H = shortScreen ? 52 : 64
  const stripH = showTele && main ? Math.round(Math.min(chartDefs.length * 104 + 34, (vh - TRANSPORT_H) * (shortScreen ? 0.5 : 0.44))) : 0
  const [fs, setFs] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  const railKeys = useMemo(() => [...new Set([...DEFAULT_CHARTS.map((c) => c[0]), 'Gear', 'Engine RPM', ...charts])], [charts])
  const lapChoices = session.laps.filter((l) => l.index !== mainLap)
  const bestLapTime = session.bestLapIndex != null ? session.laps[session.bestLapIndex].time : undefined
  const bestSectors = useMemo(() => {
    const b = [Infinity, Infinity, Infinity]
    for (const l of session.laps) if (l.sectors && isTimedLap(l)) l.sectors.forEach((sv, i) => (b[i] = Math.min(b[i], sv)))
    return b
  }, [session])
  const idealLap = bestSectors.every(Number.isFinite) ? bestSectors[0] + bestSectors[1] + bestSectors[2] : null

  return (
    <div className="player-view" style={{ ['--strip-h' as string]: `${stripH}px` }}>
      <TrackMap
        background={mode === 'session' ? sessionPath : null}
        outline={outline}
        main={mapMain}
        others={mode === 'lap' ? traces.slice(1).map((t) => ({ X: t.channels['X'] ?? [], Y: t.channels['Y'] ?? [], color: t.color })) : []}
        colorMode={colorMode === 'delta' && (mode !== 'lap' || traces.length < 2) ? 'inputs' : colorMode}
        markersAt={markersAt}
        corners={mapCorners}
        onPick={onPick}
        points={offPoints}
        inset={{ top: shortScreen ? 54 : 64, right: 72, bottom: stripH + TRANSPORT_H, left: 0 }}
        extraControls={
          <Popover align="right" triggerClass="glass-btn solo" title={t('Color de la trazada')} trigger={() => <Icon name="layers" />}>
            {(close) => (
              <>
                <div className="pop-label">{t('Colorear trazada por')}</div>
                {colorModes.map(([cm, l]) => (
                  <button
                    key={cm}
                    className={`pop-item ${colorMode === cm ? 'on' : ''}`}
                    onClick={() => {
                      setColorMode(cm)
                      close()
                    }}
                  >
                    <span>{l}</span>
                    <MapLegend mode={cm} />
                  </button>
                ))}
              </>
            )}
          </Popover>
        }
      >
        {/* título y vuelta, dentro del mapa */}
        <div className="ov-top-left">
          <a href="#/" className="ov-home" title={t('Mis sesiones')}>
            <Icon name="back" size={18} />
          </a>
          <div className="ov-title">
            <h1>{m.layout || m.track}</h1>
            <span>
              {sessionTypeLabel(m.sessionType)}
              {m.carClass && <> · {m.carClass}</>} · {fmtDate(m.recordingTime)}
            </span>
          </div>
          <Popover
            triggerClass="lap-pill"
            className="laps-pop"
            title={t('Elegir vuelta')}
            trigger={(open) => (
              <>
                <span className="swatch" style={{ background: TRACE_COLORS[0] }} />
                <span className="lp-lap">{t('V{n}', { n: mainLapObj?.number ?? '–' })}</span>
                <span className={`lp-time mono ${mainLap === session.bestLapIndex ? 'pb' : ''}`}>{fmtLap(mainLapObj?.time)}</span>
                <span className={`lp-chev ${open ? 'up' : ''}`}>
                  <Icon name="chevron" size={14} />
                </span>
              </>
            )}
          >
            {(close) => (
              <>
                <div className="pop-head">
                  <span className="pop-label">{t('Analizar vuelta')}</span>
                  {idealLap != null && (
                    <span className="pop-hint">
                      {t('Vuelta ideal')} <b className="mono pb">{fmtLap(idealLap)}</b>
                    </span>
                  )}
                </div>
                <LapRows
                  laps={session.laps}
                  bestIndex={session.bestLapIndex}
                  bestTime={bestLapTime}
                  bestSectors={bestSectors}
                  isOn={(l) => l.index === mainLap}
                  onPick={(l) => {
                    setMainLap(l.index)
                    setCompare((c) => c.filter((x) => x.key !== `lap:${session.id}:${l.index}`))
                    if (mode === 'session') cursor.set(l.start, 'laplist')
                    close()
                  }}
                />
                {main && (
                  <div className="pop-foot">
                    <ShareLapButtons session={session} trace={main} />
                  </div>
                )}
              </>
            )}
          </Popover>
          {traces.slice(1).map((tr, i) => (
            <span key={tr.id + i} className="cmp-pill" title={tr.label}>
              <span className="swatch dashed" style={{ color: tr.color }} />
              <span className="ellipsis">{tr.label.split(" · ")[0]}</span>
              {main && <span className={`mono ${tr.lapTime - main.lapTime > 0 ? 'loss' : 'gain'}`}>{fmtDelta(tr.lapTime - main.lapTime)}</span>}
              <button title={t('Quitar')} onClick={() => setCompare((c) => c.filter((_, j) => j !== i))}>
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
          <Popover
            triggerClass="cmp-add"
            className="laps-pop"
            title={t('Comparar con otra vuelta')}
            trigger={() => (
              <>
                <Icon name="plus" size={14} /> {t('Comparar')}
              </>
            )}
          >
            {(close) => (
              <>
                <div className="pop-label">{t('Comparar {lap} con…', { lap: t('V{n}', { n: mainLapObj?.number ?? '–' }) })}</div>
                <LapRows
                  laps={lapChoices}
                  bestIndex={session.bestLapIndex}
                  bestTime={bestLapTime}
                  bestSectors={bestSectors}
                  isOn={(l) => comparedHere.has(l.index)}
                  onPick={(l) => {
                    toggleCompareLap(l.index)
                    if (mode !== 'lap') switchMode('lap')
                    close()
                  }}
                />
                <div className="pop-foot">
                  <button
                    className="pop-link"
                    onClick={() => {
                      setDialog(true)
                      close()
                    }}
                  >
                    <Icon name="compare" size={15} /> {t('Otra sesión, archivo .lmulap o comunidad')}
                  </button>
                </div>
              </>
            )}
          </Popover>
        </div>

        <div className="ov-menu">
          <button className="glass-btn solo framed" onClick={toggleFs} title={fs ? t('Salir de pantalla completa') : t('Pantalla completa')}>
            <Icon name={fs ? 'shrink' : 'fullscreen'} />
          </button>
          <Popover align="right" triggerClass="glass-btn solo" title={t('Más')} trigger={() => <Icon name="more" />}>
            {(close) => (
              <>
                <div className="pop-label">{t('Sesión')}</div>
                {[
                  ['laps', 'Tabla de vueltas'],
                  ['setup', 'Setup del coche'],
                  ['log', 'Eventos y log'],
                ].map(([p, l]) => (
                  <button
                    key={p}
                    className="pop-item"
                    onClick={() => {
                      close()
                      navigate(`/session/${session.id}/${p}`)
                    }}
                  >
                    {t(l)}
                  </button>
                ))}
                <div className="pop-label" style={{ marginTop: 6 }}>
                  {t('Eje de las gráficas')}
                </div>
                <div className="mode-toggle">
                  <button className={mode === 'lap' ? 'on' : ''} onClick={() => switchMode('lap')}>
                    {t('Vuelta')}
                  </button>
                  <button className={mode === 'session' ? 'on' : ''} onClick={() => switchMode('session')}>
                    {t('Sesión completa')}
                  </button>
                </div>
                <div className="pop-label" style={{ marginTop: 6 }}>
                  {t('Idioma')}
                </div>
                <LangPicker inline onPick={close} />
              </>
            )}
          </Popover>
        </div>

        <Hud valuesAt={valuesAt} traces={panelTraces} />
        {mode === 'lap' && <CornerCard corners={corners} info={cornerInfo} traces={traces} />}

        {/* iconos de canales en el lateral */}
        <div className="rail">
          <button className={`rail-btn eye ${showTele ? 'on' : ''}`} title={showTele ? t('Ocultar telemetría') : t('Mostrar telemetría')} onClick={() => setShowTele((v) => !v)}>
            <Icon name="wave" size={18} />
          </button>
          <span className="rail-sep" />
          {railKeys.map((k) => {
            const info = channelInfo(k)
            const on = charts.includes(k)
            return (
              <button
                key={k}
                className={`rail-btn ${on ? 'on' : ''}`}
                style={{ ['--c' as string]: info.color }}
                title={on ? t('{ch}: quitar gráfica', { ch: info.label }) : t('{ch}: mostrar gráfica', { ch: info.label })}
                onClick={() => {
                  toggleChart(k)
                  setShowTele(true)
                }}
              >
                <i />
                <RailText text={railLabel(k, info.label)} />
              </button>
            )
          })}
          <button className={`rail-btn more ${dataOpen ? 'on' : ''}`} title={t('Todos los canales')} onClick={() => setDataOpen((o) => !o)}>
            <Icon name="plus" size={16} />
          </button>
        </div>
      </TrackMap>

      {/* telemetría superpuesta */}
      <div className={`strip ${showTele && main ? 'show' : ''}`} onDoubleClick={() => xRange.set(null)}>
        {main ? <Charts x={x} xKind={mode === 'lap' ? 'dist' : 'time'} charts={chartDefs} markers={markers} onRemove={toggleChart} /> : null}
      </div>

      {/* barra de reproducción */}
      <div className="transport">
        <Player mode={mode} main={main} t0={session.t0} t1={session.t1} />
        {mode === 'lap' && main ? (
          <LapScrubber main={main} />
        ) : (
          <Timeline
            t0={session.t0}
            t1={session.t1}
            laps={session.laps}
            bestIndex={session.bestLapIndex}
            selected={mainLap}
            compared={comparedHere}
            offTracks={session.offTracks}
            logEvents={logEvents}
            cursorTime={cursorTime}
            onSeek={seek}
            onSelectLap={(i) => {
              setMainLap(i)
              if (mode !== 'lap') setMode('lap')
            }}
          />
        )}
      </div>

      <aside className={`drawer right ${dataOpen ? 'open' : ''}`}>
        <DataPanel
          keys={allKeys}
          units={units}
          traces={panelTraces}
          valuesAt={valuesAt}
          header={header}
          onAddChart={toggleChart}
          chartKeys={chartKeySet}
          hideHud
          onClose={() => setDataOpen(false)}
          onReset={() => toggleChart('__default')}
        />
      </aside>

      {dialog && (
        <CompareDialog
          session={session}
          refs={refs}
          onRefsChanged={() => listRefs().then(setRefs)}
          existing={compare}
          onAdd={(item) => setCompare((c) => (c.some((x) => x.key === item.key) ? c : [...c, item]))}
          onClose={() => setDialog(false)}
        />
      )}
    </div>
  )
}

const RAIL_LABELS: Record<string, string> = {
  'Ground Speed': 'Vel',
  'Throttle Pos': 'Acel',
  'Brake Pos': 'Freno',
  'Steering Pos': 'Volante',
  Gear: 'Marcha',
  'Engine RPM': 'RPM',
}
function railLabel(k: string, label: string) {
  return RAIL_LABELS[k] ? t(RAIL_LABELS[k]) : (label.length > 7 ? label.slice(0, 6) + '.' : label)
}

/** Etiqueta del rail: algunas traducciones ocupan 8 letras; se compactan para no desbordar el botón. */
function RailText({ text }: { text: string }) {
  return <span style={text.length > 7 ? { fontSize: 8.5, letterSpacing: 0 } : undefined}>{text}</span>
}

function LapRows({
  laps,
  bestIndex,
  bestTime,
  bestSectors,
  isOn,
  onPick,
}: {
  laps: Lap[]
  bestIndex: number | null
  bestTime?: number
  bestSectors: number[]
  isOn: (l: Lap) => boolean
  onPick: (l: Lap) => void
}) {
  return (
    <div className="laps-scroll">
      <div className="lap-row head">
        <span>{t('Vuelta')}</span>
        <span>{t('Tiempo')}</span>
        <span>S1</span>
        <span>S2</span>
        <span>S3</span>
        <span>{t('Dif.')}</span>
        <span />
        <span />
      </div>
      {laps.map((l) => {
        const isBest = l.index === bestIndex
        return (
          <button key={l.index} title={l.pitIn ? t('Entrada a boxes') : l.pitOut ? t('Salida de boxes') : undefined} className={`lap-row ${isOn(l) ? 'sel' : ''} ${!isTimedLap(l) ? 'untimed' : ''}`} onClick={() => onPick(l)}>
            <span className="lr-num mono">{t('V{n}', { n: l.number })}</span>
            <span className={`lr-time mono ${isBest ? 'pb' : ''}`}>{fmtLap(l.time)}</span>
            {[0, 1, 2].map((k) => {
              const sv = l.sectors?.[k]
              return (
                <span key={k} className={`lr-sec mono ${sv != null && isTimedLap(l) && Math.abs(sv - bestSectors[k]) < 0.0005 ? 'pb' : ''}`}>
                  {sv != null && l.complete ? fmtSector(sv) : '–'}
                </span>
              )
            })}
            <span className="lr-delta mono">{isBest ? t('mejor') : bestTime != null && isTimedLap(l) ? fmtDelta(l.time - bestTime, 2) : ''}</span>
            <span className="lr-flags">
              {(l.pitIn || l.pitOut) && <i className="flag pit" title={l.pitIn ? t('Entrada a boxes') : t('Salida de boxes')} />}
              {l.offTracks > 0 && <i className="flag off" title={t('{n} salida(s) de pista', { n: l.offTracks })} />}
              {!l.complete && <i className="flag partial" title={t('Vuelta parcial')} />}
            </span>
            <span className="lr-check">{isOn(l) && <Icon name="check" size={14} />}</span>
          </button>
        )
      })}
    </div>
  )
}

function MapLegend({ mode }: { mode: ColorMode }) {
  const sw = (c: string) => <i style={{ background: c }} />
  if (mode === 'inputs') return <span className="legend">{sw('#2fe07a')}{sw('#9aa3c7')}{sw('#ff1d43')}</span>
  if (mode === 'speed') return <span className="legend grad" />
  if (mode === 'delta') return <span className="legend">{sw('#2fe07a')}{sw('#9aa3c7')}{sw('#ff1d43')}</span>
  return <span className="legend">{['#ff1d43', '#ff4a0f', '#ffc531', '#2fe07a', '#4fc3ff', '#7a7aff'].map((c) => <i key={c} style={{ background: c }} />)}</span>
}
