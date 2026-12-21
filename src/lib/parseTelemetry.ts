import { getDuckDB, duckdb } from './duck'
import { groupKeyOf, WHEELS } from './channels'
import { t } from './i18n'
import type { Channel, EventSeries, SessionMeta, SetupEntry } from './types'

export interface ParsedTelemetry {
  meta: SessionMeta
  setup: SetupEntry[]
  t0: number
  t1: number
  channels: Record<string, Channel>
  events: Record<string, EventSeries>
  sizeBytes: number
}

const SKIP_CHANNELS = new Set(['GPS Time'])

function q(name: string) {
  return '"' + name.replace(/"/g, '""') + '"'
}

function sqlStr(s: string) {
  return "'" + s.replace(/'/g, "''") + "'"
}

/** Lee un fichero .duckdb de LMU (UserData/Telemetry) dentro del navegador. */
export async function parseTelemetryFile(file: File, onProgress?: (p: number, msg: string) => void): Promise<ParsedTelemetry> {
  const db = await getDuckDB()
  const vname = `lmu_${Date.now()}_${Math.random().toString(36).slice(2)}.duckdb`
  await db.registerFileHandle(vname, file, duckdb.DuckDBDataProtocol.BROWSER_FILEREADER, true)
  const conn = await db.connect()
  const alias = 'lmu_' + Math.random().toString(36).slice(2, 8)
  try {
    onProgress?.(0.02, t('Abriendo base de datos'))
    await conn.query(`ATTACH ${sqlStr(vname)} AS ${alias} (READ_ONLY)`)

    const tables = new Map<string, string[]>()
    const colRows = await conn.query(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_catalog = ${sqlStr(alias)} ORDER BY table_name, ordinal_position`,
    )
    for (const r of colRows.toArray() as { table_name: string; column_name: string }[]) {
      const list = tables.get(r.table_name) ?? []
      list.push(r.column_name)
      tables.set(r.table_name, list)
    }
    if (!tables.has('channelsList') || !tables.has('metadata')) {
      throw new Error(t('El fichero no parece una telemetría de Le Mans Ultimate (faltan channelsList/metadata).'))
    }

    const metaRows = (await conn.query(`SELECT key, value FROM ${alias}.metadata`)).toArray() as { key: string; value: string }[]
    const md: Record<string, string> = {}
    for (const r of metaRows) md[String(r.key)] = String(r.value ?? '')

    const meta: SessionMeta = {
      driver: md.DriverName || t('Piloto'),
      track: md.TrackName || t('Circuito desconocido'),
      layout: md.TrackLayout || md.TrackName || '',
      car: md.CarName || '',
      carClass: md.CarClass || '',
      sessionType: md.SessionType || '',
      recordingTime: normaliseRecording(md.RecordingTime),
      sessionTime: md.SessionTime || '',
      weather: md.WeatherConditions || '',
      formatVersion: md.Version || '',
      sourceFile: file.name,
    }
    const setup = parseSetup(md.CarSetup)

    const chList = (await conn.query(`SELECT channelName, frequency, unit FROM ${alias}.channelsList`)).toArray() as {
      channelName: string
      frequency: number
      unit: string
    }[]
    const evList = tables.has('eventsList')
      ? ((await conn.query(`SELECT eventName, unit FROM ${alias}.eventsList`)).toArray() as { eventName: string; unit: string }[])
      : []

    const total = chList.length + evList.length
    let done = 0
    let sizeBytes = 0
    const channels: Record<string, Channel> = {}
    let t0 = NaN

    if (tables.has('GPS Time')) {
      const r = await conn.query(`SELECT CAST(value AS DOUBLE) AS v FROM ${alias}.${q('GPS Time')} LIMIT 1`)
      const first = r.toArray()[0] as { v: number } | undefined
      if (first) t0 = Number(first.v)
    }

    for (const ch of chList) {
      const name = String(ch.channelName)
      done++
      if (SKIP_CHANNELS.has(name) || !tables.has(name)) continue
      onProgress?.(0.05 + 0.85 * (done / total), name)
      const cols = tables.get(name)!.filter((c) => c !== 'ts')
      const select = cols.map((c) => `COALESCE(CAST(${q(c)} AS FLOAT), 'nan'::FLOAT) AS ${q(c)}`).join(', ')
      const res = await conn.query(`SELECT ${select} FROM ${alias}.${q(name)}`)
      const freq = Number(ch.frequency) || 1
      cols.forEach((c, i) => {
        const key = cols.length === 4 ? `${name} ${WHEELS[i]}` : cols.length === 1 ? name : `${name} ${c}`
        const vec = res.getChild(c)!
        const data = toFloat32(vec.toArray())
        sizeBytes += data.byteLength
        channels[key] = { key, table: name, unit: String(ch.unit ?? ''), freq, group: groupKeyOf(key), data }
      })
    }

    const events: Record<string, EventSeries> = {}
    for (const ev of evList) {
      const name = String(ev.eventName)
      done++
      if (!tables.has(name)) continue
      onProgress?.(0.05 + 0.85 * (done / total), name)
      const cols = tables.get(name)!.filter((c) => c !== 'ts')
      const select = cols.map((c) => `COALESCE(CAST(${q(c)} AS FLOAT), 'nan'::FLOAT) AS ${q(c)}`).join(', ')
      const res = await conn.query(`SELECT CAST(ts AS DOUBLE) AS ts, ${select} FROM ${alias}.${q(name)} ORDER BY ts`)
      const ts = Float64Array.from(res.getChild('ts')!.toArray() as ArrayLike<number>)
      cols.forEach((c, i) => {
        const key = cols.length === 4 ? `${name} ${WHEELS[i]}` : cols.length === 1 ? name : `${name} ${c}`
        events[key] = { key, unit: String(ev.unit ?? ''), ts, v: toFloat32(res.getChild(c)!.toArray()) }
      })
    }

    if (!Number.isFinite(t0)) {
      const lap = events['Lap']
      t0 = lap && lap.ts.length ? lap.ts[0] : 0
    }
    let t1 = t0
    for (const ch of Object.values(channels)) t1 = Math.max(t1, t0 + ch.data.length / ch.freq)

    onProgress?.(0.95, t('Analizando vueltas'))
    return { meta, setup, t0, t1, channels, events, sizeBytes }
  } finally {
    try {
      await conn.query(`DETACH ${alias}`)
    } catch {
      /* ignore */
    }
    await conn.close()
    await db.dropFile(vname).catch(() => {})
  }
}

function toFloat32(arr: unknown): Float32Array {
  if (arr instanceof Float32Array) return arr.slice()
  const a = arr as ArrayLike<number>
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i++) out[i] = Number(a[i])
  return out
}

function normaliseRecording(s: string | undefined): string {
  if (!s) return new Date().toISOString()
  // 2026-12-20T19_05_57Z -> 2026-12-20T19:05:57Z
  const m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})_(\d{2})_(\d{2})Z?$/)
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z` : s
}

function parseSetup(json: string | undefined): SetupEntry[] {
  if (!json) return []
  try {
    const obj = JSON.parse(json) as Record<string, { key?: string; caption?: string; stringValue?: string; available?: boolean }>
    return Object.entries(obj)
      .filter(([, v]) => v && v.available !== false && v.stringValue !== undefined)
      .map(([k, v]) => ({ key: k, caption: v.caption, value: String(v.stringValue).trim() }))
  } catch {
    return []
  }
}
