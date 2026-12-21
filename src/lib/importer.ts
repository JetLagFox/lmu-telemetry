import { parseTelemetryFile } from './parseTelemetry'
import { parseLog, logStartFromName } from './parseLog'
import { bestLapIndex, detectLaps, detectOffTracks, estimateTrackLength } from './analysis'
import { getSession, listSessions, saveSession, updateSummary } from './db'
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
  const id = await hashId(`${parsed.meta.driver}|${parsed.meta.track}|${parsed.meta.recordingTime}|${parsed.meta.sessionType}`)
  const input = { channels: parsed.channels, events: parsed.events, t0: parsed.t0, t1: parsed.t1, sessionType: parsed.meta.sessionType }
  const offTracks = detectOffTracks(input)
  const laps = detectLaps(input, offTracks)
  const trackLength = estimateTrackLength(input, laps)
  const existing = await getSession(id)
  const summary: SessionSummary = {
    id,
    meta: parsed.meta,
    t0: parsed.t0,
    t1: parsed.t1,
    trackLength,
    laps,
    bestLapIndex: bestLapIndex(laps),
    offTracks,
    setup: parsed.setup,
    log: existing?.log ?? null,
    importedAt: Date.now(),
    sizeBytes: parsed.sizeBytes,
  }
  await saveSession(summary, { id, channels: parsed.channels, events: parsed.events })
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
