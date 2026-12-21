// Silueta del circuito para miniaturas: el eje central reducido a ~160 puntos y normalizado.
// Se calcula una vez por trazado (cargando una sesión) y se guarda en localStorage.
import { useEffect, useState } from 'react'
import { buildTrackOutline } from './analysis'
import { loadSession } from '../pages/SessionPage'

export interface TrackShape {
  /** puntos normalizados en una caja de 100 de lado mayor (y hacia abajo, como SVG) */
  pts: [number, number][]
  w: number
  h: number
}

const KEY = 'lmu.shape.v1.'
const mem = new Map<string, TrackShape | null>()
const pending = new Map<string, Promise<TrackShape | null>>()
// una carga a la vez: cada sesión pesa varios MB
let queue: Promise<unknown> = Promise.resolve()

function read(layout: string): TrackShape | null | undefined {
  if (mem.has(layout)) return mem.get(layout)
  try {
    const raw = localStorage.getItem(KEY + layout)
    if (raw) {
      const s = JSON.parse(raw) as TrackShape
      mem.set(layout, s)
      return s
    }
  } catch {
    /* caché corrupta: se recalcula */
  }
  return undefined
}

async function compute(layout: string, sessionId: string): Promise<TrackShape | null> {
  const s = await loadSession(sessionId)
  if (!s) return null
  const o = buildTrackOutline({ ...s, sessionType: s.meta.sessionType }, s.laps, s.trackLength)
  if (!o || o.cx.length < 20) return null
  const n = o.cx.length
  const step = Math.max(1, Math.floor(n / 160))
  const raw: [number, number][] = []
  for (let i = 0; i < n; i += step) raw.push([o.cx[i], -o.cy[i]])
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const [x, y] of raw) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const k = 100 / Math.max(maxX - minX, maxY - minY, 1)
  const shape: TrackShape = {
    pts: raw.map(([x, y]) => [Math.round((x - minX) * k * 10) / 10, Math.round((y - minY) * k * 10) / 10]),
    w: Math.round((maxX - minX) * k * 10) / 10,
    h: Math.round((maxY - minY) * k * 10) / 10,
  }
  try {
    localStorage.setItem(KEY + layout, JSON.stringify(shape))
  } catch {
    /* sin espacio: solo en memoria */
  }
  return shape
}

/** Silueta del trazado; la calcula en segundo plano con la sesión indicada si no está guardada. */
export function useTrackShape(layout: string, sessionId: string | undefined): TrackShape | null {
  const [shape, setShape] = useState<TrackShape | null>(() => read(layout) ?? null)
  useEffect(() => {
    const cached = read(layout)
    if (cached !== undefined) {
      setShape(cached)
      return
    }
    if (!sessionId) return
    let alive = true
    let p = pending.get(layout)
    if (!p) {
      p = queue.then(() => compute(layout, sessionId)).catch(() => null)
      queue = p
      pending.set(layout, p)
    }
    p.then((s) => {
      mem.set(layout, s)
      if (alive) setShape(s)
    })
    return () => {
      alive = false
    }
  }, [layout, sessionId])
  return shape
}
