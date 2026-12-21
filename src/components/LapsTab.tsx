import { useMemo } from 'react'
import type { LoadedSession } from '../lib/types'
import { isTimedLap, sampleChannel } from '../lib/analysis'
import { fmtDelta, fmtLap, fmtSector } from '../lib/format'
import { navigate } from '../App'
import { t } from '../lib/i18n'

export default function LapsTab({ session }: { session: LoadedSession }) {
  const best = session.bestLapIndex != null ? session.laps[session.bestLapIndex] : null
  const bestSectors = useMemo(() => {
    const b: [number, number, number] = [Infinity, Infinity, Infinity]
    for (const l of session.laps) if (l.sectors && isTimedLap(l)) l.sectors.forEach((s, i) => (b[i] = Math.min(b[i], s)))
    return b
  }, [session])
  const theoretical = bestSectors.every(Number.isFinite) ? bestSectors[0] + bestSectors[1] + bestSectors[2] : null
  // Media y consistencia con vueltas representativas (≤ 107 % de la mejor)
  const timed = session.laps.filter((l) => isTimedLap(l) && (!best || l.time <= best.time * 1.07))
  const avg = timed.length ? timed.reduce((a, l) => a + l.time, 0) / timed.length : null
  const std = timed.length > 1 && avg ? Math.sqrt(timed.reduce((a, l) => a + (l.time - avg) ** 2, 0) / (timed.length - 1)) : null

  const tyreAt = (t: number) => {
    const ws = ['FL', 'FR', 'RL', 'RR'].map((w) => session.channels[`Tyres Wear ${w}`])
    if (ws.some((w) => !w)) return null
    return ws.map((w) => sampleChannel(w!, session.t0, t))
  }

  return (
    <div className="laps-tab">
      <div className="stat-row">
        <Stat label={t('Mejor vuelta')} value={fmtLap(best?.time)} cls="pb" />
        <Stat label={t('Vuelta ideal (mejores sectores)')} value={fmtLap(theoretical)} />
        <Stat label={t('Media (≤107 % de la mejor)')} value={fmtLap(avg)} />
        <Stat label={t('Consistencia (σ)')} value={std ? `${std.toFixed(3)} s` : '–'} />
        <Stat label={t('Vueltas cronometradas')} value={String(session.laps.filter(isTimedLap).length)} />
      </div>
      <div className="panel">
        <table className="grid">
          <thead>
            <tr>
              <th>{t('Vuelta')}</th>
              <th className="num">{t('Tiempo')}</th>
              <th className="num">{t('Δ mejor')}</th>
              <th className="num">S1</th>
              <th className="num">S2</th>
              <th className="num">S3</th>
              <th className="num">{t('V. máx')}</th>
              <th className="num">{t('Combustible')}</th>
              <th className="num">{t('Desgaste (DI DD TI TD) al final')}</th>
              <th>{t('Notas')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {session.laps.map((l) => {
              const wear = tyreAt(l.end)
              return (
                <tr key={l.index} className="clickable" onClick={() => navigate(`/session/${session.id}/analysis/${l.index}`)}>
                  <td className="mono">{l.number}</td>
                  <td className={`num ${l.index === session.bestLapIndex ? 'pb' : ''}`}>{fmtLap(l.time)}</td>
                  <td className="num faint">{best && isTimedLap(l) && l.index !== best.index ? fmtDelta(l.time - best.time) : ''}</td>
                  {[0, 1, 2].map((i) => (
                    <td key={i} className={`num ${l.sectors && isTimedLap(l) && Math.abs(l.sectors[i] - bestSectors[i]) < 0.0005 ? 'pb' : ''}`}>
                      {fmtSector(l.sectors?.[i])}
                    </td>
                  ))}
                  <td className="num">{l.maxSpeed ? `${l.maxSpeed.toFixed(1)} km/h` : '–'}</td>
                  <td className="num">{l.fuelUsed != null ? `${l.fuelUsed.toFixed(2)} L` : '–'}</td>
                  <td className="num faint">{wear ? wear.map((w) => w.toFixed(1)).join('  ') : '–'}</td>
                  <td>
                    {l.firstLap && <span className="tag">{t('1ª vuelta')}</span>} {l.pitIn && <span className="tag orange">{t('Entrada boxes')}</span>}{' '}
                    {l.pitOut && <span className="tag orange">{t('Salida boxes')}</span>} {!l.complete && <span className="tag">{t('Incompleta')}</span>}{' '}
                    {l.offTracks > 0 && <span className="tag yellow">{t('{n} salida(s) de pista', { n: l.offTracks })}</span>}
                  </td>
                  <td>
                    <span className="btn sm ghost">{t('Telemetría')} →</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="faint small">
        {t('Desgaste: % de goma restante. «Salida de pista» = 3 o más ruedas sobre hierba, tierra o grava. Las vueltas con paso por boxes o incompletas no cuentan para mejor vuelta ni media.')}
      </p>
    </div>
  )
}

function Stat({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="stat card">
      <span className="faint small">{label}</span>
      <span className={`mono big ${cls ?? ''}`}>{value}</span>
    </div>
  )
}
