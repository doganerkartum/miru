import { ArrowRight, Check, Clapperboard, Compass, Film, LoaderCircle, Plus, Search, Sparkles, Star, Tv2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from '../router'
import { addMedia, api, searchMedia } from '../api'
import Poster from '../components/Poster'
import { useToast } from '../components/Toast'
import { useI18n } from '../i18n'

const HERO_IMAGE = 'https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg'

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

export default function Discover() {
  const { statusLabels, t, typeLabels } = useI18n()
  const location = useLocation()
  const urlQuery = new URLSearchParams(location.search).get('q') || ''
  const [query, setQuery] = useState(urlQuery)
  const [type, setType] = useState('all')
  const [results, setResults] = useState([])
  const [warnings, setWarnings] = useState([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(null)
  const [meta, setMeta] = useState(null)
  const toast = useToast()
  const input = useRef(null)

  useEffect(() => { api('/meta').then(setMeta).catch(() => {}) }, [])
  useEffect(() => { setQuery(new URLSearchParams(location.search).get('q') || ''); setType('all') }, [location])
  useEffect(() => {
    let live = true
    setResults([]); setWarnings([]); setLoading(query.trim().length >= 2)
    if (query.trim().length < 2) return undefined
    const timer = setTimeout(async () => {
      try {
        const data = await searchMedia(query, type)
        if (!live) return
        setResults(data.results)
        setWarnings(data.warnings || [])
      } catch (err) {
        if (live) toast(err.message, 'error')
      } finally {
        if (live) setLoading(false)
      }
    }, 450)
    return () => { live = false; clearTimeout(timer) }
  }, [query, type, toast])

  const chooseCollection = ({ query: nextQuery, type: nextType }) => {
    setType(nextType)
    setQuery(nextQuery)
    input.current?.focus()
  }

  const clearSearch = () => {
    setQuery('')
    setType('all')
    input.current?.focus()
  }

  const add = async (item, status) => {
    const key = `${item.source}-${item.external_id}-${status}`
    setAdding(key)
    try {
      const added = await addMedia({ source: item.source, external_id: item.external_id, media_type: item.media_type, status })
      setResults((all) => all.map((result) => result.source === item.source && result.external_id === item.external_id ? { ...result, in_library: true, library_id: added.id } : result))
      toast(t('discover.added', { title: item.title }))
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setAdding(null)
    }
  }

  const hasQuery = query.trim().length >= 2

  return (
    <div className="page discover-page">
      <section className="discover-hero" style={{ '--discover-image': `url(${HERO_IMAGE})` }}>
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
          <div className="discover-tabs">{[['all', t('discover.all')], ['movie', t('discover.movies')], ['tv', t('discover.shows')], ['anime', t('discover.anime')]].map(([key, label]) => <button className={type === key ? 'active' : ''} key={key} onClick={() => setType(key)}>{key === 'movie' ? <Film size={17} /> : key === 'all' ? <Compass size={17} /> : key === 'anime' ? <Sparkles size={17} /> : <Tv2 size={17} />}{label}</button>)}</div>
        </div>
      </section>

      {!meta?.tmdb_configured && <div className="api-note"><span>{t('discover.apiNote')}</span><code>backend/.env → TMDB_API_KEY</code></div>}
      {warnings.length > 0 && hasQuery && <div className="warning-list">{[...new Set(warnings)].map((warning) => <p key={warning}>{warning}</p>)}</div>}

      {!hasQuery ? <DiscoveryHub onSelect={chooseCollection} t={t} /> : <SearchContent results={results} loading={loading} query={query} adding={adding} add={add} t={t} typeLabels={typeLabels} statusLabels={statusLabels} />}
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

function SearchContent({ results, loading, query, adding, add, t, typeLabels, statusLabels }) {
  if (loading && !results.length) return <div className="discover-loading-grid" aria-label={t('loading')}>{Array.from({ length: 8 }, (_, index) => <span key={index} />)}</div>
  if (!loading && !results.length) return <div className="empty-state"><div className="empty-icon"><Search /></div><h3>{t('discover.notFound')}</h3><p>{t('discover.notFoundText')}</p></div>

  return <section className="discover-results-section">
    <div className="discover-results-heading"><div><span>{t('discover.resultsEyebrow')}</span><h2>{t('discover.resultsTitle', { query })}</h2></div><strong>{t('discover.resultCount', { count: results.length })}</strong></div>
    <div className="discover-results-grid">{results.map((item) => <SearchResultCard item={item} adding={adding} add={add} t={t} typeLabels={typeLabels} statusLabels={statusLabels} key={`${item.source}-${item.external_id}`} />)}</div>
  </section>
}

function SearchResultCard({ item, adding, add, t, typeLabels, statusLabels }) {
  const key = `${item.source}-${item.external_id}`
  return <article className="discover-result-card">
    <div className="discover-result-media">
      <Poster src={item.poster_url} alt={item.title} className="discover-result-poster" />
      <span className={`type-pill ${item.media_type}`}>{typeLabels[item.media_type]}</span>
      {item.vote_average > 0 && <span className="discover-result-score"><Star size={12} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}
    </div>
    <div className="discover-result-copy">
      <span className="discover-result-year">{item.release_date?.slice(0, 4) || t('common.noDate')}</span>
      <h2>{item.title}</h2>
      {item.original_title && item.original_title !== item.title && <h3>{item.original_title}</h3>}
      <p>{item.overview || t('discover.noDescription')}</p>
    </div>
    <div className="discover-result-actions">
      {item.in_library ? <Link className="button success" to={`/library/${item.library_id}`}><Check size={16} /> {t('discover.inLibrary')}</Link> : <>
        <button className="button primary" disabled={!!adding} onClick={() => add(item, 'watchlist')}>{adding === `${key}-watchlist` ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} {t('discover.addWatchlist')}</button>
        <select defaultValue="" onChange={(event) => event.target.value && add(item, event.target.value)} aria-label={t('discover.chooseStatus', { title: item.title })}><option value="" disabled>{t('discover.addWithStatus')}</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
      </>}
    </div>
  </article>
}
