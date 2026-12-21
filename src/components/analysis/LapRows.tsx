import type { Lap } from '../../lib/types'
import { isTimedLap } from '../../lib/analysis'
import { fmtDelta, fmtLap, fmtSector } from '../../lib/format'
import { t } from '../../lib/i18n'
import Icon from '../ui/Icon'

/** Tabla de vueltas con sectores: los mejores sectores en morado. */
export default function LapRows({
  laps,
  bestIndex,
  bestTime,
  bestSectors,
  isOn,
  onPick,
  bestLabel = true,
}: {
  laps: Lap[]
  bestIndex: number | null
  bestTime?: number
  bestSectors: number[]
  isOn: (l: Lap) => boolean
  onPick: (l: Lap) => void
  /** false: la mejor vuelta también muestra su diferencia en vez de «mejor» */
  bestLabel?: boolean
}) {
  return (
    <div className="laps-scroll">
      <div className="lap-row head">
        <span>{t('Vuelta')}</span>
        <span>{t('Tiempo')}</span>
        <span>S1</span>
        <span>S2</span>
        <span>S3</span>
        <span>{t('Dif.')}</span>
        <span />
        <span />
      </div>
      {laps.map((l) => {
        const isBest = l.index === bestIndex
        return (
          <button key={l.index} title={l.pitIn ? t('Entrada a boxes') : l.pitOut ? t('Salida de boxes') : undefined} className={`lap-row ${isOn(l) ? 'sel' : ''} ${!isTimedLap(l) ? 'untimed' : ''}`} onClick={() => onPick(l)}>
            <span className="lr-num mono">{t('V{n}', { n: l.number })}</span>
            <span className={`lr-time mono ${isBest ? 'pb' : ''}`}>{fmtLap(l.time)}</span>
            {[0, 1, 2].map((k) => {
              const sv = l.sectors?.[k]
              return (
                <span key={k} className={`lr-sec mono ${sv != null && isTimedLap(l) && Math.abs(sv - bestSectors[k]) < 0.0005 ? 'pb' : ''}`}>
                  {sv != null && l.complete ? fmtSector(sv) : '–'}
                </span>
              )
            })}
            <span className="lr-delta mono">{isBest && bestLabel ? t('mejor') : bestTime != null && isTimedLap(l) ? fmtDelta(l.time - bestTime, 2) : ''}</span>
            <span className="lr-flags">
              {(l.pitIn || l.pitOut) && <i className="flag pit" title={l.pitIn ? t('Entrada a boxes') : t('Salida de boxes')} />}
              {l.offTracks > 0 && <i className="flag off" title={t('{n} salida(s) de pista', { n: l.offTracks })} />}
              {!l.complete && <i className="flag partial" title={t('Vuelta parcial')} />}
            </span>
            <span className="lr-check">{isOn(l) && <Icon name="check" size={14} />}</span>
          </button>
        )
      })}
    </div>
  )
}

