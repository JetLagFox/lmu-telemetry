import type { Channel, EventSeries, Lap, LapTrace, OffTrack } from './types'

// ---------- muestreo ----------

/** Valor de un canal en el tiempo t (interpolación lineal). */
export function sampleChannel(ch: Channel, t0: number, t: number): number {
  const x = (t - t0) * ch.freq
  const n = ch.data.length
  if (n === 0) return NaN
  if (x <= 0) return ch.data[0]
  if (x >= n - 1) return ch.data[n - 1]
  const i = Math.floor(x)
  const f = x - i
  const a = ch.data[i]
  const b = ch.data[i + 1]
  return a + (b - a) * f
}

/** Valor "nearest" (para canales discretos). */
export function sampleChannelNearest(ch: Channel, t0: number, t: number): number {
  const n = ch.data.length
  if (!n) return NaN
  const i = Math.min(n - 1, Math.max(0, Math.round((t - t0) * ch.freq)))
  return ch.data[i]
}

/** Índice del último evento con ts <= t. */
export function eventIndex(ev: EventSeries, t: number): number {
  let lo = 0
  let hi = ev.ts.length - 1
  if (hi < 0 || t < ev.ts[0]) return -1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ev.ts[mid] <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

export function sampleEvent(ev: EventSeries, t: number): number {
  const i = eventIndex(ev, t)
  return i < 0 ? (ev.v.length ? ev.v[0] : NaN) : ev.v[i]
}

const DISCRETE = /^(Gear|TC|ABS|SurfaceTypes|OverheatingState)( |$)/

export function isDiscrete(key: string) {
  return DISCRETE.test(key)
}

/** Serie del canal o evento en una rejilla temporal arbitraria. */
export function seriesAtTimes(
  src: { channels: Record<string, Channel>; events: Record<string, EventSeries>; t0: number },
  key: string,
  times: ArrayLike<number>,
): Float32Array {
  const out = new Float32Array(times.length)
  const ch = src.channels[key]
  if (ch) {
    const discrete = isDiscrete(key)
    for (let i = 0; i < times.length; i++) out[i] = discrete ? sampleChannelNearest(ch, src.t0, times[i]) : sampleChannel(ch, src.t0, times[i])
    return out
  }
  const ev = src.events[key]
  if (ev) {
    let j = -1
    for (let i = 0; i < times.length; i++) {
      const t = times[i]
      if (j < 0 || t < ev.ts[j] || (j + 1 < ev.ts.length && ev.ts[j + 1] <= t)) j = eventIndex(ev, t)
      out[i] = j < 0 ? (ev.v.length ? ev.v[0] : NaN) : ev.v[j]
    }
    return out
  }
  out.fill(NaN)
  return out
}

// ---------- proyección del mapa ----------

const LAT0 = 60 // LMU centra cada circuito en torno a (60, 0)
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180)
const KY = 110574

export function project(lat: number, lon: number): [number, number] {
  return [lon * KX, (lat - LAT0) * KY]
}

// ---------- vueltas ----------

export interface AnalysisInput {
  channels: Record<string, Channel>
  events: Record<string, EventSeries>
  t0: number
  t1: number
  sessionType: string
}

export function detectOffTracks(src: AnalysisInput): OffTrack[] {
  const keys = ['FL', 'FR', 'RL', 'RR'].map((w) => src.channels[`SurfaceTypes ${w}`])
  if (keys.some((k) => !k)) return []
  const n = keys[0].data.length
  const freq = keys[0].freq
  const out: OffTrack[] = []
  let start = -1
  let maxW = 0
  const offSurface = (v: number) => v === 2 || v === 3 || v === 4
  for (let i = 0; i <= n; i++) {
    let w = 0
    if (i < n) for (const k of keys) if (offSurface(k.data[i])) w++
    const off = w >= 3
    if (off && start < 0) {
      start = i
      maxW = w
    } else if (off) maxW = Math.max(maxW, w)
    else if (!off && start >= 0) {
      const t = src.t0 + start / freq
      // Ignora entradas/salidas de garaje a muy baja velocidad
      const spd = src.channels['Ground Speed'] ? sampleChannel(src.channels['Ground Speed'], src.t0, t) : 100
      const duration = (i - start) / freq
      const prev = out[out.length - 1]
      // agrupa salidas separadas por menos de 1 s
      if (prev && t - (prev.t + prev.duration) < 1) {
        prev.duration = t + duration - prev.t
        prev.wheels = Math.max(prev.wheels, maxW)
      } else if (spd > 20) out.push({ t, duration, wheels: maxW })
      start = -1
    }
  }
  return out
}

/** ¿Hay un tramo sin datos de más de un segundo entre a y b? (huecos entre stints unidos) */
function hasRecordingGap(src: AnalysisInput, a: number, b: number) {
  const ch = src.channels['Ground Speed']
  if (!ch) return false
  const i0 = Math.max(0, Math.floor((a - src.t0) * ch.freq))
  const i1 = Math.min(ch.data.length, Math.ceil((b - src.t0) * ch.freq))
  let run = 0
  for (let i = i0; i < i1; i++) {
    if (Number.isNaN(ch.data[i])) {
      if (++run > ch.freq) return true
    } else run = 0
  }
  return i1 < Math.ceil((b - src.t0) * ch.freq) - ch.freq
}

export function detectLaps(src: AnalysisInput, offTracks: OffTrack[]): Lap[] {
  const lapEv = src.events['Lap']
  if (!lapEv || lapEv.ts.length === 0) {
    return [
      {
        index: 0,
        number: 1,
        start: src.t0,
        end: src.t1,
        time: src.t1 - src.t0,
        sectors: null,
        complete: false,
        pitIn: false,
        pitOut: false,
        offTracks: offTracks.length,
        firstLap: true,
        maxSpeed: 0,
        fuelUsed: null,
      },
    ]
  }
  const lapTimeEv = src.events['Lap Time']
  const sectorEv = src.events['Current Sector']
  const pitsEv = src.events['In Pits']
  const finishEv = src.events['Finish Status']
  let finishT = Infinity
  if (finishEv) for (let i = 0; i < finishEv.ts.length; i++) if (finishEv.v[i] >= 1) { finishT = finishEv.ts[i]; break }

  const laps: Lap[] = []
  const n = lapEv.ts.length
  for (let k = 0; k < n; k++) {
    const evStart = lapEv.ts[k]
    const hasNext = k + 1 < n
    const evEnd = hasNext ? lapEv.ts[k + 1] : src.t1
    if (evEnd - evStart < 5) continue
    let time = evEnd - evStart
    if (hasNext && lapTimeEv) {
      for (let i = 0; i < lapTimeEv.ts.length; i++) {
        if (Math.abs(lapTimeEv.ts[i] - evEnd) < 0.2 && lapTimeEv.v[i] > 0) {
          time = lapTimeEv.v[i]
          break
        }
      }
    }
    // una vuelta que cruza un hueco de la grabación (el rato en el garaje entre dos stints) no es una vuelta real
    const complete = hasNext && evStart < finishT && !hasRecordingGap(src, evStart, evEnd)
    const start = complete && time < evEnd - evStart ? evEnd - time : evStart
    if (!complete) time = evEnd - evStart

    // Sectores: Current Sector vale 1 (S1), 2 (S2), 0 (S3)
    let sectors: [number, number, number] | null = null
    if (complete && sectorEv) {
      let s1End = NaN
      let s2End = NaN
      for (let i = 0; i < sectorEv.ts.length; i++) {
        const t = sectorEv.ts[i]
        if (t <= start + 1 || t > evEnd + 0.05) continue
        if (sectorEv.v[i] === 2 && !Number.isFinite(s1End)) s1End = t
        else if (sectorEv.v[i] === 0 && Number.isFinite(s1End) && !Number.isFinite(s2End)) s2End = t
      }
      if (Number.isFinite(s1End) && Number.isFinite(s2End)) sectors = [s1End - start, s2End - s1End, evEnd - s2End]
    }

    let pitIn = false
    let pitOut = false
    if (pitsEv) {
      if (sampleEvent(pitsEv, evStart + 0.01) >= 1) pitOut = true
      for (let i = 0; i < pitsEv.ts.length; i++) {
        const t = pitsEv.ts[i]
        if (t <= evStart + 0.01 || t >= evEnd) continue
        const prev = i > 0 ? pitsEv.v[i - 1] : 0
        if (pitsEv.v[i] >= 1 && prev < 1) pitIn = true
        if (pitsEv.v[i] < 1 && prev >= 1) pitOut = true
      }
    }

    let maxSpeed = 0
    const spd = src.channels['Ground Speed']
    if (spd) {
      const a = Math.max(0, Math.floor((start - src.t0) * spd.freq))
      const b = Math.min(spd.data.length, Math.ceil((evEnd - src.t0) * spd.freq))
      for (let i = a; i < b; i++) if (spd.data[i] > maxSpeed) maxSpeed = spd.data[i]
    }
    let fuelUsed: number | null = null
    const fuel = src.channels['Fuel Level']
    if (fuel && complete && !pitIn) {
      const f = sampleChannel(fuel, src.t0, start) - sampleChannel(fuel, src.t0, evEnd)
      if (f > 0 && Number.isFinite(f)) fuelUsed = f
    }

    laps.push({
      index: laps.length,
      number: lapEv.v[k] + 1,
      start,
      end: evEnd,
      time,
      sectors,
      complete,
      pitIn,
      pitOut,
      offTracks: offTracks.filter((o) => o.t >= start && o.t < evEnd).length,
      firstLap: k === 0,
      maxSpeed,
      fuelUsed,
    })
  }
  return laps
}

export function isTimedLap(l: Lap) {
  return l.complete && !l.pitIn && !l.pitOut && l.time > 0
}

export function bestLapIndex(laps: Lap[]): number | null {
  let best: Lap | null = null
  for (const l of laps) if (isTimedLap(l) && (!best || l.time < best.time)) best = l
  return best ? best.index : null
}

export function estimateTrackLength(src: AnalysisInput, laps: Lap[]): number {
  const ld = src.channels['Lap Dist']
  if (!ld) return 0
  const vals: number[] = []
  for (const l of laps) {
    if (!l.complete) continue
    let m = 0
    const a = Math.max(0, Math.floor((l.end - 3 - src.t0) * ld.freq))
    const b = Math.min(ld.data.length, Math.ceil((l.end - src.t0) * ld.freq))
    for (let i = a; i < b; i++) if (ld.data[i] > m) m = ld.data[i]
    if (m > 0) vals.push(m)
  }
  if (!vals.length) {
    let m = 0
    for (const v of ld.data) if (v > m) m = v
    return m
  }
  vals.sort((a, b) => a - b)
  return vals[Math.floor(vals.length / 2)]
}

// ---------- vuelta por distancia ----------

export const TRACE_STEP = 1 // metros

const TRACE_EXCLUDE = /^(GPS Latitude|GPS Longitude|Lap Dist|Total Dist|Lap|Lap Time|Best LapTime|Best Sector1|Best Sector2|Current LapTime|Current Sector1|Current Sector2|Last Sector1|Last Sector2)$/

/**
 * Remuestrea una vuelta en una rejilla de distancia (1 m) para poder compararla
 * con cualquier otra vuelta del mismo circuito.
 */
export function buildLapTrace(
  src: AnalysisInput & { trackLength: number; id: string },
  lap: Lap,
  opts: { label: string; driver: string; color: string },
): LapTrace | null {
  const dt = 0.01
  const t0 = lap.start
  const t1 = lap.end
  const nT = Math.max(2, Math.floor((t1 - t0) / dt) + 1)
  const times = new Float64Array(nT)
  for (let i = 0; i < nT; i++) times[i] = t0 + i * dt
  const L = src.trackLength

  // distancia en cada instante
  const dist = new Float64Array(nT)
  const ld = src.channels['Lap Dist']
  if (ld && L > 0) {
    for (let i = 0; i < nT; i++) {
      const t = times[i]
      // interpolación con manejo del cruce de meta
      const x = (t - src.t0) * ld.freq
      const j = Math.max(0, Math.min(ld.data.length - 2, Math.floor(x)))
      let a = ld.data[j]
      let b = ld.data[j + 1]
      const frac = Math.min(1, Math.max(0, x - j))
      if (b - a < -L / 2) b += L
      else if (b - a > L / 2) a += L
      let d = a + (b - a) * frac
      const progress = (t - t0) / (t1 - t0)
      if (progress < 0.25 && d > L * 0.6) d -= L
      if (progress > 0.75 && d < L * 0.4) d += L
      dist[i] = d
    }
  } else {
    const spd = src.channels['Ground Speed']
    if (!spd) return null
    for (let i = 1; i < nT; i++) dist[i] = dist[i - 1] + (sampleChannel(spd, src.t0, times[i]) / 3.6) * dt
  }
  // monótona
  for (let i = 1; i < nT; i++) if (dist[i] < dist[i - 1]) dist[i] = dist[i - 1]
  const dStart = Math.max(0, dist[0])
  const dEnd = lap.complete && L > 0 ? L : dist[nT - 1]
  const nD = Math.max(2, Math.floor((dEnd - dStart) / TRACE_STEP) + 1)
  const grid = new Float64Array(nD)
  const tAt = new Float64Array(nD)
  let j = 0
  for (let k = 0; k < nD; k++) {
    const d = dStart + k * TRACE_STEP
    grid[k] = d
    while (j < nT - 2 && dist[j + 1] < d) j++
    const da = dist[j]
    const db = dist[j + 1]
    const f = db > da ? Math.min(1, Math.max(0, (d - da) / (db - da))) : 0
    tAt[k] = times[j] + f * dt
  }

  const channels: Record<string, Float32Array> = {}
  const units: Record<string, string> = {}
  const timeArr = new Float32Array(nD)
  for (let k = 0; k < nD; k++) timeArr[k] = tAt[k] - t0
  channels['Time'] = timeArr
  units['Time'] = 's'
  for (const key of Object.keys(src.channels)) {
    if (TRACE_EXCLUDE.test(key)) continue
    channels[key] = seriesAtTimes(src, key, tAt)
    units[key] = src.channels[key].unit
  }
  for (const key of Object.keys(src.events)) {
    const ev = src.events[key]
    if (TRACE_EXCLUDE.test(key) || ev.ts.length < 2) continue
    channels[key] = seriesAtTimes(src, key, tAt)
    units[key] = ev.unit
  }
  // coordenadas de mapa
  const lat = src.channels['GPS Latitude']
  const lon = src.channels['GPS Longitude']
  if (lat && lon) {
    const X = new Float32Array(nD)
    const Y = new Float32Array(nD)
    for (let k = 0; k < nD; k++) {
      const [x, y] = project(sampleChannel(lat, src.t0, tAt[k]), sampleChannel(lon, src.t0, tAt[k]))
      X[k] = x
      Y[k] = y
    }
    channels['X'] = X
    channels['Y'] = Y
  }

  return {
    id: `${src.id}#${lap.index}`,
    label: opts.label,
    driver: opts.driver,
    color: opts.color,
    lapTime: lap.time,
    sectors: lap.sectors,
    step: TRACE_STEP,
    dist: grid,
    channels,
    units,
    sessionId: src.id,
    lapIndex: lap.index,
    startT: lap.start,
  }
}

/** Valor de una traza en una distancia (interpolación lineal). */
export function traceAt(tr: LapTrace, key: string, d: number): number {
  const arr = tr.channels[key]
  if (!arr) return NaN
  const x = (d - tr.dist[0]) / tr.step
  if (x <= 0) return arr[0]
  if (x >= arr.length - 1) return arr[arr.length - 1]
  const i = Math.floor(x)
  if (isDiscrete(key)) return arr[Math.round(x)]
  return arr[i] + (arr[i + 1] - arr[i]) * (x - i)
}

/** Distancia a la que iba una traza en el instante `time` de su vuelta (el tiempo crece con la distancia). */
export function distAtTime(tr: LapTrace, time: number): number {
  const T = tr.channels['Time']
  if (!T || !T.length) return NaN
  if (time <= T[0]) return tr.dist[0]
  if (time >= T[T.length - 1]) return tr.dist[0] + (T.length - 1) * tr.step
  let lo = 0,
    hi = T.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (T[m] <= time) lo = m
    else hi = m
  }
  const f = T[hi] > T[lo] ? (time - T[lo]) / (T[hi] - T[lo]) : 0
  return tr.dist[0] + (lo + f) * tr.step
}

/** Remuestrea una traza sobre una rejilla de distancia común. */
export function traceOnGrid(tr: LapTrace, key: string, grid: ArrayLike<number>): Float32Array {
  const out = new Float32Array(grid.length)
  const arr = tr.channels[key]
  if (!arr) return out.fill(NaN)
  const last = tr.dist[0] + (arr.length - 1) * tr.step
  for (let i = 0; i < grid.length; i++) out[i] = grid[i] > last + tr.step ? NaN : traceAt(tr, key, grid[i])
  return out
}

/** Delta de tiempo de `tr` respecto a `ref` en cada punto de la rejilla. */
export function deltaOnGrid(tr: LapTrace, ref: LapTrace, grid: ArrayLike<number>): Float32Array {
  const a = traceOnGrid(tr, 'Time', grid)
  const b = traceOnGrid(ref, 'Time', grid)
  const out = new Float32Array(grid.length)
  for (let i = 0; i < grid.length; i++) out[i] = a[i] - b[i]
  return out
}

// ---------- bordes reales de la pista ----------

export interface TrackOutline {
  cx: Float32Array
  cy: Float32Array
  lx: Float32Array
  ly: Float32Array
  rx: Float32Array
  ry: Float32Array
}

/**
 * Reconstruye el trazado (eje central y bordes) a partir de todas las vueltas limpias.
 * Cada vuelta se interpola por distancia (cada 2 m) y luego se promedian todas:
 *  - eje = posición del coche − Path Lateral (positivo = derecha) sobre la normal
 *  - ancho de cada lado = Track Edge del lado por el que circula el coche
 * Los anchos se suavizan con una gaussiana amplia para obtener bordes limpios.
 */
export function buildTrackOutline(src: AnalysisInput, laps: Lap[], trackLength: number): TrackOutline | null {
  const lat = src.channels['GPS Latitude']
  const lon = src.channels['GPS Longitude']
  const ld = src.channels['Lap Dist']
  const pl = src.channels['Path Lateral']
  const te = src.channels['Track Edge']
  if (!lat || !lon || !ld || !pl || !te || trackLength <= 0) return null
  const BIN = 2
  const nb = Math.ceil(trackLength / BIN)
  const sx = new Float64Array(nb), sy = new Float64Array(nb), cnt = new Float64Array(nb)
  const wL: number[][] = Array.from({ length: nb }, () => [])
  const wR: number[][] = Array.from({ length: nb }, () => [])
  const n = Math.min(lat.data.length, lon.data.length, ld.data.length, pl.data.length, te.data.length)
  const freq = lat.freq
  const X = new Float64Array(n), Y = new Float64Array(n)
  for (let i = 0; i < n; i++) [X[i], Y[i]] = project(lat.data[i], lon.data[i])

  // centro (CX, CY) de cada muestra
  const CX = new Float64Array(n), CY = new Float64Array(n)
  for (let i = 1; i < n - 1; i++) {
    const dx = X[i + 1] - X[i - 1], dy = Y[i + 1] - Y[i - 1]
    const L = Math.hypot(dx, dy) || 1
    CX[i] = X[i] - pl.data[i] * (dy / L)
    CY[i] = Y[i] - pl.data[i] * (-dx / L)
  }
  for (const lap of laps) {
    if (!lap.complete || lap.pitIn || lap.pitOut) continue
    const a = Math.max(1, Math.ceil((lap.start - src.t0) * freq) + 1)
    const b = Math.min(n - 2, Math.floor((lap.end - src.t0) * freq) - 1)
    for (let i = a; i < b; i++) {
      const d0 = ld.data[i], d1 = ld.data[i + 1]
      if (!(d1 > d0) || d1 - d0 > 60) continue // cruce de meta o salto
      // ¿la muestra está fuera de pista? entonces no aporta al ancho
      const offI = Math.abs(pl.data[i]) > Math.abs(te.data[i]) + 0.3
      const k0 = Math.ceil(d0 / BIN), k1 = Math.floor(d1 / BIN)
      for (let k = k0; k <= k1 && k < nb; k++) {
        if (k < 0) continue
        const f = (k * BIN - d0) / (d1 - d0)
        sx[k] += CX[i] + (CX[i + 1] - CX[i]) * f
        sy[k] += CY[i] + (CY[i + 1] - CY[i]) * f
        cnt[k]++
        if (!offI) {
          const e = te.data[i] + (te.data[i + 1] - te.data[i]) * f
          if (e > 1) wR[k].push(e)
          else if (e < -1) wL[k].push(-e)
        }
      }
    }
  }
  const median = (a: number[]) => {
    if (!a.length) return NaN
    a.sort((x, y) => x - y)
    return a[a.length >> 1]
  }
  const idx: number[] = []
  for (let k = 0; k < nb; k++) if (cnt[k]) idx.push(k)
  const m = idx.length
  if (m < 50) return null
  const rawX = idx.map((k) => sx[k] / cnt[k])
  const rawY = idx.map((k) => sy[k] / cnt[k])
  const rawL = idx.map((k) => median(wL[k]))
  const rawR = idx.map((k) => median(wR[k]))
  // gaussiana circular que ignora huecos (NaN)
  const gauss = (a: number[], sigma: number, fallback: number[] | null) => {
    const w = Math.ceil(sigma * 3)
    const ker = Array.from({ length: 2 * w + 1 }, (_, j) => Math.exp(-((j - w) ** 2) / (2 * sigma * sigma)))
    const out = new Float32Array(m)
    for (let i = 0; i < m; i++) {
      let s = 0, c = 0
      for (let j = -w; j <= w; j++) {
        let v = a[(i + j + m) % m]
        if (!Number.isFinite(v) && fallback) v = fallback[(i + j + m) % m]
        if (Number.isFinite(v)) { s += v * ker[j + w]; c += ker[j + w] }
      }
      out[i] = c ? s / c : 6
    }
    return out
  }
  const cx = gauss(rawX, 2, null), cy = gauss(rawY, 2, null)
  const WL = gauss(rawL, 12, rawR), WR = gauss(rawR, 12, rawL)
  const lx = new Float32Array(m), ly = new Float32Array(m), rx = new Float32Array(m), ry = new Float32Array(m)
  for (let i = 0; i < m; i++) {
    const j0 = (i - 3 + m) % m, j1 = (i + 3) % m
    const dx = cx[j1] - cx[j0], dy = cy[j1] - cy[j0]
    const L = Math.hypot(dx, dy) || 1
    const nx = dy / L, ny = -dx / L
    rx[i] = cx[i] + nx * WR[i]; ry[i] = cy[i] + ny * WR[i]
    lx[i] = cx[i] - nx * WL[i]; ly[i] = cy[i] - ny * WL[i]
  }
  return { cx, cy, lx, ly, rx, ry }
}
