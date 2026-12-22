// Estado de las actualizaciones de la app de escritorio, compartido por el aviso y la pantalla de carpetas.
import { useEffect, useState } from 'react'
import { desktop, type UpdateState } from './desktop'

let state: UpdateState = { state: 'idle' }
const listeners = new Set<(s: UpdateState) => void>()
let wired = false
const wire = () => {
  if (wired || !desktop) return
  wired = true
  const set = (s: UpdateState) => {
    state = s
    listeners.forEach((l) => l(s))
  }
  desktop.getUpdate?.().then(set)
  desktop.onUpdate?.(set)
}

export function useUpdate() {
  const [s, setS] = useState(state)
  useEffect(() => {
    wire()
    listeners.add(setS)
    setS(state)
    return () => void listeners.delete(setS)
  }, [])
  return s
}

export const checkForUpdate = () => desktop?.checkUpdate?.()
