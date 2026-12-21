import { useMemo } from 'react'
import type { LoadedSession } from '../lib/types'
import { isTimedLap, sampleChannel } from '../lib/analysis'
import { fmtDelta, fmtLap, fmtSector } from '../lib/format'
import { navigate } from '../App'
import { t } from '../lib/i18n'

/** Tiempos de la sesión: todas las vueltas con sectores. Desde cada vuelta se entra a su telemetría. */
export default function LapsTab({ session }: { session: LoadedSession }) {
  const best = session.bestLapIndex != null ? session.laps[session.bestLapIndex] : null
  const bestSectors = useMemo(() => {
    const b: [number, number, number] = [Infinity, Infinity, Infinity]
    for (const l of session.laps) if (l.sectors && isTimedLap(l)) l.sectors.forEach((s, i) => (b[i] = Math.min(b[i], s)))
    return b
  }, [session])
  const theoretical = bestSectors.every(Number.isFinite) ? bestSectors[0] + bestSectors[1] + bestSectors[2] : null
  // media y consistencia con vueltas representativas (≤ 107 % de la mejor)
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
      <div className="lt-head">
        <div>
          <span className="lt-label">{t('Mejor vuelta')}</span>
          <span className="lt-best mono">{fmtLap(best?.time)}</span>
        </div>
        <p className="lt-sum">
          {t('Ideal')} <b className="mono">{fmtLap(theoretical)}</b>
          <i />
          {t('Media')} <b className="mono">{fmtLap(avg)}</b>
          <i />
          {t('Consistencia')} <b className="mono">{std ? `±${std.toFixed(3)} s` : '–'}</b>
        </p>
      </div>

      <table className="grid lt-table">
        <thead>
          <tr>
            <th>{t('Vuelta')}</th>
            <th className="num">{t('Tiempo')}</th>
            <th className="num">{t('Dif.')}</th>
            <th className="num">S1</th>
            <th className="num">S2</th>
            <th className="num">S3</th>
            <th className="num">{t('V. máx')}</th>
            <th className="num">{t('Combustible')}</th>
            <th className="num" title={t('Desgaste (DI DD TI TD) al final')}>
              {t('Neumáticos')}
            </th>
            <th />
            <th />
          </tr>
        </thead>
        <tbody>
          {session.laps.map((l) => {
            const wear = tyreAt(l.end)
            const notes = [
              l.firstLap && { c: '', txt: t('1ª vuelta') },
              l.pitIn && { c: 'orange', txt: t('Entrada boxes') },
              l.pitOut && { c: 'orange', txt: t('Salida boxes') },
              !l.complete && { c: '', txt: t('Incompleta') },
              l.offTracks > 0 && { c: 'yellow', txt: t('{n} salida(s) de pista', { n: l.offTracks }) },
            ].filter(Boolean) as { c: string; txt: string }[]
            return (
              <tr key={l.index} className="clickable" onClick={() => navigate(`/session/${session.id}/analysis/${l.index}`)}>
                <td className="mono faint">{l.number}</td>
                <td className={`num lt-time ${l.index === session.bestLapIndex ? 'pb' : ''} ${isTimedLap(l) ? '' : 'faint'}`}>{fmtLap(l.time)}</td>
                <td className="num faint">{best && isTimedLap(l) && l.index !== best.index ? fmtDelta(l.time - best.time) : ''}</td>
                {[0, 1, 2].map((i) => (
                  <td key={i} className={`num ${l.sectors && isTimedLap(l) && Math.abs(l.sectors[i] - bestSectors[i]) < 0.0005 ? 'pb' : ''}`}>
                    {fmtSector(l.sectors?.[i])}
                  </td>
                ))}
                <td className="num dim">{l.maxSpeed ? l.maxSpeed.toFixed(1) : '–'}</td>
                <td className="num dim">{l.fuelUsed != null ? `${l.fuelUsed.toFixed(2)} L` : '–'}</td>
                <td className="num faint">{wear ? wear.map((w) => w.toFixed(0)).join(' · ') : '–'}</td>
                <td className="lt-notes">
                  {notes.map((n, i) => (
                    <span key={i} className={`note ${n.c}`}>
                      {n.txt}
                    </span>
                  ))}
                </td>
                <td className="lt-go">{t('Telemetría')} →</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="faint small lt-foot">
        {t('Velocidad máxima en km/h. Neumáticos: % de goma restante al final de la vuelta (DI · DD · TI · TD). Media y consistencia con las vueltas dentro del 107 % de la mejor; las vueltas con paso por boxes o incompletas no cuentan.')}
      </p>
    </div>
  )
}
