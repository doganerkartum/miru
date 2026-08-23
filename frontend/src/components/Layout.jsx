import { BarChart3, Bookmark, CalendarDays, CheckCircle2, Compass, History, Languages, LayoutDashboard, Menu, Moon, PlayCircle, Search, Star, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from '../router'
import { useI18n } from '../i18n'

const NAV = [
  { to: '/', labelKey: 'nav.home', icon: LayoutDashboard, end: true },
  { to: '/library/favorites', labelKey: 'nav.favorites', icon: Star },
  { to: '/library/current', labelKey: 'nav.current', icon: PlayCircle },
  { to: '/library/watchlist', labelKey: 'nav.watchlist', icon: Bookmark },
  { to: '/library/completed', labelKey: 'nav.completed', icon: CheckCircle2 },
  { to: '/history', labelKey: 'nav.history', icon: History },
  { to: '/discover', labelKey: 'nav.discover', icon: Compass },
  { to: '/upcoming', labelKey: 'nav.upcoming', icon: CalendarDays },
  { to: '/stats', labelKey: 'nav.stats', icon: BarChart3 },
]

const MOBILE_NAV = [
  NAV[0],
  { ...NAV[2], labelKey: 'nav.currentShort' },
  { ...NAV[1], labelKey: 'nav.favoritesShort' },
  { ...NAV[5], labelKey: 'nav.historyShort' },
  NAV[6],
]

export default function Layout({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('watchtrack-theme') || 'dark')
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { language, t, toggleLanguage } = useI18n()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('watchtrack-theme', theme)
  }, [theme])
  useEffect(() => setMobileOpen(false), [location.pathname])

  const renderNav = (items) => items.map(({ to, labelKey, icon: Icon, end }) => (
    <NavLink to={to} end={end} key={to} className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
      <Icon size={20} /><span>{t(labelKey)}</span>
    </NavLink>
  ))

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand"><span className="brand-mark"><PlayBrand /></span><div><strong>WatchTrack</strong><small>{t('brand.subtitle')}</small></div></div>
        <nav>{renderNav(NAV)}</nav>
        <div className="sidebar-bottom">
          <button className="language-button" onClick={toggleLanguage} aria-label={t('language.switch')}>
            <Languages size={18} /><span>Türkçe / English</span><strong>{language.toUpperCase()}</strong>
          </button>
          <button className="theme-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span>{theme === 'dark' ? t('theme.light') : t('theme.dark')}</span>
          </button>
          <div className="profile"><span>B</span><div><strong>{t('profile.me')}</strong><small>{t('profile.local')}</small></div></div>
        </div>
      </aside>
      {mobileOpen && <button className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-label={t('menu.close')} />}
      <main className="main-content">
        <header className="mobile-header">
          <button onClick={() => setMobileOpen(!mobileOpen)} aria-label={t('menu.open')}>{mobileOpen ? <X /> : <Menu />}</button>
          <div className="mobile-brand"><PlayBrand /> WatchTrack</div>
          <NavLink to="/discover" aria-label={t('search')}><Search /></NavLink>
        </header>
        {children}
      </main>
      <nav className="bottom-nav">{renderNav(MOBILE_NAV)}</nav>
    </div>
  )
}

function PlayBrand() {
  return <span className="play-brand" aria-hidden="true" />
}
