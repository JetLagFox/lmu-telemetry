import { t } from './i18n'
import { buildLapTrace } from './analysis'
import { fmtLap } from './format'
import type { LapTrace, LoadedSession } from './types'

const cache = new Map<string, LapTrace>()

export function lapTrace(session: LoadedSession, lapIndex: number, color: string, label?: string): LapTrace | null {
  const key = `${session.id}#${lapIndex}`
  let tr = cache.get(key)
  if (!tr) {
    const lap = session.laps[lapIndex]
    if (!lap) return null
    const built = buildLapTrace({ ...session, sessionType: session.meta.sessionType }, lap, {
      label: '',
      driver: session.meta.driver,
      color,
    })
    if (!built) return null
    tr = built
    cache.set(key, tr)
    while (cache.size > 16) cache.delete(cache.keys().next().value!)
  }
  const lap = session.laps[lapIndex]
  return { ...tr, color, label: label ?? `${t("V{n}", { n: lap.number })} · ${fmtLap(lap.time)}` }
}
