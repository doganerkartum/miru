import { BarChart3, Bookmark, CalendarDays, CheckCircle2, Compass, LayoutDashboard, Menu, Moon, PlayCircle, Search, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from '../router'

const NAV = [
  { to: '/', label: 'Ana Sayfa', icon: LayoutDashboard, end: true },
  { to: '/library/current', label: 'Güncel İzlenenler', icon: PlayCircle },
  { to: '/library/watchlist', label: 'İzlenecekler', icon: Bookmark },
  { to: '/library/completed', label: 'İzlenmişler', icon: CheckCircle2 },
  { to: '/discover', label: 'Keşfet', icon: Compass },
  { to: '/upcoming', label: 'Yaklaşanlar', icon: CalendarDays },
  { to: '/stats', label: 'İstatistikler', icon: BarChart3 },
]

const MOBILE_NAV = [
  NAV[0],
  { ...NAV[1], label: 'Güncel' },
  NAV[4],
  NAV[5],
  NAV[6],
]

export default function Layout({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('watchtrack-theme') || 'dark')
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('watchtrack-theme', theme)
  }, [theme])
  useEffect(() => setMobileOpen(false), [location.pathname])

  const renderNav = (items) => items.map(({ to, label, icon: Icon, end }) => (
    <NavLink to={to} end={end} key={to} className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
      <Icon size={20} /><span>{label}</span>
    </NavLink>
  ))

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand"><span className="brand-mark"><PlayBrand /></span><div><strong>WatchTrack</strong><small>kişisel arşiv</small></div></div>
        <nav>{renderNav(NAV)}</nav>
        <div className="sidebar-bottom">
          <button className="theme-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span>{theme === 'dark' ? 'Açık tema' : 'Koyu tema'}</span>
          </button>
          <div className="profile"><span>B</span><div><strong>Ben</strong><small>Yerel profil</small></div></div>
        </div>
      </aside>
      {mobileOpen && <button className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat" />}
      <main className="main-content">
        <header className="mobile-header">
          <button onClick={() => setMobileOpen(!mobileOpen)} aria-label="Menü">{mobileOpen ? <X /> : <Menu />}</button>
          <div className="mobile-brand"><PlayBrand /> WatchTrack</div>
          <NavLink to="/discover" aria-label="Ara"><Search /></NavLink>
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
