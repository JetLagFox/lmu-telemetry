import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { decodeSharedLap, encodeSharedLap } from './share'
import { t } from './i18n'
import type { SharedLap } from './types'

// Comunidad opcional: si se configura un proyecto Supabase (plan gratuito) los usuarios
// pueden publicar vueltas y comparar con las de otros. Sin configurar, la app funciona 100% local.
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let client: SupabaseClient | null = null
export const communityEnabled = !!(URL_ && KEY)

function sb() {
  if (!communityEnabled) throw new Error(t('La comunidad no está configurada en este despliegue'))
  if (!client) client = createClient(URL_!, KEY!)
  return client
}

async function ensureUser() {
  const c = sb()
  const { data } = await c.auth.getSession()
  if (data.session) return data.session.user
  const { data: d2, error } = await c.auth.signInAnonymously()
  if (error) throw error
  return d2.user!
}

export interface CommunityLap {
  id: string
  created_at: string
  driver: string
  track: string
  layout: string
  car: string | null
  car_class: string | null
  session_type: string | null
  lap_time: number
  sectors: number[] | null
  game_version: string | null
  file_path: string
  owner: string
}

export async function listCommunityLaps(filter: { track?: string; layout?: string; carClass?: string }): Promise<CommunityLap[]> {
  let q = sb().from('laps').select('*').order('lap_time', { ascending: true }).limit(200)
  if (filter.track) q = q.eq('track', filter.track)
  if (filter.layout) q = q.eq('layout', filter.layout)
  if (filter.carClass) q = q.eq('car_class', filter.carClass)
  const { data, error } = await q
  if (error) throw error
  return data as CommunityLap[]
}

export async function publishLap(lap: SharedLap): Promise<void> {
  const user = await ensureUser()
  const c = sb()
  const path = `${user.id}/${crypto.randomUUID()}.lmulap`
  const up = await c.storage.from('laps').upload(path, new Blob([encodeSharedLap(lap) as BlobPart]), { contentType: 'application/octet-stream' })
  if (up.error) throw up.error
  const { error } = await c.from('laps').insert({
    driver: lap.driver.slice(0, 40),
    track: lap.track,
    layout: lap.layout,
    car: lap.car,
    car_class: lap.carClass,
    session_type: lap.sessionType,
    lap_time: lap.lapTime,
    sectors: lap.sectors,
    game_version: lap.gameVersion ?? null,
    recorded_at: lap.recordedAt,
    file_path: path,
  })
  if (error) throw error
}

export async function downloadCommunityLap(row: CommunityLap): Promise<SharedLap> {
  const { data, error } = await sb().storage.from('laps').download(row.file_path)
  if (error) throw error
  const lap = decodeSharedLap(await data.arrayBuffer())
  lap.id = `community-${row.id}`
  return lap
}

export async function myUserId(): Promise<string | null> {
  if (!communityEnabled) return null
  const { data } = await sb().auth.getSession()
  return data.session?.user.id ?? null
}

export async function deleteCommunityLap(row: CommunityLap) {
  const c = sb()
  await c.storage.from('laps').remove([row.file_path])
  const { error } = await c.from('laps').delete().eq('id', row.id)
  if (error) throw error
}
