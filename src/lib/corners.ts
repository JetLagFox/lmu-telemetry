// Curvas detectadas a partir de la trazada: vértice, punto de giro, dirección y referencias de frenada.
// Los datos del juego no traen curvas ni carteles: todo se calcula con la geometría y la velocidad.
import type { LapTrace } from './types'
import type { TrackOutline } from './analysis'

export interface Corner {
  /** T1, T2… en orden de vuelta */
  n: number
  /** distancia de vuelta del vértice (velocidad mínima) */
  apex: number
  /** distancia donde empieza el giro: los carteles miden hasta aquí */
  turnIn: number
  /** fin aproximado de la curva */
  exit: number
  dir: 'L' | 'R'
  /** frenada o pérdida de velocidad grande: lleva carteles */
  major: boolean
}

export interface CornerLapInfo {
  /** distancia de vuelta donde empieza la frenada (null = sin frenar, solo levantar) */
  brakeAt: number | null
  /** metros entre el inicio de la frenada y el punto de giro */
  brakeToTurnIn: number | null
  entrySpeed: number
  minSpeed: number
  gear: number
}

function smooth(a: ArrayLike<number>, sigma: number): Float64Array {
  const n = a.length
  const r = Math.ceil(sigma * 3)
  const w: number[] = []
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)))
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0,
      ws = 0
    for (let k = -r; k <= r; k++) {
      const j = i + k
      if (j < 0 || j >= n || !Number.isFinite(a[j])) continue
      s += a[j] * w[k + r]
      ws += w[k + r]
    }
    out[i] = ws ? s / ws : NaN
  }
  return out
}

/** Curvatura con signo (rad/m, positivo = izquierda) a lo largo de la traza. */
export function curvature(tr: LapTrace): Float64Array {
  const X = tr.channels['X'],
    Y = tr.channels['Y']
  const n = tr.dist.length
  const head = new Float64Array(n)
  const h = Math.max(1, Math.round(4 / tr.step))
  let prev = 0
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - h),
      b = Math.min(n - 1, i + h)
    let th = Math.atan2(Y[b] - Y[a], X[b] - X[a])
    // desenrollar
    while (th - prev > Math.PI) th -= 2 * Math.PI
    while (th - prev < -Math.PI) th += 2 * Math.PI
    head[i] = th
    prev = th
  }
  const k = new Float64Array(n)
  for (let i = 1; i < n - 1; i++) k[i] = (head[i + 1] - head[i - 1]) / (2 * tr.step)
  return smooth(k, 6 / tr.step)
}

/** Detecta las curvas de una vuelta de referencia. */
export function detectCorners(tr: LapTrace): Corner[] {
  const v = tr.channels['Ground Speed']
  if (!v || !tr.channels['X']) return []
  const n = tr.dist.length
  const st = tr.step
  const vs = smooth(v, 4 / st)
  const k = curvature(tr)
  const brake = tr.channels['Brake Pos']
  const win = Math.round(60 / st)

  // mínimos locales de velocidad con suficiente caída respecto a la recta anterior
  const cands: { i: number; drop: number }[] = []
  for (let i = 1; i < n - 1; i++) {
    let isMin = true
    for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++)
      if (vs[j] < vs[i]) {
        isMin = false
        break
      }
    if (!isMin) continue
    let pre = vs[i]
    for (let j = Math.max(0, i - Math.round(300 / st)); j < i; j++) pre = Math.max(pre, vs[j])
    const drop = pre - vs[i]
    if (drop >= 10) cands.push({ i, drop })
  }
  // fusiona mínimos muy próximos (zona plana)
  const apexes: typeof cands = []
  for (const c of cands) {
    const last = apexes[apexes.length - 1]
    if (last && (c.i - last.i) * st < 80) {
      if (vs[c.i] < vs[last.i]) apexes[apexes.length - 1] = c
    } else apexes.push(c)
  }

  const corners: Corner[] = []
  let prevApex = -Infinity
  for (const { i, drop } of apexes) {
    // pico de curvatura alrededor del vértice
    let peak = 0,
      sum = 0
    for (let j = Math.max(0, i - Math.round(40 / st)); j <= Math.min(n - 1, i + Math.round(40 / st)); j++) {
      peak = Math.max(peak, Math.abs(k[j]))
      sum += k[j]
    }
    if (peak < 0.004) continue // casi recta (chicane muy abierta o ruido)
    let a = i
    const lim = Math.max(0, i - Math.round(160 / st))
    while (a > lim && Math.abs(k[a]) > peak * 0.3) a--
    let b = i
    const limB = Math.min(n - 1, i + Math.round(160 / st))
    while (b < limB && Math.abs(k[b]) > peak * 0.3) b++
    let maxBrake = 0
    if (brake) for (let j = Math.max(0, a - Math.round(300 / st)); j <= i; j++) maxBrake = Math.max(maxBrake, brake[j])
    const turnIn = Math.max(tr.dist[a], prevApex + 20)
    corners.push({
      n: 0,
      apex: tr.dist[i],
      turnIn,
      exit: tr.dist[b],
      dir: sum > 0 ? 'L' : 'R',
      major: drop >= 25 || maxBrake >= 30,
    })
    prevApex = tr.dist[i]
  }
  corners.forEach((c, j) => (c.n = j + 1))
  return corners
}

const idx = (tr: LapTrace, d: number) => Math.max(0, Math.min(tr.dist.length - 1, Math.round((d - tr.dist[0]) / tr.step)))

/** Referencias de una vuelta concreta en una curva. */
export function cornerLapInfo(tr: LapTrace, c: Corner, prev?: Corner): CornerLapInfo {
  const v = tr.channels['Ground Speed']
  const brake = tr.channels['Brake Pos']
  const gear = tr.channels['Gear']
  const iTurn = idx(tr, c.turnIn)
  const iApex = idx(tr, c.apex)
  const from = idx(tr, Math.max(c.turnIn - 400, prev ? prev.apex + 30 : -Infinity))
  // zona de frenada: el tramo de freno más fuerte antes del vértice
  let brakeAt: number | null = null
  if (brake) {
    let best = -1,
      bv = 0
    for (let j = from; j <= iApex; j++)
      if (brake[j] > bv) {
        bv = brake[j]
        best = j
      }
    if (bv >= 5) {
      let s = best
      let gap = 0
      while (s > from) {
        if (brake[s - 1] > 3) gap = 0
        else if (++gap * tr.step > 6) break
        s--
      }
      s += gap
      brakeAt = tr.dist[s]
    }
  }
  let minV = Infinity,
    iMin = iApex
  for (let j = Math.max(0, iTurn - Math.round(40 / tr.step)); j <= idx(tr, c.exit); j++)
    if (v && v[j] < minV) {
      minV = v[j]
      iMin = j
    }
  const iEntry = brakeAt != null ? idx(tr, brakeAt) : iTurn
  return {
    brakeAt,
    brakeToTurnIn: brakeAt != null ? Math.round(c.turnIn - brakeAt) : null,
    entrySpeed: v ? v[iEntry] : NaN,
    minSpeed: Number.isFinite(minV) ? minV : NaN,
    gear: gear ? Math.round(gear[iMin]) : NaN,
  }
}

/** Curva que viene a continuación (o en la que se está) para una distancia de vuelta. */
export function cornerAhead(corners: Corner[], d: number): Corner | null {
  for (const c of corners) if (d <= c.exit) return c
  return null
}

/** Punto del borde exterior de la pista a una distancia de vuelta (para los carteles). */
export function outsideEdgeAt(outline: TrackOutline, d: number, trackLength: number, dir: 'L' | 'R'): [number, number] | null {
  const nb = outline.cx.length
  if (!nb || !trackLength) return null
  const i = (((Math.round(d / 2) % nb) + nb) % nb) as number
  const j = (i + 2) % nb
  const hx = outline.cx[j] - outline.cx[i],
    hy = outline.cy[j] - outline.cy[i]
  // ¿el borde "l" está a la izquierda del sentido de marcha?
  const lIsLeft = hx * (outline.ly[i] - outline.cy[i]) - hy * (outline.lx[i] - outline.cx[i]) > 0
  // curva a la derecha → carteles a la izquierda, y viceversa
  const wantLeft = dir === 'R'
  const useL = wantLeft === lIsLeft
  const ex = useL ? outline.lx[i] : outline.rx[i]
  const ey = useL ? outline.ly[i] : outline.ry[i]
  // un poco por fuera del borde
  const ox = ex - outline.cx[i],
    oy = ey - outline.cy[i]
  const len = Math.hypot(ox, oy) || 1
  return [ex + (ox / len) * 4, ey + (oy / len) * 4]
}

/** Los dos bordes de la pista a una distancia de vuelta, y un punto por fuera del exterior para la etiqueta. */
export function crossLineAt(
  outline: TrackOutline,
  d: number,
  dir: 'L' | 'R',
): { ax: number; ay: number; bx: number; by: number; tx: number; ty: number } | null {
  const nb = outline.cx.length
  if (!nb) return null
  const i = ((Math.round(d / 2) % nb) + nb) % nb
  const j = (i + 2) % nb
  const hx = outline.cx[j] - outline.cx[i],
    hy = outline.cy[j] - outline.cy[i]
  const lIsLeft = hx * (outline.ly[i] - outline.cy[i]) - hy * (outline.lx[i] - outline.cx[i]) > 0
  const useL = (dir === 'R') === lIsLeft // borde exterior
  const ox = useL ? outline.lx[i] : outline.rx[i],
    oy = useL ? outline.ly[i] : outline.ry[i]
  const ix = useL ? outline.rx[i] : outline.lx[i],
    iy = useL ? outline.ry[i] : outline.ly[i]
  const vx = ox - ix,
    vy = oy - iy
  const len = Math.hypot(vx, vy) || 1
  return { ax: ix, ay: iy, bx: ox, by: oy, tx: ox + (vx / len) * 9, ty: oy + (vy / len) * 9 }
}
