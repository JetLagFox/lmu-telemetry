import { useSyncExternalStore } from 'react'
import Popover from './ui/Popover'
import { LANGS, langStore, setLang } from '../lib/i18n'

/** Selector de idioma. `inline` lo pinta como lista dentro de otro menú. */
export default function LangPicker({ inline, onPick }: { inline?: boolean; onPick?: () => void }) {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get)
  const list = (close?: () => void) => (
    <div className="lang-list">
      {LANGS.map((l) => (
        <button
          key={l.id}
          className={`pop-item lang-item ${l.id === lang ? 'on' : ''}`}
          onClick={() => {
            close?.()
            onPick?.()
            setLang(l.id)
          }}
        >
          <span className="lang-code">{l.short}</span>
          {l.label}
        </button>
      ))}
    </div>
  )
  if (inline) return list()
  const cur = LANGS.find((l) => l.id === lang)!
  return (
    <Popover align="right" triggerClass="lang-btn" title={cur.label} trigger={() => <>{cur.short}</>}>
      {(close) => list(close)}
    </Popover>
  )
}
