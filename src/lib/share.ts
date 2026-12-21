import { gzipSync, gunzipSync, strToU8, strFromU8 } from 'fflate'
import { t } from './i18n'
import { TRACE_STEP } from './analysis'
import type { LapTrace, SessionSummary, SharedLap } from './types'

const SHARE_STEP = 2 // metros: la mitad de tamaño y suficiente para comparar
const SHARE_EXCLUDE = /(Unfiltered|Filtered|Ambient|Air |Humidity|Wind|Rain|Track Temperature|Wetness|CloudDarkness|Headlights|Clutch RPM|Brake Thickness|Finish Status|Yellow Flag|Sector\d Flag)/

function f32ToB64(a: Float32Array): string {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}

function b64ToF32(s: string): Float32Array {
  const bin = atob(s)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return new Float32Array(u8.buffer)
}

export function traceToShared(tr: LapTrace, ses: SessionSummary, driverName?: string): SharedLap {
  const ratio = Math.max(1, Math.round(SHARE_STEP / tr.step))
  const channels: Record<string, string> = {}
  const units: Record<string, string> = {}
  for (const [k, arr] of Object.entries(tr.channels)) {
    if (SHARE_EXCLUDE.test(k)) continue
    const n = Math.ceil(arr.length / ratio)
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = arr[Math.min(arr.length - 1, i * ratio)]
    channels[k] = f32ToB64(out)
    units[k] = tr.units[k] ?? ''
  }
  return {
    format: 'lmu-lap@1',
    id: `${tr.id}`.replace(/[^a-zA-Z0-9#_-]/g, ''),
    driver: driverName || ses.meta.driver,
    track: ses.meta.track,
    layout: ses.meta.layout,
    car: ses.meta.car,
    carClass: ses.meta.carClass,
    sessionType: ses.meta.sessionType,
    recordedAt: ses.meta.recordingTime,
    gameVersion: ses.log?.gameVersion ?? undefined,
    lapTime: tr.lapTime,
    sectors: tr.sectors,
    trackLength: ses.trackLength,
    step: tr.step * ratio,
    distStart: tr.dist[0],
    channels,
    units,
  }
}

export function sharedToTrace(s: SharedLap, color: string, label?: string): LapTrace {
  // Se lleva a la rejilla local de 1 m
  const ratio = s.step / TRACE_STEP
  const decoded: Record<string, Float32Array> = {}
  let n = 0
  for (const [k, b64] of Object.entries(s.channels)) {
    decoded[k] = b64ToF32(b64)
    n = Math.max(n, decoded[k].length)
  }
  const nOut = Math.max(2, Math.floor((n - 1) * ratio) + 1)
  const dist = new Float64Array(nOut)
  for (let i = 0; i < nOut; i++) dist[i] = s.distStart + i * TRACE_STEP
  const channels: Record<string, Float32Array> = {}
  for (const [k, src] of Object.entries(decoded)) {
    const out = new Float32Array(nOut)
    const discrete = /^(Gear|TC|ABS|SurfaceTypes)/.test(k)
    for (let i = 0; i < nOut; i++) {
      const x = i / ratio
      const j = Math.min(src.length - 1, Math.floor(x))
      const f = x - j
      out[i] = discrete || j + 1 >= src.length ? src[discrete ? Math.min(src.length - 1, Math.round(x)) : j] : src[j] + (src[j + 1] - src[j]) * f
    }
    channels[k] = out
  }
  return {
    id: `ref:${s.id}`,
    label: label ?? `${s.driver} · ${fmtShort(s.lapTime)}`,
    driver: s.driver,
    color,
    lapTime: s.lapTime,
    sectors: s.sectors,
    step: TRACE_STEP,
    dist,
    channels,
    units: s.units,
  }
}

function fmtShort(t: number) {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(3).padStart(6, '0')}`
}

export function encodeSharedLap(s: SharedLap): Uint8Array {
  return gzipSync(strToU8(JSON.stringify(s)), { level: 9 })
}

export function decodeSharedLap(buf: ArrayBuffer | Uint8Array): SharedLap {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  const text = u8[0] === 0x1f && u8[1] === 0x8b ? strFromU8(gunzipSync(u8)) : strFromU8(u8)
  const obj = JSON.parse(text) as SharedLap
  if (obj.format !== 'lmu-lap@1') throw new Error(t('Formato de vuelta no reconocido'))
  return obj
}

export function downloadSharedLap(s: SharedLap) {
  const blob = new Blob([encodeSharedLap(s) as BlobPart], { type: 'application/octet-stream' })
  const a = document.createElement('a')
  const safe = `${s.track}_${s.driver}_${fmtShort(s.lapTime)}`.replace(/[^a-zA-Z0-9_-]+/g, '_')
  a.href = URL.createObjectURL(blob)
  a.download = `${safe}.lmulap`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
