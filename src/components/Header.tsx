import type { Route } from '../App'
import { communityEnabled } from '../lib/community'
import { isDesktop } from '../lib/desktop'
import SyncBadge from './SyncBadge'
import LangPicker from './LangPicker'
import { t } from '../lib/i18n'

export function Logo({ size = 34 }: { size?: number }) {
  // Marca propia (no es el logotipo oficial del juego)
  return (
    <svg width={size * 1.9} height={size} viewBox="0 0 76 40" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" x2="1">
          <stop offset="0" stopColor="#ff1d43" />
          <stop offset="1" stopColor="#ff4a0f" />
        </linearGradient>
      </defs>
      <path d="M10 4h12l-6 24h16l-3 8H1z" fill="url(#lg)" />
      <path d="M34 36l8-32h10l2 14 9-14h11l-8 32h-9l4-17-10 15h-5l-3-15-4 17z" fill="#fff" />
    </svg>
  )
}

export default function Header({ route }: { route: Route }) {
  return (
    <header className="app-header">
      <a href="#/" className="brand">
        <Logo />
        <div className="brand-text">
          <span className="brand-title">LMU Telemetry</span>
          <span className="brand-sub">{t('Análisis gratuito de telemetría')} · Le Mans Ultimate</span>
        </div>
      </a>
      <nav className="nav">
        <a href="#/" className={route.page === 'home' ? 'on' : ''}>
          {t('Mis sesiones')}
        </a>
        <a href="#/community" className={route.page === 'community' ? 'on' : ''}>
          {t('Comunidad')}{!communityEnabled && <span className="tag" style={{ marginLeft: 6 }}>local</span>}
        </a>
        {isDesktop && <a href="#/settings">{t('Carpetas')}</a>}
      </nav>
      {isDesktop && <SyncBadge />}
      <LangPicker />
    </header>
  )
}
