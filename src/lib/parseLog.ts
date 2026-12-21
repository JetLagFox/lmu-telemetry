import { t } from './i18n'
import type { LogEvent, LogInfo } from './types'

const LINE = /^\s*([\d.]+)s\s+(\S+)\s+\d+:\s?(.*)$/

/** Fecha/hora (local del PC) en que arrancó el juego, deducida del nombre trace_YYYY_MM_DD_HH_MM_SS-xx.txt */
export function logStartFromName(name: string): Date | null {
  const m = name.match(/trace_(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})_(\d{2})/)
  if (!m) return null
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
}

/**
 * Extrae del log del juego (UserData/Log) los eventos útiles para el análisis.
 * Se procesa solo en local: el log incluye datos de otros jugadores y de tu equipo.
 */
export function parseLog(fileName: string, text: string, driver?: string): LogInfo {
  const info: LogInfo = { fileName, gameVersion: null, cpu: null, events: [], sessions: [] }
  const me = (driver ?? '').toLowerCase()
  let lastSession = ''
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(LINE)
    if (!m) continue
    const ts = parseFloat(m[1])
    const src = m[2]
    const body = m[3]

    if (!info.gameVersion) {
      const v = body.match(/LMU-Retail:([\d.]+)/)
      if (v) info.gameVersion = v[1]
    }
    if (!info.cpu) {
      const c = body.match(/CPU: "([^"]+)"/)
      if (c) info.cpu = c[1]
    }

    const sess = body.match(/Event SessionName "([^"]+)"/)
    if (sess) {
      if (sess[1] !== lastSession) {
        lastSession = sess[1]
        info.sessions.push(sess[1])
        info.events.push({ t: ts, kind: 'session', text: t('Sesión: {name}', { name: sess[1] }), self: false })
      }
      continue
    }
    const st = body.match(/\[State Change\] Changing session state from (\S+) to (\S+)/)
    if (st) {
      info.events.push({ t: ts, kind: 'session', text: t('Estado: {from} → {to}', { from: st[1], to: st[2] }), self: false })
      continue
    }

    if (src.startsWith('steward')) {
      const mm = body.match(/Msg: (.*)$/)
      if (!mm) continue
      const msg = mm[1].trim()
      if (/^(No Further Action|Warning)$/i.test(msg)) continue
      const self = !!me && msg.toLowerCase().includes(me)
      let kind: LogEvent['kind'] | null = null
      let textOut = msg
      if (/reported contact/i.test(msg)) {
        kind = 'contact'
        textOut = msg.replace(/\(\d+\) reported contact \(([\d.]+)\) with (.*)/, (_, f, w) => ' · ' + t('contacto ({force}) con {other}', { force: f, other: w }))
      } else if (/penalt|served|stop\/go|drive.?through/i.test(msg)) kind = 'penalty'
      else if (/damage/i.test(msg)) {
        kind = 'damage'
        textOut = msg.replace(/\(\d+\) reports new suspension damage/, ' · ' + t('daño en suspensión'))
      } else if (/set new best for sector (\d)/.test(msg)) {
        kind = 'sector'
        textOut = msg.replace(/\(\d+\) set new best for sector (\d)/, (_, n) => ' · ' + t('mejor sector {n}', { n }))
      } else if (/ lap=\d+ point=\d+/.test(msg)) continue
      else if (/^[^:()]{1,40}: /.test(msg)) kind = 'chat'
      if (kind) info.events.push({ t: ts, kind, text: textOut, self })
    }
  }
  return info
}
