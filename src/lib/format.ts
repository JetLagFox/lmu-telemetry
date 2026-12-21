import { locale, t } from './i18n'

export function fmtLap(t: number | null | undefined): string {
  if (t == null || !Number.isFinite(t) || t <= 0) return '–:–.–––'
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(3).padStart(6, '0')}`
}

export function fmtSector(t: number | null | undefined): string {
  if (t == null || !Number.isFinite(t)) return '–'
  return t >= 60 ? fmtLap(t) : t.toFixed(3)
}

export function fmtDelta(d: number | null | undefined, digits = 3): string {
  if (d == null || !Number.isFinite(d)) return '–'
  return (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(digits)
}

export function fmtClock(t: number): string {
  if (!Number.isFinite(t)) return '–'
  const sign = t < 0 ? '-' : ''
  t = Math.abs(t)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const ss = s.toFixed(2).padStart(5, '0')
  return h ? `${sign}${h}:${String(m).padStart(2, '0')}:${ss}` : `${sign}${m}:${ss}`
}

export function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString(locale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

export function fmtValue(v: number, decimals: number): string {
  if (!Number.isFinite(v)) return '–'
  return v.toFixed(decimals)
}

export const SESSION_TYPES: Record<string, string> = {
  Race: 'Carrera',
  Qualifying: 'Clasificación',
  Practice: 'Libres',
  Warmup: 'Warm-up',
  'Test Day': 'Test',
}

export function sessionTypeLabel(s: string) {
  return SESSION_TYPES[s] ? t(SESSION_TYPES[s]) : s
}
