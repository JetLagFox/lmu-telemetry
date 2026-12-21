// Traducciones. La clave es el texto en castellano; si falta una traducción se muestra el castellano.
// Variables con llaves: t('Vuelta {n}', { n: 3 }).
import lib from '../i18n/lib'
import analysis from '../i18n/analysis'
import pages from '../i18n/pages'

export type Lang = 'es' | 'en' | 'pt-PT' | 'pt-BR' | 'it'

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'es', label: 'Español', short: 'ES' },
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'pt-PT', label: 'Português (Portugal)', short: 'PT' },
  { id: 'pt-BR', label: 'Português (Brasil)', short: 'BR' },
  { id: 'it', label: 'Italiano', short: 'IT' },
]

const PARTS = [lib, analysis, pages]
const merge = (l: Exclude<Lang, 'es'>) => Object.assign({}, ...PARTS.map((p) => p[l])) as Record<string, string>
const DICTS: Record<Lang, Record<string, string>> = { es: {}, en: merge('en'), 'pt-PT': merge('pt-PT'), 'pt-BR': merge('pt-BR'), it: merge('it') }

const KEY = 'lmu.lang'

function detect(): Lang {
  const saved = localStorage.getItem(KEY) as Lang | null
  if (saved && saved in DICTS) return saved
  for (const l of navigator.languages ?? [navigator.language]) {
    const n = l.toLowerCase()
    if (n === 'pt-br') return 'pt-BR'
    if (n.startsWith('pt')) return 'pt-PT'
    if (n.startsWith('it')) return 'it'
    if (n.startsWith('es')) return 'es'
    if (n.startsWith('en')) return 'en'
  }
  return 'en'
}

let lang: Lang = detect()
document.documentElement.lang = lang
const listeners = new Set<() => void>()

export const getLang = () => lang
export function setLang(l: Lang) {
  lang = l
  localStorage.setItem(KEY, l)
  document.documentElement.lang = l
  listeners.forEach((f) => f())
}
export const langStore = {
  get: getLang,
  subscribe: (f: () => void) => {
    listeners.add(f)
    return () => void listeners.delete(f)
  },
}

/** Locale para fechas y números. */
export const locale = () => (lang === 'es' ? 'es-ES' : lang === 'en' ? 'en-GB' : lang)

export function t(es: string, vars?: Record<string, string | number>): string {
  let s = DICTS[lang][es] ?? es
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]))
  return s
}
