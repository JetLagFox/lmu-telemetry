import { useMemo, useState } from 'react'
import type { LoadedSession } from '../lib/types'
import { t } from '../lib/i18n'

// Agrupación aproximada de las claves VM_* del setup de LMU
const GROUPS: [string, RegExp][] = [
  ['Electrónica', /ANTILOCK|TRACTION|TC_|ABS|MOTOR_MAP|ENGINE_MIX|ENGINE_BRAK|REGEN|ELECTRIC|BOOST|LAUNCH|FUEL_MIX|ENERGY|VIRTUAL/],
  ['Frenos', /BRAKE/],
  ['Neumáticos', /TIRE|TYRE|PRESSURE|CAMBER|TOE|COMPOUND/],
  ['Suspensión', /SPRING|DAMP|BUMP|REBOUND|PACKER|ANTISWAY|ARB|RIDE_HEIGHT|THIRD|HEAVE|SLOW|FAST|ROLL/],
  ['Aerodinámica', /WING|AERO|DIVE|FLAP|RADIATOR|DUCT/],
  ['Transmisión', /GEAR|DIFF|FINAL|PRELOAD|POWER|COAST|CLUTCH/],
  ['Combustible y estrategia', /FUEL|PIT|STRAT/],
  ['Dirección', /STEER|LOCK/],
]

function nice(key: string) {
  return key
    .replace(/^VM_/, '')
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ')
}

export default function SetupTab({ session }: { session: LoadedSession }) {
  const [filter, setFilter] = useState('')
  const groups = useMemo(() => {
    const f = filter.toLowerCase()
    const m = new Map<string, typeof session.setup>()
    for (const e of session.setup) {
      const label = e.caption || nice(e.key)
      if (f && !label.toLowerCase().includes(f) && !e.value.toLowerCase().includes(f)) continue
      const g = GROUPS.find(([, re]) => re.test(e.key))?.[0] ?? 'Otros'
      m.set(g, [...(m.get(g) ?? []), e])
    }
    return [...m.entries()]
  }, [session, filter])

  if (!session.setup.length) return <p className="dim">{t('Este fichero no incluye el setup del coche.')}</p>

  return (
    <div className="setup-tab">
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
        <input type="search" placeholder={t('Buscar ajuste…')} value={filter} onChange={(e) => setFilter(e.target.value)} />
        <span className="faint small">{t('{n} ajustes', { n: session.setup.length })} · {session.meta.car}</span>
      </div>
      <div className="setup-grid">
        {groups.map(([g, entries]) => (
          <div key={g} className="panel">
            <div className="panel-title">{t(g)}</div>
            <table className="grid">
              <tbody>
                {entries.map((e) => (
                  <tr key={e.key}>
                    <td className="dim">{e.caption || nice(e.key)}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>
                      {e.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  )
}
