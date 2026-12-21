// Marca y modelo del coche a partir del nombre de la inscripción.
// La telemetría de LMU solo trae el equipo y el dorsal ("Proton Competition #911:LM")
// y la categoría, así que se deduce con la parrilla oficial del juego.

export interface CarBrand {
  brand: string
  model: string
  /** color de la marca para la insignia */
  color: string
}

const B = {
  porsche: { brand: 'Porsche', color: '#c9a45c' },
  ferrari: { brand: 'Ferrari', color: '#e2231a' },
  toyota: { brand: 'Toyota', color: '#eb0a1e' },
  peugeot: { brand: 'Peugeot', color: '#9aa6c9' },
  cadillac: { brand: 'Cadillac', color: '#b8a36b' },
  bmw: { brand: 'BMW', color: '#1c69d4' },
  alpine: { brand: 'Alpine', color: '#1b75bc' },
  lamborghini: { brand: 'Lamborghini', color: '#d4af37' },
  aston: { brand: 'Aston Martin', color: '#00665e' },
  mclaren: { brand: 'McLaren', color: '#ff8000' },
  corvette: { brand: 'Corvette', color: '#ffc72c' },
  ford: { brand: 'Ford', color: '#2a6ebb' },
  lexus: { brand: 'Lexus', color: '#8c8c8c' },
  mercedes: { brand: 'Mercedes-AMG', color: '#00a19b' },
  isotta: { brand: 'Isotta Fraschini', color: '#9b1b30' },
  glickenhaus: { brand: 'Glickenhaus', color: '#d71920' },
  vanwall: { brand: 'Vanwall', color: '#1f7a4d' },
  genesis: { brand: 'Genesis', color: '#c79a63' },
  oreca: { brand: 'Oreca', color: '#3b82f6' },
  ligier: { brand: 'Ligier', color: '#0055a4' },
  ginetta: { brand: 'Ginetta', color: '#e0e0e0' },
  duqueine: { brand: 'Duqueine', color: '#e30613' },
  adess: { brand: 'ADESS', color: '#7fd1ff' },
} as const

type Key = keyof typeof B
type Rule = [RegExp, Key, string]

// Modelos por categoría. Primero el nombre de la marca si aparece; después el equipo.
const MODELS: Record<string, Partial<Record<Key, string>>> = {
  hyper: {
    porsche: '963',
    ferrari: '499P',
    toyota: 'GR010 Hybrid',
    peugeot: '9X8',
    cadillac: 'V-Series.R',
    bmw: 'M Hybrid V8',
    alpine: 'A424',
    lamborghini: 'SC63',
    aston: 'Valkyrie',
    isotta: 'Tipo 6',
    glickenhaus: 'SCG 007',
    vanwall: 'Vandervell 680',
    genesis: 'GMR-001',
  },
  gt3: {
    porsche: '911 GT3 R',
    ferrari: '296 GT3',
    bmw: 'M4 GT3',
    lamborghini: 'Huracán GT3 EVO2',
    aston: 'Vantage AMR GT3',
    mclaren: '720S GT3 Evo',
    corvette: 'Z06 GT3.R',
    ford: 'Mustang GT3',
    lexus: 'RC F GT3',
    mercedes: 'AMG GT3',
  },
  gte: {
    porsche: '911 RSR-19',
    ferrari: '488 GTE Evo',
    aston: 'Vantage AMR',
    corvette: 'C8.R',
  },
}

const TEAMS: Record<string, Rule[]> = {
  hyper: [
    [/toyota/i, 'toyota', ''],
    [/ferrari|af corse/i, 'ferrari', ''],
    [/penske|proton|jota.*20(23|24)|hertz.*20(23|24)/i, 'porsche', ''],
    [/cadillac|jota|hertz/i, 'cadillac', ''],
    [/peugeot/i, 'peugeot', ''],
    [/bmw|wrt/i, 'bmw', ''],
    [/alpine/i, 'alpine', ''],
    [/lamborghini|iron lynx/i, 'lamborghini', ''],
    [/aston|thor/i, 'aston', ''],
    [/isotta|duqueine/i, 'isotta', ''],
    [/glickenhaus/i, 'glickenhaus', ''],
    [/vanwall|floyd/i, 'vanwall', ''],
    [/genesis/i, 'genesis', ''],
  ],
  gt3: [
    [/manthey|pure ?rxcing|\bporsche/i, 'porsche', ''],
    [/af corse|vista|ferrari|kessel|spirit of race|richard mille/i, 'ferrari', ''],
    [/wrt|bmw/i, 'bmw', ''],
    [/iron lynx.*20(25|26)|mercedes/i, 'mercedes', ''],
    [/iron (dames|lynx)|lamborghini/i, 'lamborghini', ''],
    [/heart of racing|d'?station|aston|racing spirit|tf.*20(23)/i, 'aston', ''],
    [/united autosports|garage 59|inception|mclaren/i, 'mclaren', ''],
    [/tf sport|corvette/i, 'corvette', ''],
    [/proton|ford/i, 'ford', ''],
    [/akkodis|asp|lexus/i, 'lexus', ''],
  ],
  gte: [
    [/af corse|kessel|spirit of race|ferrari/i, 'ferrari', ''],
    [/corvette/i, 'corvette', ''],
    [/ort|tf sport|d'?station|northwest|aston/i, 'aston', ''],
    [/proton|project 1|iron|gr racing|porsche/i, 'porsche', ''],
  ],
}

function classKey(carClass: string): string | null {
  const c = carClass.toLowerCase()
  if (/hyper|lmh|lmdh/.test(c)) return 'hyper'
  if (/gt3/.test(c)) return 'gt3'
  if (/gte/.test(c)) return 'gte'
  if (/lmp2/.test(c)) return 'lmp2'
  if (/lmp3/.test(c)) return 'lmp3'
  return null
}

/** Nombre limpio de la inscripción: "Proton Competition #911:LM" → "Proton Competition #911". */
export function entryName(car: string): string {
  return car.replace(/:[A-Z0-9_]+$/i, '').trim()
}

export function carBrand(car: string, carClass: string): CarBrand | null {
  const k = classKey(carClass)
  const name = entryName(car)
  if (k === 'lmp2') return { ...B.oreca, model: '07 Gibson' }
  if (k === 'lmp3') {
    for (const key of ['ligier', 'ginetta', 'duqueine'] as const) if (new RegExp(key, 'i').test(name)) return { ...B[key], model: 'LMP3' }
    return { ...B.ligier, model: 'JS P325' }
  }
  if (!name) return null
  // la marca puede venir escrita en el nombre
  for (const [key, b] of Object.entries(B) as [Key, (typeof B)[Key]][]) {
    if (name.toLowerCase().includes(b.brand.toLowerCase().split(' ')[0].toLowerCase()))
      return { ...b, model: (k && MODELS[k]?.[key]) || '' }
  }
  if (!k || !TEAMS[k]) return null
  for (const [re, key] of TEAMS[k]) if (re.test(name)) return { ...B[key], model: MODELS[k]?.[key] ?? '' }
  return null
}
