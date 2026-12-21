import { openDB, type IDBPDatabase } from 'idb'
import type { SessionData, SessionSummary, SharedLap } from './types'

// Todo se guarda en el propio navegador (IndexedDB): sin servidor, sin coste.
let dbp: Promise<IDBPDatabase> | null = null

function db() {
  if (!dbp) {
    dbp = openDB('lmu-telemetry', 1, {
      upgrade(d) {
        d.createObjectStore('sessions', { keyPath: 'id' })
        d.createObjectStore('data', { keyPath: 'id' })
        d.createObjectStore('refs', { keyPath: 'id' })
      },
    })
  }
  return dbp
}

export async function listSessions(): Promise<SessionSummary[]> {
  const all = (await (await db()).getAll('sessions')) as SessionSummary[]
  return all.sort((a, b) => b.meta.recordingTime.localeCompare(a.meta.recordingTime))
}

export async function getSession(id: string): Promise<SessionSummary | undefined> {
  return (await db()).get('sessions', id)
}

export async function getSessionData(id: string): Promise<SessionData | undefined> {
  return (await db()).get('data', id)
}

export async function saveSession(summary: SessionSummary, data: SessionData) {
  const d = await db()
  const tx = d.transaction(['sessions', 'data'], 'readwrite')
  await tx.objectStore('sessions').put(summary)
  await tx.objectStore('data').put(data)
  await tx.done
}

export async function updateSummary(summary: SessionSummary) {
  await (await db()).put('sessions', summary)
}

export async function deleteSession(id: string) {
  const d = await db()
  const tx = d.transaction(['sessions', 'data'], 'readwrite')
  await tx.objectStore('sessions').delete(id)
  await tx.objectStore('data').delete(id)
  await tx.done
}

export async function listRefs(): Promise<SharedLap[]> {
  return (await (await db()).getAll('refs')) as SharedLap[]
}

export async function saveRef(lap: SharedLap) {
  await (await db()).put('refs', lap)
}

export async function deleteRef(id: string) {
  await (await db()).delete('refs', id)
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null
  const e = await navigator.storage.estimate()
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 }
}
