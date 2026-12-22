import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BrandBadge, TYPE_CLASS } from '../components/analysis/CompareDialog'
import { carBrand, entryName } from '../lib/brands'
import { isDesktop, syncStore } from '../lib/desktop'
import { deleteSession, listSessions, saveRef, storageEstimate } from '../lib/db'
import { mergeStoredStintsOnce } from '../lib/importer'
import { importFiles, type ImportResult } from '../lib/importer'
import { decodeSharedLap } from '../lib/share'
import type { SessionSummary } from '../lib/types'
import { fmtBytes, fmtDate, fmtLap, sessionTypeLabel } from '../lib/format'
import { navigate } from '../App'
import Records from '../components/Records'
import TrackThumb from '../components/TrackThumb'
import { SUPPORT_URL } from '../lib/support'
import { t } from '../lib/i18n'

const DEV_SAMPLES = [
  'Circuit_de_Barcelona_R_2026-12-20T19_05_57Z.duckdb',
  'Aut__dromo_Jos___Carlos_Pace_R_2026-12-19T14_45_54Z.duckdb',
  'Aut__dromo_Jos___Carlos_Pace_R_2026-12-20T23_45_03Z.duckdb',
  'trace_2026_12_19_15_28_34-93.txt',
  'trace_2026_12_20_19_35_20-62.txt',
  'trace_2026_12_21_00_10_20-46.txt',
]

interface Progress {
  file: string
  p: number
  msg: string
}

export default function Home() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [results, setResults] = useState<ImportResult[]>([])
  const [drag, setDrag] = useState(false)
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)

  const refresh = useCallback(async () => {
    await mergeStoredStintsOnce()
    setSessions(await listSessions())
    setUsage(await storageEstimate())
  }, [])
  // escritorio: cada vez que termina una sincronización se refresca la lista
  const sync = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  useEffect(() => {
    refresh()
  }, [refresh, sync.lastRun])

  const handleFiles = async (files: File[]) => {
    if (!files.length) return
    setBusy(true)
    setResults([])
    try {
      const out: ImportResult[] = []
      for (const f of files.filter((f) => /\.lmulap$/i.test(f.name))) {
        try {
          const lap = decodeSharedLap(await f.arrayBuffer())
          await saveRef(lap)
          out.push({ file: f.name, ok: true, message: t('Vuelta de referencia de {driver} ({time}) guardada', { driver: lap.driver, time: fmtLap(lap.lapTime) }) })
        } catch (e) {
          out.push({ file: f.name, ok: false, message: (e as Error).message })
        }
      }
      out.push(...(await importFiles(files, (file, p, msg) => setProgress({ file, p, msg }))))
      setResults(out)
      await refresh()
      const ok = out.filter((r) => r.ok && r.sessionId)
      if (ok.length === 1 && out.length === 1) navigate(`/session/${ok[0].sessionId}`)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const loadSamples = async () => {
    const files: File[] = []
    for (const name of DEV_SAMPLES) {
      const r = await fetch(`/__samples/${name}`)
      if (r.ok) files.push(new File([await r.blob()], name))
    }
    handleFiles(files)
  }

  // filtros de la lista
  const [fTrack, setFTrack] = useState('')
  const [fClass, setFClass] = useState('')
  const [fType, setFType] = useState('')
  const [fBrand, setFBrand] = useState('')
  const [query, setQuery] = useState('')
  const trackOf = (s: SessionSummary) => s.meta.layout || s.meta.track
  const brandOf = (s: SessionSummary) => carBrand(s.meta.car, s.meta.carClass)?.brand ?? ''
  const options = useMemo(() => {
    const all = sessions ?? []
    const uniq = (f: (s: SessionSummary) => string) => [...new Set(all.map(f).filter(Boolean))].sort()
    return { tracks: uniq(trackOf), classes: uniq((s) => s.meta.carClass), types: uniq((s) => s.meta.sessionType), brands: uniq(brandOf) }
  }, [sessions])
  const list = useMemo(
    () =>
      (sessions ?? [])
        .filter((s) => (!fTrack || trackOf(s) === fTrack) && (!fClass || s.meta.carClass === fClass) && (!fType || s.meta.sessionType === fType) && (!fBrand || brandOf(s) === fBrand))
        .filter((s) => {
          const q = query.trim().toLowerCase()
          if (!q) return true
          const b = carBrand(s.meta.car, s.meta.carClass)
          return [trackOf(s), s.meta.car, s.meta.carClass, b?.brand, b?.model, sessionTypeLabel(s.meta.sessionType), fmtDate(s.meta.recordingTime)].some((v) => v?.toLowerCase().includes(q))
        })
        .sort((a, b) => b.meta.recordingTime.localeCompare(a.meta.recordingTime)),
    [sessions, fTrack, fClass, fType, fBrand, query],
  )
  const anyFilter = !!(fTrack || fClass || fType || fBrand || query)

  // carga por páginas al hacer scroll
  const PAGE = 20
  const [shown, setShown] = useState(PAGE)
  useEffect(() => setShown(PAGE), [fTrack, fClass, fType, fBrand, query])
  const more = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = more.current
    if (!el) return
    const io = new IntersectionObserver((es) => es[0].isIntersecting && setShown((n) => n + PAGE), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [list.length, shown])

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-bg" />
        <div className="hero-content">
          <h1>
            <span className="fade-up" style={{ display: 'block' }}>
              {t('Tu telemetría.')}
            </span>
            <span className="accent fade-up" style={{ display: 'block', animationDelay: '0.4s' }}>
              {t('Sin pagar nada.')}
            </span>
          </h1>
          <p className="dim fade-up" style={{ animationDelay: '0.6s' }}>
            {isDesktop
              ? t('Cada sesión que corras aparece aquí sola: trazada, frenadas, aceleración, marchas, neumáticos… punto a punto. Todo se lee de tu PC, nada se sube a internet.')
              : t('Sube los ficheros que Le Mans Ultimate guarda tras cada sesión y analiza trazada, frenadas, aceleración, marchas, neumáticos… punto a punto. Todo se procesa en tu navegador: tus ficheros no salen de tu equipo.')}
          </p>
        </div>

        <label
          className={`dropzone fade-up ${drag ? 'drag' : ''} ${busy ? 'busy' : ''}`}
          style={{ animationDelay: '0.8s' }}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            handleFiles([...e.dataTransfer.files])
          }}
        >
          <input
            type="file"
            multiple
            accept=".duckdb,.txt,.log,.lmulap"
            disabled={busy}
            onChange={(e) => {
              handleFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          {busy && progress ? (
            <div className="dz-progress">
              <div className="display">{t('Procesando')}</div>
              <div className="dim small">{progress.file}</div>
              <div className="bar">
                <div style={{ width: `${Math.round(progress.p * 100)}%` }} />
              </div>
              <div className="faint small mono">{progress.msg}</div>
            </div>
          ) : (
            <>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M12 16V4m0 0l-5 5m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" />
              </svg>
              <div className="display dz-title">{isDesktop ? t('Añadir ficheros sueltos') : t('Arrastra aquí tus ficheros')}</div>
              <div className="dim small">
                {isDesktop ? t('Vueltas .lmulap de otros pilotos o sesiones de otra carpeta') : t('.duckdb de Telemetry · .txt de Log · .lmulap de otros pilotos')}
              </div>
              <span className="btn red" style={{ marginTop: 12 }}>
                {t('Seleccionar ficheros')}
              </span>
            </>
          )}
        </label>
      </section>

      {results.length > 0 && (
        <section className="results">
          {results.map((r, i) => (
            <div key={i} className={`result ${r.ok ? 'ok' : 'ko'}`}>
              <span className="tag">{r.ok ? 'OK' : t('Error')}</span>
              <span className="mono small">{r.file}</span>
              <span className="dim">{r.message}</span>
              {r.sessionId && (
                <a className="btn sm ghost" href={`#/session/${r.sessionId}`}>
                  {t('Abrir')}
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      {!isDesktop && <section className="paths card fade-up" style={{ animationDelay: '0.9s' }}>
        <div>
          <h3>{t('¿Dónde están mis ficheros?')}</h3>
          <p className="dim small">{t('Activa la telemetría en el juego (Ajustes → Telemetría) y, tras cada sesión, busca en:')}</p>
        </div>
        <div className="path-list">
          <div>
            <span className="tag red">{t('Telemetría')}</span>
            <code>C:\Program Files (x86)\Steam\steamapps\common\Le Mans Ultimate\UserData\Telemetry</code>
          </div>
          <div>
            <span className="tag">Log</span>
            <code>C:\Program Files (x86)\Steam\steamapps\common\Le Mans Ultimate\UserData\Log</code>
          </div>
          <p className="faint small">
            {t('El log (trace_*.txt) es opcional: añade contactos, penalizaciones, daños y versión del juego. Súbelo junto a la telemetría de esa misma sesión.')}
          </p>
        </div>
        {import.meta.env.DEV && (
          <button className="btn ghost sm" onClick={loadSamples} disabled={busy}>
            {t('Cargar ficheros de ejemplo (dev)')}
          </button>
        )}
      </section>}

      {sessions && <Records sessions={sessions} />}

      <section className="sessions">
        <div className="section-head">
          <h2 className="outline-title">{t('Mis sesiones')}</h2>
          {usage && <span className="faint small">{t('Almacenamiento local: {size}', { size: fmtBytes(usage.usage) })}</span>}
        </div>
        {sessions && sessions.length === 0 && <p className="dim">{t('Todavía no has subido ninguna sesión.')}</p>}
        {sessions && sessions.length > 0 && (
          <div className="sess-filters">
            <label className="sf-search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar circuito, coche…')} spellCheck={false} />
            </label>
            <FilterSelect label={t('Circuito')} value={fTrack} onChange={setFTrack} options={options.tracks.map((v) => [v, v])} />
            <FilterSelect label={t('Clase')} value={fClass} onChange={setFClass} options={options.classes.map((v) => [v, v])} />
            <FilterSelect label={t('Sesión')} value={fType} onChange={setFType} options={options.types.map((v) => [v, sessionTypeLabel(v)])} />
            <FilterSelect label={t('Marca')} value={fBrand} onChange={setFBrand} options={options.brands.map((v) => [v, v])} />
            {anyFilter && (
              <button
                className="sf-clear"
                onClick={() => {
                  setFTrack('')
                  setFClass('')
                  setFType('')
                  setFBrand('')
                  setQuery('')
                }}
              >
                {t('Quitar filtros')}
              </button>
            )}
            <span className="sf-count faint small">{list.length === 1 ? t('1 sesión') : t('{n} sesiones', { n: list.length })}</span>
          </div>
        )}
        <div className="sess-list">
          {list.length > 0 && (
            <div className="sess-row head">
              <span />
              <span>{t('Circuito')}</span>
              <span>{t('Coche')}</span>
              <span className="r">{t('Mejor vuelta')}</span>
              <span className="r">{t('Vueltas')}</span>
              <span className="r">{t('Fecha')}</span>
              <span />
            </div>
          )}
          {list.slice(0, shown).map((s, i) => {
            const best = s.bestLapIndex != null ? s.laps[s.bestLapIndex] : null
            const b = carBrand(s.meta.car, s.meta.carClass)
            return (
              <a key={s.id} href={`#/session/${s.id}`} className="sess-row fade-up" style={{ animationDelay: `${Math.min(i % PAGE, 10) * 0.03}s` }}>
                <TrackThumb layout={trackOf(s)} sessionId={s.id} size={44} />
                <span className="sr-track">
                  <b>{trackOf(s)}</b>
                  <small>
                    <span className={`type-txt ${TYPE_CLASS[s.meta.sessionType] ?? ''}`}>{sessionTypeLabel(s.meta.sessionType)}</span>
                    {s.meta.carClass && <> · {s.meta.carClass}</>}
                  </small>
                </span>
                <span className="sr-car" title={entryName(s.meta.car)}>
                  <BrandBadge car={s.meta.car} carClass={s.meta.carClass} />
                  <small>{b?.model || entryName(s.meta.car) || t('Coche desconocido')}</small>
                </span>
                <span className="sr-best mono r">{fmtLap(best?.time)}</span>
                <span className="sr-laps mono r">{s.laps.filter((l) => l.complete).length}</span>
                <span className="sr-date r">{fmtDate(s.meta.recordingTime)}</span>
                <button
                  className="sc-del"
                  title={t('Eliminar sesión')}
                  onClick={async (e) => {
                    e.preventDefault()
                    if (confirm(t('¿Eliminar esta sesión de tu navegador? No se puede deshacer.'))) {
                      await deleteSession(s.id)
                      refresh()
                    }
                  }}
                >
                  ×
                </button>
              </a>
            )
          })}
          {shown < list.length && <div ref={more} className="sess-more faint small">{t('Cargando más sesiones…')}</div>}
          {anyFilter && list.length === 0 && <p className="dim sess-empty">{t('Ninguna sesión coincide con los filtros.')}</p>}
        </div>
      </section>

      {SUPPORT_URL && (
        <div className="support">
          <a className="btn ghost" href={SUPPORT_URL} target="_blank" rel="noreferrer">
            ☕ {t('Invítame a un café')}
          </a>
          <span className="faint small">{t('La app es gratis; si te ayuda a bajar tiempos, puedes apoyar su desarrollo.')}</span>
        </div>
      )}
      <footer className="foot faint small">
        {t('Proyecto de la comunidad, gratuito y sin ánimo de lucro. No afiliado a Motorsport Games, Studio 397, ACO ni FIA WEC. «Le Mans Ultimate» es una marca de sus respectivos propietarios.')}
      </footer>
    </div>
  )
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className={`sf ${value ? 'on' : ''}`}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('Todos')}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}
