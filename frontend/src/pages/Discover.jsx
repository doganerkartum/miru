import { ArrowRight, Clapperboard, Compass, Film, LoaderCircle, Plus, Search, Sparkles, Star, Tv2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from '../router'
import { addMedia, api, searchMedia } from '../api'
import Poster from '../components/Poster'
import DiscoverPreview from '../components/DiscoverPreview'
import DiscoverBackdrop from '../components/DiscoverBackdrop'
import { useToast } from '../components/Toast'
import { useI18n } from '../i18n'
import { ArrowLeft, ArrowUp, SlidersHorizontal } from 'lucide-react'
import './DiscoverFilters.css'

const genres = ['action', 'animation', 'comedy', 'crime', 'documentary', 'drama', 'family', 'fantasy', 'mystery', 'scifi']
const lastYear = new Date().getFullYear() + 5
const years = Array.from({ length: lastYear - 1887 }, (_, index) => lastYear - index)
const startYears = years.filter(year => year <= new Date().getFullYear())

const CATEGORIES = [
  { key: 'blockbusters', query: 'Dune', type: 'movie', image: 'https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg', icon: Film },
  { key: 'binge', query: 'Dark', type: 'tv', image: 'https://image.tmdb.org/t/p/w1280/3lBDg3i6nn5R2NKFCJ6oKyUo2j5.jpg', icon: Tv2 },
  { key: 'anime', query: 'Frieren', type: 'anime', image: 'https://cdn.myanimelist.net/images/anime/1015/138006l.jpg', icon: Sparkles },
  { key: 'animation', query: 'Spirited Away', type: 'anime', image: 'https://image.tmdb.org/t/p/w1280/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg', icon: Clapperboard },
]

const FRANCHISES = [
  { key: 'marvel', query: 'Avengers', type: 'movie', image: 'https://image.tmdb.org/t/p/w1280/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg' },
  { key: 'starWars', query: 'Star Wars', type: 'all', image: 'https://image.tmdb.org/t/p/w1280/8BTsTfln4jlQrLXUBquXJ0ASQy9.jpg' },
  { key: 'wizarding', query: 'Harry Potter', type: 'movie', image: 'https://image.tmdb.org/t/p/w1280/kmEsQL2vOTA0jnM28fXS45Ky8kX.jpg' },
  { key: 'middleEarth', query: 'The Lord of the Rings', type: 'movie', image: 'https://image.tmdb.org/t/p/w1280/x2RS3uTcsJJ9IfjNPcgDmukoEcQ.jpg' },
  { key: 'dc', query: 'Batman', type: 'all', image: 'https://image.tmdb.org/t/p/w1280/b0PlSFdDwbyK0cf5RxwDpaOJQvQ.jpg' },
  { key: 'ghibli', query: 'Spirited Away', type: 'anime', image: 'https://image.tmdb.org/t/p/w1280/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg' },
]

const resultKey = (item) => `${item.source}-${item.media_type}-${item.external_id}`

export default function Discover() {
  const { statusLabels, t, typeLabels } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const urlQuery = new URLSearchParams(location.search).get('q') || ''
  const [query, setQuery] = useState(urlQuery)
  const [type, setType] = useState('all')
  const [shuffle, setShuffle] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [filters, setFilters] = useState({})
  const count = Object.keys(filters).length
  const params = new URLSearchParams(filters)
  // The API's "after" date is exclusive, so include January 1 via the previous day.
  if (filters.after) params.set('after', (Number(filters.after) - 1) + '-12-31')
  const suffix = count ? '&' + params : ''
  const updateFilter = (key, value) => {
    const next = { ...filters }
    if (key === 'year' && value) delete next.after
    if (key === 'after' && value) delete next.year
    if (value) next[key] = value
    else delete next[key]
    setFilters(next)
    if (!query.trim()) setShuffle(n => n + 1)
  }
  const [results, setResults] = useState([])
  const [warnings, setWarnings] = useState([])
  const [loading, setLoading] = useState(false)
  const [moreState, setMoreState] = useState('idle')
  const [adding, setAdding] = useState(null)
  const [meta, setMeta] = useState(null)
  const toast = useToast()
  const input = useRef(null)
  const addedKeys = useRef(new Set())
  const feed = useRef(null)

  useEffect(() => { api('/meta').then(setMeta).catch(() => {}) }, [])
  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get('q') || '')
    setType('all')
    setShuffle(0)
    setExpanded(false)
    setFilters({})
  }, [location])
  useEffect(() => {
    let live = true
    const controller = new AbortController()
    const randomMode = query.trim().length === 0 && shuffle > 0
    const loadPage = (page) => {
      const params = suffix + (page ? '&page=' + page : '')
      return randomMode ? api(`/search?random=1&type=${type}${params}`, { signal: controller.signal })
        : searchMedia(query, type, { signal: controller.signal, filters: params })
    }
    const seen = new Set()
    const reserve = []
    let page = 0
    function collect(data) {
      page = data.page || page + 1
      for (const candidate of [...data.results, ...(data.reserve || [])]) {
        const key = resultKey(candidate)
        if (!candidate.in_library && !seen.has(key) && !addedKeys.current.has(key)) {
          reserve.push(candidate)
          seen.add(key)
        }
      }
    }
    let pending = Promise.resolve()
    async function refill(size) {
      for (let attempt = 0; live && reserve.length < size && page < 500 && attempt < 3; attempt++) {
        const data = await loadPage(page + 1)
        if (!data.results.length && data.warnings?.length) throw new Error('Unavailable')
        collect(data)
        if (!data.results.length && !randomMode) break
      }
    }
    feed.current = {
      reserve,
      prepare: (size = 1) => {
        pending = pending.catch(() => {}).then(() => refill(size))
        return pending
      },
    }
    setMoreState('idle')
    setResults([]); setWarnings([]); setLoading(query.trim().length >= 2 || randomMode)
    if (query.trim().length < 2 && !randomMode) return undefined
    const timer = setTimeout(async () => {
      try {
        const data = await loadPage()
        if (!live) return
        collect(data)
        setResults(reserve.splice(0, 20))
        setWarnings(data.warnings || [])
      } catch (err) {
        if (live && err.name !== 'AbortError') setWarnings([t('discover.unavailable')])
      } finally {
        if (live) setLoading(false)
      }
    }, randomMode ? 80 : 250)
    return () => { live = false; clearTimeout(timer); controller.abort() }
  }, [query, type, t, shuffle, suffix])

  const chooseCollection = ({ query: nextQuery, type: nextType }) => {
    setType(nextType)
    setQuery(nextQuery)
    input.current?.focus()
  }

  const clearSearch = () => {
    setShuffle(count ? 1 : 0)
    setQuery('')
    setType('all')
    input.current?.focus()
  }

  const add = async (item, status) => {
    const key = `${resultKey(item)}-${status}`
    const next = feed.current
    const ready = next.prepare().catch(() => {})
    setAdding(key)
    try {
      await addMedia({ source: item.source, external_id: item.external_id, media_type: item.media_type, status })
      addedKeys.current.add(resultKey(item))
      await ready
      const replacement = feed.current === next ? next.reserve.shift() : null
      setResults(all => all.flatMap(result => resultKey(result) !== resultKey(item)
        ? [result] : replacement ? [replacement] : []))
      toast(t('discover.added', { title: item.title }))
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setAdding(null)
    }
  }

  const loadMore = async () => {
    const current = feed.current
    setMoreState('loading')
    try {
      await current.prepare(20)
      if (current !== feed.current) return
      const batch = current.reserve.splice(0, 20)
      setResults(previous => [...previous, ...batch])
      setMoreState(batch.length ? 'idle' : 'empty')
    } catch {
      if (current === feed.current) setMoreState('error')
    }
  }

  const hasQuery = query.trim().length >= 2
  const randomMode = query.trim().length === 0 && shuffle > 0

  return (
    <div className="page discover-page">
      <section className="discover-hero">
        <DiscoverBackdrop type={type} results={results} />
        {(query || shuffle || count || expanded || urlQuery) ? (
          <button type="button" className="discover-return" onClick={() => navigate('/discover', { replace: true })}>
            <ArrowLeft size={18} /> {t('discover.return')}
          </button>
        ) : null}
        <div className="discover-hero-copy">
          <span className="eyebrow"><Compass size={15} /> {t('discover.eyebrow')}</span>
          <h1>{t('discover.title')}</h1>
          <p>{t('discover.description')}</p>
        </div>
        <div className="discover-search-shell">
          <div className="discover-search">
            <Search size={23} />
            <input ref={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('discover.placeholder')} aria-label={t('discover.searchAria')} />
            {loading ? <LoaderCircle className="spin" size={21} /> : query && <button type="button" onClick={clearSearch} aria-label={t('discover.clearSearch')}><X size={19} /></button>}
          </div>
          <div className="discover-tabs">{[['all', t('discover.all')], ['movie', t('discover.movies')], ['tv', t('discover.shows')], ['anime', t('discover.anime')]].map(([key, label]) => <button className={type === key ? 'active' : ''} key={key} onClick={() => { setType(key); setShuffle((value) => value + 1) }}>{key === 'movie' ? <Film size={17} /> : key === 'all' ? <Compass size={17} /> : key === 'anime' ? <Sparkles size={17} /> : <Tv2 size={17} />}{label}</button>)}
            <button type="button" className={count ? 'active' : ''} aria-expanded={expanded} aria-controls="discover-filters" onClick={() => setExpanded(!expanded)}>
              <SlidersHorizontal size={16} /> {t('filter.open')}{count ? ' · ' + count : ''}
            </button>
          </div>
          {expanded && <div className="discover-filters" id="discover-filters">
            <label>{t('filter.after')}
              <select value={filters.after || ''} onChange={event => updateFilter('after', event.target.value)}>
                <option value="">{t('discover.all')}</option>
                {startYears.map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            {Object.entries({
              genre: genres.map(g => [g, t('filter.' + g)]),
              year: years.map(y => [y, y]),
              rating: [5, 6, 7, 8, 9].map(n => [n, n + '+']),
              sort: [['votes', t('filter.popular')],
                ['newest', t('filter.newest')], ['rating', t('filter.highest')], ['title', 'A–Z']],
            }).map(([key, options]) => <label key={key}>{t('filter.' + key)}
              <select value={filters[key] || ''} onChange={event => updateFilter(key, event.target.value)}>
                <option value="">{t(key === 'sort' ? 'filter.default' : 'discover.all')}</option>
                {options.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
              </select>
            </label>)}
            <button type="button" disabled={!count} onClick={() => setFilters({})}><X size={15} />{t('filter.reset')}</button>
            {randomMode && filters.sort === 'newest' && Number(filters.year || 0) <= new Date().getFullYear() &&
              <small style={{ gridColumn: '1 / -1' }}>{t('filter.newestHint')}</small>}
          </div>}
        </div>
      </section>

      {!meta?.tmdb_configured && <div className="api-note"><span>{t('discover.apiNote')}</span><code>backend/.env → TMDB_API_KEY</code></div>}
      {warnings.length > 0 && (hasQuery || randomMode) && <div className="catalog-notice" role="status">
        <span>{!results.length ? t('discover.unavailable') : t('discover.partial')}</span>
        <button type="button" className="button secondary" onClick={() => setShuffle((value) => value + 1)}>{t('error.retry')}</button>
      </div>}

      {!hasQuery && !randomMode ? <DiscoveryHub onSelect={chooseCollection} t={t} /> : warnings.length && !results.length ? null : <SearchContent results={results} loading={loading} query={query} randomMode={randomMode} adding={adding} add={add} t={t} typeLabels={typeLabels} statusLabels={statusLabels} />}
      {randomMode && results.length > 0 && <div className="discover-more">
        <button type="button" aria-label={t('discover.more')} title={t('discover.more')}
          disabled={!!adding || moreState === 'loading'} onClick={loadMore}>
          {moreState === 'loading' ? <LoaderCircle className="spin" size={26} /> : <Plus size={28} />}
        </button>
        <button type="button" className="discover-top" aria-label={t('discover.top')} title={t('discover.top')}
          onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
          <ArrowUp size={23} />
        </button>
        {moreState === 'empty' && <span role="status">{t('discover.noMore')}</span>}
        {moreState === 'error' && <span role="alert">{t('discover.unavailable')}</span>}
      </div>}
    </div>
  )
}

function DiscoveryHub({ onSelect, t }) {
  return <div className="discovery-hub">
    <DiscoverySection eyebrow={t('discover.categoriesEyebrow')} title={t('discover.categoriesTitle')} description={t('discover.categoriesDescription')}>
      <div className="discover-category-grid">{CATEGORIES.map((item) => {
        const Icon = item.icon
        return <button className="discover-category-card" type="button" onClick={() => onSelect(item)} style={{ '--discover-image': `url(${item.image})` }} key={item.key}>
          <span className="discover-card-icon"><Icon size={18} /></span>
          <span className="discover-card-copy"><small>{t(`discover.category.${item.key}.eyebrow`)}</small><strong>{t(`discover.category.${item.key}.title`)}</strong></span>
          <ArrowRight size={20} />
        </button>
      })}</div>
    </DiscoverySection>

    <DiscoverySection eyebrow={t('discover.franchisesEyebrow')} title={t('discover.franchisesTitle')} description={t('discover.franchisesDescription')}>
      <div className="discover-franchise-grid">{FRANCHISES.map((item, index) => <button className="discover-franchise-card" type="button" onClick={() => onSelect(item)} style={{ '--discover-image': `url(${item.image})` }} key={item.key}>
        <span className="discover-franchise-index">{String(index + 1).padStart(2, '0')}</span>
        <span><small>{t('discover.franchiseLabel')}</small><strong>{t(`discover.franchise.${item.key}`)}</strong></span>
        <ArrowRight size={19} />
      </button>)}</div>
    </DiscoverySection>
  </div>
}

function DiscoverySection({ eyebrow, title, description, children }) {
  return <section className="discover-section">
    <div className="discover-section-heading"><div><span>{eyebrow}</span><h2>{title}</h2></div><p>{description}</p></div>
    {children}
  </section>
}

function SearchContent({ results, loading, query, randomMode, adding, add, t, typeLabels, statusLabels }) {
  if (loading && !results.length) return <div className="discover-loading-grid" aria-label={t('loading')}>{Array.from({ length: 8 }, (_, index) => <span key={index} />)}</div>
  if (!loading && !results.length) return <div className="empty-state"><div className="empty-icon"><Search /></div><h3>{t('discover.notFound')}</h3><p>{t('discover.notFoundText')}</p></div>

  return <section className="discover-results-section">
    <div className="discover-results-heading"><div><span>{t('discover.resultsEyebrow')}</span><h2>{randomMode ? t('discover.randomTitle') : t('discover.resultsTitle', { query })}</h2></div><strong>{t('discover.resultCount', { count: results.length })}</strong></div>
    <div className="discover-results-grid">{results.map((item) => <SearchResultCard item={item} adding={adding} add={add} t={t} typeLabels={typeLabels} statusLabels={statusLabels} key={resultKey(item)} />)}</div>
  </section>
}

function SearchResultCard({ item, adding, add, t, typeLabels, statusLabels }) {
  const [open, setOpen] = useState(false)
  const key = resultKey(item)
  const actions = <div className="discover-result-actions">
    <button className="button primary" disabled={!!adding} onClick={() => add(item, 'watchlist')}>{adding === `${key}-watchlist` ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} {t('discover.addWatchlist')}</button>
    <select disabled={!!adding} value="" onChange={(event) => event.target.value && add(item, event.target.value)} aria-label={t('discover.chooseStatus', { title: item.title })}><option value="" disabled>{t('discover.addWithStatus')}</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
  </div>
  return <article className="discover-result-card">
    <div className="discover-result-media">
      <Poster src={item.poster_url} alt={item.title} className="discover-result-poster" />
      <span className={`type-pill ${item.media_type}`}>{typeLabels[item.media_type]}</span>
      {item.vote_average > 0 && <span className="discover-result-score"><Star size={12} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}
    </div>
    <div className="discover-result-copy">
      <span className="discover-result-year">{item.release_date?.slice(0, 4) || t('common.noDate')}</span>
      <h2 title={item.title}>{item.title}</h2>
      {item.overview && <p>{item.overview}</p>}
    </div>
    <button className="preview-trigger" aria-haspopup="dialog" aria-label={t('card.details', { title: item.title })} onClick={() => setOpen(true)} />
    {actions}
    {open && <DiscoverPreview item={item} close={() => setOpen(false)}>{actions}</DiscoverPreview>}
  </article>
}
