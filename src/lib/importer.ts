import { parseTelemetryFile } from './parseTelemetry'
import { parseLog, logStartFromName } from './parseLog'
import { bestLapIndex, detectLaps, detectOffTracks, estimateTrackLength } from './analysis'
import { deleteSession, getSession, getSessionData, listSessions, saveSession, updateSummary } from './db'
import { mergeRecordings, sameGameSession, type Recording } from './merge'
import { t } from './i18n'
import type { SessionSummary } from './types'

export type ImportResult = { file: string; ok: boolean; message: string; sessionId?: string }

async function hashId(s: string) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf))
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function importTelemetry(file: File, onProgress?: (p: number, msg: string) => void): Promise<ImportResult> {
  const parsed = await parseTelemetryFile(file, onProgress)
  const ownId = await hashId(`${parsed.meta.driver}|${parsed.meta.track}|${parsed.meta.recordingTime}|${parsed.meta.sessionType}`)

  // Varios stints de la misma sesión llegan en ficheros distintos: se unen en una sola sesión.
  const all = await listSessions()
  const matches = all.filter((s) => s.id === ownId || sameGameSession(s, parsed)).sort((a, b) => a.t0 - b.t0)
  let rec: Recording = { t0: parsed.t0, t1: parsed.t1, channels: parsed.channels, events: parsed.events }
  let meta = parsed.meta
  let setup = parsed.setup
  let log = null as SessionSummary['log']
  if (matches.length) {
    onProgress?.(0.95, t('Uniendo los stints de la sesión'))
    let merged: Recording | null = null
    for (const m of matches) {
      const d = await getSessionData(m.id)
      if (!d) continue
      const r: Recording = { t0: m.t0, t1: m.t1, channels: d.channels, events: d.events }
      merged = merged ? mergeRecordings(merged, r) : r
      log = log ?? m.log
    }
    if (merged) rec = mergeRecordings(merged, rec)
    // los datos de la sesión (hora de grabación, coche…) son los de la primera grabación
    const first = matches[0]
    if (first.t0 < parsed.t0) {
      meta = { ...first.meta, sourceFile: [...new Set([...first.meta.sourceFile.split(' + '), parsed.meta.sourceFile])].join(' + ') }
      setup = first.setup.length ? first.setup : parsed.setup
    }
  }
  const id = matches.length && matches[0].t0 < parsed.t0 ? matches[0].id : ownId
  const input = { channels: rec.channels, events: rec.events, t0: rec.t0, t1: rec.t1, sessionType: meta.sessionType }
  const offTracks = detectOffTracks(input)
  const laps = detectLaps(input, offTracks)
  const trackLength = estimateTrackLength(input, laps)
  const existing = await getSession(id)
  const sizeBytes = Object.values(rec.channels).reduce((a, c) => a + c.data.byteLength, 0)
  const summary: SessionSummary = {
    id,
    meta,
    t0: rec.t0,
    t1: rec.t1,
    trackLength,
    laps,
    bestLapIndex: bestLapIndex(laps),
    offTracks,
    setup,
    log: existing?.log ?? log,
    importedAt: Date.now(),
    sizeBytes,
  }
  await saveSession(summary, { id, channels: rec.channels, events: rec.events })
  // las sesiones sueltas que ahora forman parte de esta se quitan de la lista
  for (const m of matches) if (m.id !== id) await deleteSession(m.id)
  onProgress?.(1, t('Listo'))
  return { file: file.name, ok: true, message: `${parsed.meta.track} · ${t('{n} vueltas', { n: laps.length })}`, sessionId: id }
}

/**
 * Un log cubre todo el tiempo que el juego estuvo abierto (puede abarcar varias sesiones).
 * Se asocia a las sesiones grabadas durante ese intervalo.
 */
export async function importLog(file: File): Promise<ImportResult> {
  const text = await file.text()
  const start = logStartFromName(file.name)
  const sessions = await listSessions()
  const preview = parseLog(file.name, text)
  // Duración del log: última marca de tiempo del fichero
  const times = text.slice(-4000).match(/([\d.]+)s\s+\S+\s+\d+:/g) ?? []
  const lastT = times.length ? parseFloat(times[times.length - 1]) : preview.events.at(-1)?.t ?? 0
  const matches: SessionSummary[] = []
  if (start) {
    const s = start.getTime()
    const e = s + (lastT + 600) * 1000
    for (const ses of sessions) {
      const r = Date.parse(ses.meta.recordingTime)
      if (r >= s - 60_000 && r <= e) matches.push(ses)
    }
  }
  if (!matches.length) {
    return { file: file.name, ok: false, message: t('Este log cubre {min} min de juego y no coincide con ninguna sesión de telemetría importada. Importa primero el .duckdb correspondiente.', { min: Math.round(lastT / 60) }) }
  }
  for (const ses of matches) {
    ses.log = parseLog(file.name, text, ses.meta.driver)
    // Desplazamiento entre el reloj del log y el tiempo de sesión
    ses.log.offset = (Date.parse(ses.meta.recordingTime) - start!.getTime()) / 1000 - ses.t0
    await updateSummary(ses)
  }
  return { file: file.name, ok: true, message: t('Asociado a {n} sesión(es)', { n: matches.length }) }
}

export async function importFiles(files: File[], onProgress: (file: string, p: number, msg: string) => void): Promise<ImportResult[]> {
  const results: ImportResult[] = []
  // Primero telemetría, después logs (para poder asociarlos)
  const tele = files.filter((f) => /\.duckdb$/i.test(f.name))
  const logs = files.filter((f) => /\.(txt|log)$/i.test(f.name))
  const other = files.filter((f) => !tele.includes(f) && !logs.includes(f) && !/\.lmulap$/i.test(f.name))
  for (const f of tele) {
    try {
      results.push(await importTelemetry(f, (p, m) => onProgress(f.name, p, m)))
    } catch (e) {
      results.push({ file: f.name, ok: false, message: (e as Error).message })
    }
  }
  for (const f of logs) {
    onProgress(f.name, 0.5, t('Leyendo log'))
    try {
      results.push(await importLog(f))
    } catch (e) {
      results.push({ file: f.name, ok: false, message: (e as Error).message })
    }
  }
  for (const f of other) results.push({ file: f.name, ok: false, message: t('Formato no reconocido (usa .duckdb de Telemetry o .txt de Log)') })
  return results
}

/**
 * Une las sesiones ya importadas que en realidad son stints de la misma sesión de juego
 * (importadas antes de que la app supiera unirlas). Devuelve cuántas sesiones se han unido.
 */
export async function mergeStoredStints(): Promise<number> {
  const all = (await listSessions()).sort((a, b) => a.t0 - b.t0)
  const used = new Set<string>()
  let merged = 0
  for (const first of all) {
    if (used.has(first.id)) continue
    const group = all.filter((s) => !used.has(s.id) && (s.id === first.id || sameGameSession(first, s)))
    group.forEach((s) => used.add(s.id))
    if (group.length < 2) continue
    let rec: Recording | null = null
    for (const s of group) {
      const d = await getSessionData(s.id)
      if (!d) continue
      const r: Recording = { t0: s.t0, t1: s.t1, channels: d.channels, events: d.events }
      rec = rec ? mergeRecordings(rec, r) : r
    }
    if (!rec) continue
    const meta = { ...first.meta, sourceFile: [...new Set(group.flatMap((s) => s.meta.sourceFile.split(' + ')))].join(' + ') }
    const input = { channels: rec.channels, events: rec.events, t0: rec.t0, t1: rec.t1, sessionType: meta.sessionType }
    const offTracks = detectOffTracks(input)
    const laps = detectLaps(input, offTracks)
    const summary: SessionSummary = {
      ...first,
      meta,
      t0: rec.t0,
      t1: rec.t1,
      trackLength: estimateTrackLength(input, laps),
      laps,
      bestLapIndex: bestLapIndex(laps),
      offTracks,
      log: group.find((s) => s.log)?.log ?? null,
      sizeBytes: Object.values(rec.channels).reduce((a, c) => a + c.data.byteLength, 0),
    }
    await saveSession(summary, { id: first.id, channels: rec.channels, events: rec.events })
    for (const s of group) if (s.id !== first.id) await deleteSession(s.id)
    merged += group.length - 1
  }
  return merged
}

const STINTS_KEY = 'lmu.stintsMerged.v1'
let stintsOnce: Promise<number> | null = null
/** Une una sola vez (por navegador / instalación) los stints importados por separado con versiones anteriores. */
export function mergeStoredStintsOnce() {
  if (localStorage.getItem(STINTS_KEY)) return Promise.resolve(0)
  stintsOnce ??= mergeStoredStints()
    .catch(() => 0)
    .finally(() => localStorage.setItem(STINTS_KEY, '1'))
  return stintsOnce
}
