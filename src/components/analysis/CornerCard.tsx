import { useCursor } from '../../lib/cursor'
import { cornerAhead, type Corner, type CornerLapInfo } from '../../lib/corners'
import { t } from '../../lib/i18n'

interface Props {
  corners: Corner[]
  /** info[i][j]: vuelta i, curva j */
  info: CornerLapInfo[][]
  traces: { label: string; color: string }[]
}

const fmtM = (m: number) => `${Math.round(m)} m`
const fmtV = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–')

/** Próxima curva: distancia, y dónde frena y a qué velocidad pasa cada vuelta. */
export default function CornerCard({ corners, info, traces }: Props) {
  const { x } = useCursor()
  if (x == null || !corners.length) return null
  const c = cornerAhead(corners, x)
  if (!c) return null
  const j = corners.indexOf(c)
  const toTurn = c.turnIn - x
  const inCorner = toTurn <= 0
  const rows = traces.map((tr, i) => ({ tr, ci: info[i]?.[j] })).filter((r) => r.ci)
  const ref = rows[0]?.ci
  return (
    <div className={`corner-card ${c.major ? 'major' : ''}`}>
      <div className="cc-head">
        <span className="cc-num">T{c.n}</span>
        <span className="cc-dir">{c.dir === 'L' ? '↰' : '↱'}</span>
        <span className="cc-dist mono">{inCorner ? t('En curva') : fmtM(toTurn)}</span>
      </div>
      <div className="cc-table">
        <span />
        <span>{t('Frena')}</span>
        <span>{t('Entrada')}</span>
        <span>{t('Mín.')}</span>
        <span>{t('Marcha')}</span>
        {rows.map(({ tr, ci }, i) => {
          const dBrake = i > 0 && ci!.brakeToTurnIn != null && ref?.brakeToTurnIn != null ? ref.brakeToTurnIn - ci!.brakeToTurnIn : null
          const dMin = i > 0 && ref ? ci!.minSpeed - ref.minSpeed : null
          return [
            <i key={`c${i}`} style={{ background: tr.color }} title={tr.label} />,
            <span key={`b${i}`} className="mono">
              {ci!.brakeToTurnIn != null ? fmtM(ci!.brakeToTurnIn) : t('sin freno')}
              {dBrake != null && Math.abs(dBrake) >= 1 && (
                <small className={dBrake > 0 ? 'later' : 'earlier'}>{dBrake > 0 ? t('{n} m más tarde', { n: Math.round(dBrake) }) : t('{n} m antes', { n: Math.round(-dBrake) })}</small>
              )}
            </span>,
            <span key={`e${i}`} className="mono">
              {fmtV(ci!.entrySpeed)}
            </span>,
            <span key={`m${i}`} className="mono">
              {fmtV(ci!.minSpeed)}
              {dMin != null && Math.abs(dMin) >= 1 && <small className={dMin > 0 ? 'gain' : 'loss'}>{(dMin > 0 ? '+' : '−') + Math.abs(Math.round(dMin))}</small>}
            </span>,
            <span key={`g${i}`} className="mono">
              {Number.isFinite(ci!.gear) ? ci!.gear : '–'}
            </span>,
          ]
        })}
      </div>
    </div>
  )
}
