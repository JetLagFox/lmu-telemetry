import { useEffect, useState, useSyncExternalStore } from 'react'
import { langStore } from './lib/i18n'
import Header from './components/Header'
import Home from './pages/Home'
import SessionPage from './pages/SessionPage'
import CommunityPage from './pages/CommunityPage'
import SetupPage from './pages/SetupPage'
import SyncOverlay from './components/SyncOverlay'
import UpdateNotice from './components/UpdateNotice'
import { desktop, startAutoSync, type DesktopConfig } from './lib/desktop'
import './app.css'

export type Route =
  | { page: 'home' }
  | { page: 'session'; id: string; tab?: string; lap?: number }
  | { page: 'community' }
  | { page: 'settings' }

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const parts = h.split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'session' && parts[1]) {
    return { page: 'session', id: parts[1], tab: parts[2], lap: parts[3] != null ? Number(parts[3]) : undefined }
  }
  if (parts[0] === 'community') return { page: 'community' }
  if (parts[0] === 'settings') return { page: 'settings' }
  return { page: 'home' }
}

export function navigate(path: string) {
  location.hash = path
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash)
  // al cambiar de idioma se vuelve a montar todo con los textos nuevos
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get)
  useEffect(() => {
    const on = () => setRoute(parseHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  // App de escritorio: sin carpetas configuradas, lo primero es elegirlas
  const [cfg, setCfg] = useState<DesktopConfig | null | undefined>(desktop ? undefined : null)
  const loadCfg = () =>
    desktop?.getConfig().then(({ config }) => {
      setCfg(config)
      if (config) startAutoSync()
    })
  useEffect(() => {
    loadCfg()
  }, [])

  if (desktop && cfg === undefined) return <div className="app" />
  if (desktop && (cfg === null || route.page === 'settings')) {
    return (
      <div className="app" key={lang}>
        <SetupPage
          initial={cfg}
          onDone={() => {
            loadCfg()
            if (route.page === 'settings') navigate('/')
          }}
        />
      </div>
    )
  }

  return (
    <div key={lang} className={`app ${route.page === 'session' && route.tab === 'analysis' ? 'immersive' : ''}`}>
      {route.page !== 'session' && <Header route={route} />}
      <main className="app-main">
        {route.page === 'home' && <Home />}
        {route.page === 'session' && <SessionPage key={route.id} id={route.id} tab={route.tab} lap={route.lap} />}
        {route.page === 'community' && <CommunityPage />}
      </main>
      {desktop && <SyncOverlay />}
      {desktop && route.page !== 'session' && <UpdateNotice />}
    </div>
  )
}
