// Une grabaciones de la misma sesión de juego. Le Mans Ultimate empieza un fichero nuevo cada vez
// que sales del garaje, así que una sesión con varios stints llega repartida en varios .duckdb.
// Todos comparten el reloj de la sesión (GPS Time), de modo que basta con colocarlos en el mismo eje.
import type { Channel, EventSeries, SessionMeta } from './types'

export interface Recording {
  t0: number
  t1: number
  channels: Record<string, Channel>
  events: Record<string, EventSeries>
}

/** Instante (ms, UTC) en que empezó la sesión de juego: hora de grabación menos el tiempo de sesión que ya llevaba. */
export const sessionStartMs = (meta: SessionMeta, t0: number) => Date.parse(meta.recordingTime) - t0 * 1000

/** ¿Son dos grabaciones de la misma sesión de juego? */
export function sameGameSession(a: { meta: SessionMeta; t0: number }, b: { meta: SessionMeta; t0: number }) {
  const sa = sessionStartMs(a.meta, a.t0)
  const sb = sessionStartMs(b.meta, b.t0)
  return (
    Number.isFinite(sa) &&
    Number.isFinite(sb) &&
    Math.abs(sa - sb) < 30_000 &&
    a.meta.driver === b.meta.driver &&
    a.meta.track === b.meta.track &&
    a.meta.layout === b.meta.layout &&
    a.meta.sessionType === b.meta.sessionType &&
    a.meta.car === b.meta.car
  )
}

/**
 * Une dos grabaciones en un único eje de tiempo de sesión. Lo que no grabó ninguna (el rato en el
 * garaje) queda como NaN. Donde se solapan manda `b` (la más reciente: un fichero que ha crecido).
 */
export function mergeRecordings(a: Recording, b: Recording): Recording {
  const t0 = Math.min(a.t0, b.t0)
  const t1 = Math.max(a.t1, b.t1)
  const channels: Record<string, Channel> = {}
  for (const key of new Set([...Object.keys(a.channels), ...Object.keys(b.channels)])) {
    const ca = a.channels[key]
    const cb = b.channels[key]
    const base = cb ?? ca!
    const freq = base.freq
    const offA = ca ? Math.round((a.t0 - t0) * freq) : 0
    const offB = cb ? Math.round((b.t0 - t0) * freq) : 0
    const len = Math.max(ca ? offA + ca.data.length : 0, cb ? offB + cb.data.length : 0)
    const data = new Float32Array(len).fill(NaN)
    if (ca && ca.freq === freq) data.set(ca.data, offA)
    if (cb) data.set(cb.data, offB)
    channels[key] = { ...base, data }
  }
  const events: Record<string, EventSeries> = {}
  for (const key of new Set([...Object.keys(a.events), ...Object.keys(b.events)])) {
    const ea = a.events[key]
    const eb = b.events[key]
    const pts: [number, number][] = []
    // de `a` solo lo que queda fuera del tramo que cubre `b`
    if (ea) for (let i = 0; i < ea.ts.length; i++) if (!eb || ea.ts[i] < b.t0 || ea.ts[i] > b.t1) pts.push([ea.ts[i], ea.v[i]])
    if (eb) for (let i = 0; i < eb.ts.length; i++) pts.push([eb.ts[i], eb.v[i]])
    pts.sort((p, q) => p[0] - q[0])
    events[key] = {
      ...(eb ?? ea!),
      ts: Float64Array.from(pts, (p) => p[0]),
      v: Float32Array.from(pts, (p) => p[1]),
    }
  }
  return { t0, t1, channels, events }
}
