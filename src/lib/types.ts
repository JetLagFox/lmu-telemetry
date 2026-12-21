// Modelo de datos de LMU Telemetry.

export interface SessionMeta {
  driver: string
  track: string
  layout: string
  car: string
  carClass: string
  sessionType: string
  recordingTime: string // ISO (UTC)
  sessionTime: string // hora del día en el juego
  weather: string
  formatVersion: string
  sourceFile: string
}

export interface SetupEntry {
  key: string
  caption?: string
  value: string
}

/** Un canal muestreado a frecuencia fija: muestra i ocurre en t0 + i / freq. */
export interface Channel {
  key: string // nombre único, p. ej. "Tyres Wear FL"
  table: string // tabla de origen en el .duckdb
  unit: string
  freq: number
  group: string
  data: Float32Array
}

/** Un evento: valores que cambian en instantes concretos (marcha, vuelta, sector...). */
export interface EventSeries {
  key: string
  unit: string
  ts: Float64Array
  v: Float32Array
}

export interface Lap {
  index: number // posición en el array de vueltas
  number: number // número de vuelta (1 = primera)
  start: number // tiempo de sesión (s) del inicio cronometrado
  end: number
  time: number // tiempo de vuelta (s)
  sectors: [number, number, number] | null
  complete: boolean
  pitIn: boolean
  pitOut: boolean
  offTracks: number
  firstLap: boolean
  maxSpeed: number
  fuelUsed: number | null
}

export interface OffTrack {
  t: number
  duration: number
  wheels: number
}

export interface LogEvent {
  t: number // tiempo desde arranque del juego (s)
  kind: 'session' | 'contact' | 'penalty' | 'damage' | 'sector' | 'chat' | 'info' | 'pit'
  text: string
  self: boolean
}

export interface LogInfo {
  fileName: string
  gameVersion: string | null
  cpu: string | null
  events: LogEvent[]
  sessions: string[]
  /** segundos a sumar al tiempo de sesión para obtener el tiempo del log */
  offset?: number
}

export interface SessionSummary {
  id: string
  meta: SessionMeta
  t0: number
  t1: number
  trackLength: number
  laps: Lap[]
  bestLapIndex: number | null
  offTracks: OffTrack[]
  setup: SetupEntry[]
  log: LogInfo | null
  importedAt: number
  sizeBytes: number
}

export interface SessionData {
  id: string
  channels: Record<string, Channel>
  events: Record<string, EventSeries>
}

export interface LoadedSession extends SessionSummary {
  channels: Record<string, Channel>
  events: Record<string, EventSeries>
}

/** Vuelta autocontenida (exportable / compartible) muestreada por distancia. */
export interface SharedLap {
  format: 'lmu-lap@1'
  id: string
  driver: string
  track: string
  layout: string
  car: string
  carClass: string
  sessionType: string
  recordedAt: string
  gameVersion?: string
  lapTime: number
  sectors: [number, number, number] | null
  trackLength: number
  step: number // metros entre muestras
  distStart: number
  /** canal -> Float32Array codificado en base64, un valor por punto de distancia (incluye "Time" y "X"/"Y"). */
  channels: Record<string, string>
  units: Record<string, string>
}

/** Una vuelta preparada para análisis (propia o de referencia). */
export interface LapTrace {
  id: string
  label: string
  driver: string
  color: string
  lapTime: number
  sectors: [number, number, number] | null
  step: number
  dist: Float64Array
  channels: Record<string, Float32Array>
  units: Record<string, string>
  /** Si viene de una sesión cargada, permite volver al tiempo de sesión. */
  sessionId?: string
  lapIndex?: number
  startT?: number
}
