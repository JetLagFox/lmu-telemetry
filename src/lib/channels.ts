// Catálogo de canales: nombre legible, grupo, color y precisión.
// Los textos están en castellano y se traducen al consultarlos (channelInfo, surfaceName...).
import { langStore, t } from './i18n'

export const WHEELS = ['FL', 'FR', 'RL', 'RR'] as const

export interface ChannelInfo {
  label: string
  group: string
  color: string
  decimals: number
  /** Rango fijo para gráficas (opcional). */
  range?: [number, number]
}

const G = {
  inputs: 'Mandos',
  engine: 'Motor',
  dynamics: 'Velocidad y fuerzas G',
  position: 'Posición',
  tyres: 'Neumáticos',
  brakes: 'Frenos',
  susp: 'Suspensión y aero',
  energy: 'Energía y combustible',
  electronics: 'Electrónica',
  race: 'Carrera',
  weather: 'Meteo y pista',
  other: 'Otros',
}
const GROUP_KEYS = Object.values(G)
/** Grupos en orden de presentación, ya traducidos (mismo idioma que channelInfo().group). */
export const groupOrder = () => GROUP_KEYS.map((g) => t(g))
/** Enlace vivo: se recalcula al cambiar de idioma. */
export let GROUP_ORDER: string[] = groupOrder()
langStore.subscribe(() => {
  GROUP_ORDER = groupOrder()
})

const base: Record<string, ChannelInfo> = {
  'Throttle Pos': { label: 'Acelerador', group: G.inputs, color: '#2fe07a', decimals: 0, range: [0, 100] },
  'Throttle Pos Unfiltered': { label: 'Acelerador (sin filtrar)', group: G.inputs, color: '#1fa85a', decimals: 0, range: [0, 100] },
  'Brake Pos': { label: 'Freno', group: G.inputs, color: '#ff1d43', decimals: 0, range: [0, 100] },
  'Brake Pos Unfiltered': { label: 'Freno (sin filtrar)', group: G.inputs, color: '#c2142f', decimals: 0, range: [0, 100] },
  'Clutch Pos': { label: 'Embrague', group: G.inputs, color: '#9aa7ff', decimals: 0, range: [0, 100] },
  'Clutch Pos Unfiltered': { label: 'Embrague (sin filtrar)', group: G.inputs, color: '#7a86d8', decimals: 0, range: [0, 100] },
  'Steering Pos': { label: 'Volante', group: G.inputs, color: '#ffc531', decimals: 1 },
  'Steering Pos Filtered': { label: 'Volante (filtrado)', group: G.inputs, color: '#e3ad20', decimals: 1 },
  'Steering Pos Unfiltered': { label: 'Volante (sin filtrar)', group: G.inputs, color: '#c99a1c', decimals: 1 },
  'Steering Shaft Torque': { label: 'Par en columna', group: G.inputs, color: '#ff9f43', decimals: 1 },
  'Steering Shaft Torque Unfiltered': { label: 'Par en columna (sin filtrar)', group: G.inputs, color: '#d9822d', decimals: 1 },
  'FFB Output': { label: 'Force feedback', group: G.inputs, color: '#d17bff', decimals: 1, range: [-100, 100] },
  Gear: { label: 'Marcha', group: G.engine, color: '#4fc3ff', decimals: 0 },
  'Engine RPM': { label: 'RPM', group: G.engine, color: '#ff4a0f', decimals: 0 },
  'Clutch RPM': { label: 'RPM embrague', group: G.engine, color: '#c4400f', decimals: 0 },
  'Engine Oil Temp': { label: 'Temp. aceite', group: G.engine, color: '#ffb347', decimals: 1 },
  'Engine Water Temp': { label: 'Temp. agua', group: G.engine, color: '#4fa8ff', decimals: 1 },
  'Turbo Boost Pressure': { label: 'Presión turbo', group: G.engine, color: '#a0e7ff', decimals: 0 },
  OverheatingState: { label: 'Sobrecalentamiento', group: G.engine, color: '#ff6b6b', decimals: 0 },
  'Ground Speed': { label: 'Velocidad', group: G.dynamics, color: '#ffffff', decimals: 1 },
  'GPS Speed': { label: 'Velocidad GPS', group: G.dynamics, color: '#d0d6ff', decimals: 2 },
  'Wheel Speed': { label: 'Vel. rueda', group: G.dynamics, color: '#b9c3ff', decimals: 1 },
  'G Force Lat': { label: 'G lateral', group: G.dynamics, color: '#ff7ab6', decimals: 2 },
  'G Force Long': { label: 'G longitudinal', group: G.dynamics, color: '#7affd4', decimals: 2 },
  'G Force Vert': { label: 'G vertical', group: G.dynamics, color: '#c8ff7a', decimals: 2 },
  'Lap Dist': { label: 'Distancia en vuelta', group: G.position, color: '#cccccc', decimals: 0 },
  'Total Dist': { label: 'Distancia total', group: G.position, color: '#aaaaaa', decimals: 0 },
  'Path Lateral': { label: 'Posición lateral', group: G.position, color: '#9be7ff', decimals: 2 },
  'Track Edge': { label: 'Borde de pista', group: G.position, color: '#6fb7d0', decimals: 2 },
  'GPS Latitude': { label: 'Latitud', group: G.position, color: '#888', decimals: 6 },
  'GPS Longitude': { label: 'Longitud', group: G.position, color: '#888', decimals: 6 },
  SurfaceTypes: { label: 'Superficie', group: G.position, color: '#8bd17c', decimals: 0 },
  'Tyres Wear': { label: 'Desgaste', group: G.tyres, color: '#ffd166', decimals: 1 },
  TyresPressure: { label: 'Presión', group: G.tyres, color: '#7ad3ff', decimals: 1 },
  TyresTempLeft: { label: 'Temp. banda int./izq.', group: G.tyres, color: '#ff8a5c', decimals: 1 },
  TyresTempCentre: { label: 'Temp. banda centro', group: G.tyres, color: '#ff6a3c', decimals: 1 },
  TyresTempRight: { label: 'Temp. banda ext./dcha.', group: G.tyres, color: '#ff4a1c', decimals: 1 },
  TyresCarcassTemp: { label: 'Temp. carcasa', group: G.tyres, color: '#e85d75', decimals: 1 },
  TyresRubberTemp: { label: 'Temp. goma', group: G.tyres, color: '#f08aa0', decimals: 1 },
  TyresRimTemp: { label: 'Temp. llanta', group: G.tyres, color: '#c0a0ff', decimals: 1 },
  'Brakes Temp': { label: 'Temp. disco', group: G.brakes, color: '#ff4a0f', decimals: 0 },
  'Brakes Core Temp': { label: 'Temp. núcleo', group: G.brakes, color: '#ff7a3f', decimals: 0 },
  'Brakes Air Temp': { label: 'Temp. aire freno', group: G.brakes, color: '#ffa36f', decimals: 0 },
  'Brakes Force': { label: 'Fuerza de frenada', group: G.brakes, color: '#ff1d43', decimals: 0 },
  'Brake Thickness': { label: 'Grosor disco', group: G.brakes, color: '#bbbbbb', decimals: 1 },
  'Susp Pos': { label: 'Recorrido susp.', group: G.susp, color: '#8be9fd', decimals: 4 },
  RideHeights: { label: 'Altura rueda', group: G.susp, color: '#50fa7b', decimals: 4 },
  FrontRideHeight: { label: 'Altura delantera', group: G.susp, color: '#50fa7b', decimals: 4 },
  RearRideHeight: { label: 'Altura trasera', group: G.susp, color: '#3cc962', decimals: 4 },
  Front3rdDeflection: { label: '3er muelle del.', group: G.susp, color: '#bd93f9', decimals: 4 },
  Rear3rdDeflection: { label: '3er muelle tras.', group: G.susp, color: '#9a72d6', decimals: 4 },
  'Fuel Level': { label: 'Combustible', group: G.energy, color: '#f1fa8c', decimals: 2 },
  'Virtual Energy': { label: 'Energía virtual', group: G.energy, color: '#8affc1', decimals: 2 },
  SoC: { label: 'Batería (SoC)', group: G.energy, color: '#6af0ff', decimals: 1 },
  'Regen Rate': { label: 'Regeneración', group: G.energy, color: '#40d0ff', decimals: 1 },
  TC: { label: 'TC activo', group: G.electronics, color: '#ffb86c', decimals: 0 },
  ABS: { label: 'ABS activo', group: G.electronics, color: '#ff79c6', decimals: 0 },
  TCLevel: { label: 'Nivel TC', group: G.electronics, color: '#ffb86c', decimals: 0 },
  TCCut: { label: 'TC cut', group: G.electronics, color: '#ffb86c', decimals: 0 },
  TCSlipAngle: { label: 'TC slip', group: G.electronics, color: '#ffb86c', decimals: 0 },
  ABSLevel: { label: 'Nivel ABS', group: G.electronics, color: '#ff79c6', decimals: 0 },
  'Brake Bias Rear': { label: 'Reparto freno (tras.)', group: G.electronics, color: '#ff5555', decimals: 3 },
  'Brake Migration': { label: 'Migración freno', group: G.electronics, color: '#ff5555', decimals: 2 },
  FuelMixtureMap: { label: 'Mapa motor', group: G.electronics, color: '#f1fa8c', decimals: 0 },
  'Speed Limiter': { label: 'Limitador', group: G.electronics, color: '#ffffff', decimals: 0 },
  'Headlights State': { label: 'Luces', group: G.electronics, color: '#ffffff', decimals: 0 },
  RearFlapActivated: { label: 'DRS trasero', group: G.electronics, color: '#ffffff', decimals: 0 },
  FrontFlapActivated: { label: 'Flap delantero', group: G.electronics, color: '#ffffff', decimals: 0 },
  LaunchControlActive: { label: 'Launch control', group: G.electronics, color: '#ffffff', decimals: 0 },
  'AntiStall Activated': { label: 'Antical', group: G.electronics, color: '#ffffff', decimals: 0 },
  Lap: { label: 'Vueltas completadas', group: G.race, color: '#ffffff', decimals: 0 },
  'Current Sector': { label: 'Sector actual', group: G.race, color: '#ffffff', decimals: 0 },
  'In Pits': { label: 'En boxes', group: G.race, color: '#ffffff', decimals: 0 },
  'Time Behind Next': { label: 'Gap al de delante', group: G.race, color: '#ffffff', decimals: 2 },
  'Current LapTime': { label: 'Tiempo vuelta (evento)', group: G.race, color: '#ffffff', decimals: 3 },
  'Lap Time': { label: 'Última vuelta', group: G.race, color: '#ffffff', decimals: 3 },
  'Best LapTime': { label: 'Mejor vuelta', group: G.race, color: '#ffffff', decimals: 3 },
  'Yellow Flag State': { label: 'Bandera amarilla', group: G.race, color: '#ffd400', decimals: 0 },
  'Sector1 Flag': { label: 'Bandera S1', group: G.race, color: '#ffd400', decimals: 0 },
  'Sector2 Flag': { label: 'Bandera S2', group: G.race, color: '#ffd400', decimals: 0 },
  'Sector3 Flag': { label: 'Bandera S3', group: G.race, color: '#ffd400', decimals: 0 },
  'Finish Status': { label: 'Estado final', group: G.race, color: '#ffffff', decimals: 0 },
  LastImpactMagnitude: { label: 'Impacto', group: G.race, color: '#ff5555', decimals: 0 },
  'Ambient Temperature': { label: 'Temp. ambiente', group: G.weather, color: '#ffd8a8', decimals: 1 },
  'Track Temperature': { label: 'Temp. pista', group: G.weather, color: '#ffa94d', decimals: 1 },
  Rain: { label: 'Lluvia', group: G.weather, color: '#74c0fc', decimals: 1 },
  Humidity: { label: 'Humedad', group: G.weather, color: '#a5d8ff', decimals: 1 },
  'Wind Speed': { label: 'Viento', group: G.weather, color: '#c5f6fa', decimals: 1 },
  'Wind Heading': { label: 'Dirección viento', group: G.weather, color: '#c5f6fa', decimals: 0 },
  'Air Density': { label: 'Densidad aire', group: G.weather, color: '#dddddd', decimals: 3 },
  'Ambient Pressure': { label: 'Presión atm.', group: G.weather, color: '#dddddd', decimals: 2 },
  'Air Specific Heat': { label: 'Calor esp. aire', group: G.weather, color: '#dddddd', decimals: 1 },
  'Minimum Path Wetness': { label: 'Humedad trazada', group: G.weather, color: '#74c0fc', decimals: 1 },
  CloudDarkness: { label: 'Nubosidad', group: G.weather, color: '#adb5bd', decimals: 1 },
}

const derived: Record<string, ChannelInfo> = {
  Delta: { label: 'Delta', group: G.race, color: '#ffffff', decimals: 3 },
  Time: { label: 'Tiempo de vuelta', group: G.race, color: '#ffffff', decimals: 3 },
}

// Abreviatura de rueda: delantera/trasera + izquierda/derecha. Cada idioma tiene la suya.
const WHEEL_LABEL: Record<string, string> = { FL: 'DI', FR: 'DD', RL: 'TI', RR: 'TD' }
export const wheelLabel = (w: string) => (WHEEL_LABEL[w] ? t(WHEEL_LABEL[w]) : w)

export function wheelOf(key: string): string | null {
  const m = key.match(/ (FL|FR|RL|RR)$/)
  return m ? m[1] : null
}

export function baseOf(key: string): string {
  return key.replace(/ (FL|FR|RL|RR)$/, '')
}

export function channelInfo(key: string): ChannelInfo {
  const w = wheelOf(key)
  const b = baseOf(key)
  const info = base[b] ?? derived[b]
  if (info) return { ...info, label: w ? `${t(info.label)} ${wheelLabel(w)}` : t(info.label), group: t(info.group) }
  return { label: key, group: t(G.other), color: '#cccccc', decimals: 2 }
}

/** Grupo sin traducir (castellano): estable para guardar en la base de datos. */
export function groupKeyOf(key: string): string {
  const b = baseOf(key)
  return (base[b] ?? derived[b])?.group ?? G.other
}

export function groupOf(key: string): string {
  return channelInfo(key).group
}

/** Escalado para mostrar: velocidades de rueda en km/h, presión turbo en bar... */
export function displayUnit(key: string, unit: string): { unit: string; scale: number; offset: number } {
  const b = baseOf(key)
  if (b === 'Wheel Speed' || b === 'GPS Speed') return { unit: 'km/h', scale: 3.6, offset: 0 }
  if (b === 'Turbo Boost Pressure') return { unit: 'bar', scale: 1 / 100000, offset: 0 }
  if (['Susp Pos', 'RideHeights', 'FrontRideHeight', 'RearRideHeight', 'Front3rdDeflection', 'Rear3rdDeflection'].includes(b))
    return { unit: 'mm', scale: 1000, offset: 0 }
  if (b === 'TyresTempLeft' || b === 'TyresTempCentre' || b === 'TyresTempRight' || b === 'TyresCarcassTemp' || b === 'TyresRubberTemp' || b === 'TyresRimTemp' || b === 'Brakes Temp' || b === 'Brakes Core Temp' || b === 'Brakes Air Temp') {
    // LMU guarda algunas temperaturas en Kelvin aunque declare ºC.
    return { unit: 'ºC', scale: 1, offset: 0 }
  }
  return { unit, scale: 1, offset: 0 }
}

export const SURFACE_NAMES: Record<number, string> = {
  0: 'Asfalto',
  1: 'Asfalto mojado',
  2: 'Hierba',
  3: 'Tierra',
  4: 'Grava',
  5: 'Piano',
  6: 'Especial',
}
/** Nombre de superficie traducido. */
export const surfaceName = (n: number) => (SURFACE_NAMES[n] != null ? t(SURFACE_NAMES[n]) : String(n))

/** Canales que se dibujan por defecto en la vista de análisis. */
export const DEFAULT_CHARTS: string[][] = [
  ['Ground Speed'],
  ['Throttle Pos'],
  ['Brake Pos'],
  ['Steering Pos'],
]

export const TRACE_COLORS = ['#ff1d43', '#4fc3ff', '#ffc531', '#2fe07a', '#d17bff', '#ff8a5c', '#ffffff', '#7affd4']
