import { ArrowRight, Bookmark, CalendarDays, Compass, History, LayoutDashboard, LoaderCircle, PlayCircle, Search, Star } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useI18n } from '../i18n'
import { useNavigate } from '../router'
import Poster from './Poster'

const SHORTCUTS = [
  ['/', 'nav.home', LayoutDashboard],
  ['/library/current', 'nav.current', PlayCircle],
  ['/library/watchlist', 'nav.watchlist', Bookmark],
  ['/library/favorites', 'nav.favorites', Star],
  ['/history', 'nav.history', History],
  ['/upcoming', 'nav.upcoming', CalendarDays],
  ['/discover', 'nav.discover', Compass],
]

export default function QuickSearch({ onClose }) {
  const { t, typeLabels, statusLabels } = useI18n()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef(null)
  const dialog = useRef(null)
  const listId = useId()
  const search = query.trim()
  const close = useRef(onClose)
  close.current = onClose
  const options = search ? [
    ...results.map((item) => ({ to: `/library/${item.id}`, label: item.title, item })),
    { to: `/discover?q=${encodeURIComponent(search)}`, label: t('quick.online', { query: search }), icon: Search },
  ] : SHORTCUTS.map(([to, key, icon]) => ({ to, label: t(key), icon }))
  const selected = Math.min(active, options.length - 1)
  const go = (to) => { close.current(); navigate(to) }

  useEffect(() => {
    const previous = document.activeElement
    const previousOverflow = document.body.style.overflow
    const appRoot = document.getElementById('root')
    const wasInert = appRoot?.inert
    if (appRoot) appRoot.inert = true
    document.body.style.overflow = 'hidden'
    input.current?.focus()
    const keys = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current() }
      if (event.key === 'Tab') {
        const focusable = [...dialog.current.querySelectorAll('input, button:not([disabled])')].filter((node) => node.tabIndex >= 0)
        const first = focusable[0], last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('keydown', keys)
      document.body.style.overflow = previousOverflow
      if (appRoot) appRoot.inert = wasInert
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let live = true
    setResults([]); setError(''); setActive(0); setLoading(Boolean(search))
    if (!search) return () => { live = false; controller.abort() }
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/library?${new URLSearchParams({ status: 'all', q: search, per_page: '8' })}`, { signal: controller.signal })
        if (live) setResults(data.items)
      } catch (err) { if (live && err.name !== 'AbortError') setError(err.message) }
      finally { if (live) setLoading(false) }
    }, 200)
    return () => { live = false; clearTimeout(timer); controller.abort() }
  }, [search])

  const handleNavigation = (event) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      setActive(next)
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: 'nearest' })
    }
    if (event.key === 'Enter' && options[selected]) { event.preventDefault(); go(options[selected].to) }
  }

  return createPortal(<div className="quick-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="quick-dialog" role="dialog" aria-modal="true" aria-label={t('quick.title')} ref={dialog}>
      <div className="quick-input-row"><Search size={22} /><input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={handleNavigation} placeholder={t('quick.placeholder')} aria-label={t('quick.title')} role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-activedescendant={`${listId}-${selected}`} autoComplete="off" /><button onClick={onClose} aria-label={t('quick.close')}>ESC</button></div>
      <div className="quick-body">
        <p className="quick-section-label">{t(search ? 'quick.results' : 'quick.shortcuts')}</p>
        {loading && <p className="quick-message" role="status"><LoaderCircle size={15} className="spin" /> {t('loading')}</p>}
        {error && <p className="quick-message" role="alert">{error}</p>}
        {search && !loading && !error && !results.length && <p className="quick-message">{t('quick.empty')}</p>}
        <div id={listId} role="listbox" aria-label={t('quick.results')}>
          {options.map(({ to, label, item, icon: Icon }, index) => <div role="option" aria-selected={index === selected} id={`${listId}-${index}`} key={to} className="quick-result" onMouseEnter={() => setActive(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => go(to)}>
            {item ? <Poster src={item.poster_url} alt="" /> : <Icon size={20} />}
            <div><strong>{label}</strong>{item && <small>{typeLabels[item.media_type]} · {statusLabels[item.watch.status]}</small>}</div><ArrowRight size={16} />
          </div>)}
        </div>
        <span className="sr-only" role="status">{!loading && search ? t('quick.count', { count: results.length }) : t('quick.hint')}</span>
      </div>
      <footer className="quick-footer"><span><kbd>↑ ↓</kbd>{t('quick.navigate')}</span><span><kbd>↵</kbd>{t('quick.select')}</span><span><kbd>esc</kbd>{t('quick.close')}</span></footer>
    </section>
  </div>, document.body)
}
