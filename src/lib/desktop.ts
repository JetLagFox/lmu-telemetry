// Integración con la app de escritorio (Electron). En la web, `desktop` es undefined y nada de esto se usa.
import { importFiles, mergeStoredStintsOnce, type ImportResult } from './importer'

export interface DesktopFile {
  name: string
  path: string
  size: number
  mtime: number
}

export interface DesktopConfig {
  telemetryDir: string
  logDir: string
}

interface DesktopApi {
  getConfig(): Promise<{ config: DesktopConfig | null; saved?: DesktopConfig | null; defaults: DesktopConfig & { found: boolean }; platform: string; version: string }>
  setConfig(cfg: DesktopConfig): Promise<{ ok: boolean; error?: 'telemetry' | 'log' }>
  pickFolder(title: string, defaultPath?: string): Promise<string | null>
  listFiles(): Promise<{ telemetry: DesktopFile[]; logs: DesktopFile[] }>
  readFile(path: string): Promise<Uint8Array>
  openExternal(url: string): Promise<void>
  onFilesChanged(cb: () => void): () => void
  getUpdate?(): Promise<UpdateState>
  installUpdate?(): Promise<void>
  checkUpdate?(): Promise<UpdateState>
  onUpdate?(cb: (s: UpdateState) => void): () => void
}

export interface UpdateState {
  state: 'idle' | 'checking' | 'none' | 'downloading' | 'ready' | 'available' | 'error'
  version?: string
  percent?: number
  url?: string
  message?: string
  checkedAt?: number
}

export const desktop = (window as unknown as { lmuDesktop?: DesktopApi }).lmuDesktop
export const isDesktop = !!desktop

// ---------- estado de sincronización (observable) ----------
export interface SyncState {
  running: boolean
  current: string | null
  done: number
  total: number
  /** ficheros que aún se están escribiendo (partida en curso) */
  waiting: number
  lastRun: number
  lastImported: ImportResult[]
  errors: ImportResult[]
  /** primera carga (al abrir o tras elegir carpetas): se muestra a pantalla completa */
  initial: boolean
}

let state: SyncState = { running: false, current: null, done: 0, total: 0, waiting: 0, lastRun: 0, lastImported: [], errors: [], initial: false }
const listeners = new Set<() => void>()
const set = (p: Partial<SyncState>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}
export const syncStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
}

// Índice de ficheros ya procesados: ruta -> "tamaño:fecha". Solo se vuelve a leer un fichero si cambia.
const KEY = 'lmu.desktop.synced'
const loadIndex = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}
const saveIndex = (ix: Record<string, string>) => localStorage.setItem(KEY, JSON.stringify(ix))
export const resetSyncIndex = () => localStorage.removeItem(KEY)

/** Un fichero que se modificó hace menos de esto probablemente lo está escribiendo el juego. */
const SETTLE_MS = 20_000

let running: Promise<void> | null = null
let again = false

/** Lee las carpetas configuradas e importa los ficheros nuevos o modificados. */
export function syncNow(opts: { initial?: boolean } = {}): Promise<void> {
  if (!desktop) return Promise.resolve()
  if (opts.initial) set({ initial: true })
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await runOnce()
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

async function runOnce() {
  const api = desktop!
  // una vez: unir los stints que se importaron por separado en versiones anteriores
  await mergeStoredStintsOnce()
  const index = loadIndex()
  const { telemetry, logs } = await api.listFiles()
  const now = Date.now()
  const sig = (f: DesktopFile) => `${f.size}:${Math.round(f.mtime)}`
  const changed = [...telemetry, ...logs].filter((f) => index[f.path] !== sig(f))
  const ready = changed.filter((f) => now - f.mtime > SETTLE_MS)
  set({ running: ready.length > 0, done: 0, total: ready.length, waiting: changed.length - ready.length, current: null })
  if (!ready.length) {
    set({ lastRun: now, initial: false })
    return
  }
  // telemetría antes que logs: los logs se asocian a sesiones ya importadas
  const imported: ImportResult[] = []
  const errors: ImportResult[] = []
  for (const f of [...ready.filter((f) => /\.duckdb$/i.test(f.name)), ...ready.filter((f) => !/\.duckdb$/i.test(f.name))]) {
    set({ current: f.name })
    let file: File
    try {
      const bytes = await api.readFile(f.path)
      file = new File([bytes as BlobPart], f.name, { lastModified: f.mtime })
    } catch {
      // bloqueado por el juego: se reintenta en la siguiente pasada
      set({ done: state.done + 1 })
      continue
    }
    const [res] = await importFiles([file], (_n, _p, msg) => set({ current: `${f.name} · ${msg}` }))
    if (res) (res.ok ? imported : errors).push(res)
    index[f.path] = sig(f)
    saveIndex(index)
    set({ done: state.done + 1 })
  }
  set({ running: false, current: null, lastRun: Date.now(), lastImported: imported, errors, initial: false })
}

let started = false
/** Arranca la sincronización automática: al abrir, al cambiar las carpetas y cada minuto. */
export function startAutoSync() {
  if (!desktop || started) return
  started = true
  syncNow({ initial: true })
  desktop.onFilesChanged(() => syncNow())
  setInterval(() => syncNow(), 60_000)
}
