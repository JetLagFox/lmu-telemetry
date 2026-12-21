import { useSyncExternalStore } from 'react'

// Cursor compartido entre gráficas, mapa y panel de datos.
// En modo vuelta x = distancia (m); en modo sesión x = tiempo de sesión (s).
type Listener = () => void

export interface CursorState {
  x: number | null
  source: string
}

let state: CursorState = { x: null, source: '' }
const listeners = new Set<Listener>()

export const cursor = {
  get: () => state,
  set(x: number | null, source: string) {
    if (x === state.x || (x != null && !Number.isFinite(x))) return
    state = { x, source }
    listeners.forEach((l) => l())
  },
  subscribe(l: Listener) {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
}

export function useCursor(): CursorState {
  return useSyncExternalStore(cursor.subscribe, cursor.get)
}

/** Rango x visible (zoom) compartido. */
type Range = [number, number] | null
let range: Range = null
const rangeListeners = new Set<Listener>()
export const xRange = {
  get: () => range,
  set(r: Range) {
    if (r === range || (r && range && r[0] === range[0] && r[1] === range[1])) return
    range = r
    rangeListeners.forEach((l) => l())
  },
  subscribe(l: Listener) {
    rangeListeners.add(l)
    return () => void rangeListeners.delete(l)
  },
}

export function useXRange(): Range {
  return useSyncExternalStore(xRange.subscribe, xRange.get)
}
