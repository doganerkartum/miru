import { ArrowRight, Film, Grid3X3, LoaderCircle, RefreshCw, Search, Shuffle, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from '../router'
import { getLibrary, getRandomLibrary, removeMedia, updateMedia, syncEpisodes } from '../api'
import MediaCard from '../components/MediaCard'
import Poster from '../components/Poster'
import { ErrorState, Loading } from '../components/Loading'
import { useToast } from '../components/Toast'
import { useI18n } from '../i18n'
import './DiscoverFilters.css'

const currentYear = new Date().getFullYear()
const years = Array.from({ length: currentYear + 5 - 1887 }, (_, index) => currentYear + 5 - index)
const genres = ['action', 'adventure', 'animation', 'comedy', 'crime', 'documentary', 'drama', 'family', 'fantasy', 'horror', 'mystery', 'romance', 'scifi', 'thriller']
const filterKeys = ['genre', 'year', 'since', 'rating', 'sort']

const PAGE_STATUSES = new Set(['favorites', 'current', 'watchlist', 'completed', 'dropped'])

export default function Library() {
  const { t, typeLabels } = useI18n()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [randomPick, setRandomPick] = useState(null)
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState(searchParams.get('q') || '')
  const requestId = useRef(0)
  const routeStatus = pathname.split('/')[2]
  const legacyStatus = searchParams.get('status')
  const status = PAGE_STATUSES.has(routeStatus)
    ? routeStatus
    : PAGE_STATUSES.has(legacyStatus)
      ? legacyStatus
      : 'current'
  const config = {
    title: t(`library.${status}.title`),
    description: t(`library.${status}.description`),
    empty: t(`library.${status}.empty`),
  }
  const type = searchParams.get('type') || 'all'
  const [expanded, setExpanded] = useState(false)
  const active = filterKeys.filter(key => searchParams.get(key))
  const filters = new URLSearchParams(active.map(key => [key, searchParams.get(key)])).toString()
  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (!key) filterKeys.forEach(k => next.delete(k))
    else {
      if (value && key === 'since') next.delete('year')
      if (value && key === 'year') next.delete('since')
      value ? next.set(key, value) : next.delete(key)
    }
    setSearchParams(next)
  }
  const toast = useToast()

  const load = useCallback(async (page = 1, append = false) => {
    const activeRequest = ++requestId.current
    try {
      setError('')
      append ? setLoadingMore(true) : setLoading(true)
      const params = new URLSearchParams({ page: String(page), per_page: '48' })
      status === 'favorites' ? params.set('favorite', 'true') : params.set('status', status)
      if (type !== 'all') params.set('type', type)
      if (query.trim()) params.set('q', query.trim())
      const result = await getLibrary(`?${params}${filters ? '&' + filters : ''}`)
      if (activeRequest !== requestId.current) return
      setData((previous) => append && previous
        ? { ...result, items: [...previous.items, ...result.items] }
        : result)
      for (const item of result.items) {
        if (item.media_type === 'movie' || item.total_episodes !== 0) continue
        syncEpisodes(item.id).then(sync => {
          if (!sync?.added) return
          setData(previous => previous && ({ ...previous, items: previous.items.map(row =>
            row.id === item.id && !row.total_episodes
              ? { ...row, total_episodes: sync.total_episodes, total_seasons: sync.total_seasons, progress_percent: 0 }
              : row) }))
        })
      }
    } catch (err) {
      if (activeRequest === requestId.current) setError(err.message)
    } finally {
      if (activeRequest === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [status, type, query, filters])
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const id = setTimeout(() => load(1), 180)
    return () => { clearTimeout(id); requestId.current++ }
  }, [load])
  useEffect(() => setData(null), [status, type])
  useEffect(() => setRandomPick(null), [status, type, query, filters])
  useEffect(() => {
    if (!randomPick) return undefined
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event) => event.key === 'Escape' && setRandomPick(null)
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [randomPick])

  const setType = (value) => {
    const next = new URLSearchParams(searchParams)
    value === 'all' ? next.delete('type') : next.set('type', value)
    setSearchParams(next)
  }

  const changeStatus = async (id, value) => {
    try {
      await updateMedia(id, { status: value })
      toast(value === 'completed' ? t('library.completedToast') : t('library.statusUpdated'))
      await load(1)
    } catch (err) { toast(err.message, 'error') }
  }

  const toggleFavorite = async (item, isFavorite) => {
    try {
      await updateMedia(item.id, { is_favorite: isFavorite })
      toast(t(isFavorite ? 'library.favoriteAdded' : 'library.favoriteRemoved', { title: item.title }))
      await load(1)
    } catch (err) { toast(err.message, 'error') }
  }

  const removeFromList = async (item) => {
    if (!await toast.defer(item.title)) return
    try {
      await removeMedia(item.id)
      setData((previous) => previous ? {
        ...previous,
        items: previous.items.filter((entry) => entry.id !== item.id),
        total: Math.max(0, previous.total - (previous.items.some((entry) => entry.id === item.id) ? 1 : 0)),
      } : previous)
      toast(t('library.removed', { title: item.title }))
      await latestLoad.current(1)
    } catch (err) { toast(err.message, 'error') }
  }

  const pickRandom = async () => {
    setPicking(true)
    try {
      const params = new URLSearchParams({ status: 'watchlist' })
      if (type !== 'all') params.set('type', type)
      if (query.trim()) params.set('q', query.trim())
      if (randomPick?.id) params.set('exclude_id', String(randomPick.id))
      setRandomPick(await getRandomLibrary(`?${params}${filters ? '&' + filters : ''}`))
    } catch (err) { toast(err.message, 'error') }
    finally { setPicking(false) }
  }

  return (
    <div className="page library-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow"><Film size={15} /> {t('library.eyebrow')}</span>
          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>
        <div className="library-heading-actions">
          {status === 'watchlist' && <button className="button primary random-pick-trigger" disabled={!data?.total || loading || picking} onClick={pickRandom}>{picking ? <LoaderCircle className="spin" size={17} /> : <Shuffle size={17} />} {t(picking ? 'library.randomPicking' : 'library.randomPick')}</button>}
          <div className="library-count"><Grid3X3 size={18} /><strong>{data?.total ?? '—'}</strong><span>{t('library.count')}</span></div>
        </div>
      </div>

      <div className="filter-panel library-filters">
        <div className="library-filter-head">
          <div className="search-field"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('library.search', { title: config.title })} aria-label={t('library.search', { title: config.title })} /></div>
          <button className={`button ${active.length ? 'primary' : 'secondary'}`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={17} />{t('filter.open')}{active.length ? ' · ' + active.length : ''}
          </button>
        </div>
        <div className="filter-row"><span><SlidersHorizontal size={16} /> {t('library.type')}</span><div className="filter-chips"><button className={type === 'all' ? 'active' : ''} onClick={() => setType('all')}>{t('common.all')}</button>{Object.entries(typeLabels).map(([key, label]) => <button className={type === key ? 'active' : ''} onClick={() => setType(key)} key={key}>{label}</button>)}</div></div>
        {expanded && <div className="discover-filters">
          {Object.entries({
            since: years.filter(y => y <= currentYear).map(y => [y, y]),
            genre: genres.map(g => [g, t('filter.' + g)]),
            year: years.map(y => [y, y]),
            rating: [5, 6, 7, 8, 9].map(n => [n, n + '+']),
            sort: [['newest', t('filter.newest')], ['oldest', t('filter.oldest')], ['rating', t('filter.highest')],
              ['personal', t('filter.personal')], ['title', 'A–Z'], ['reverse', 'Z–A']],
          }).map(([key, options]) => <label key={key}>{t('filter.' + (key === 'since' ? 'after' : key === 'rating' ? 'catalogRating' : key))}
            <select value={searchParams.get(key) || ''} onChange={event => updateFilter(key, event.target.value)}>
              <option value="">{t(key === 'sort' ? 'filter.default' : 'common.all')}</option>
              {options.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
            </select>
          </label>)}
          <button type="button" disabled={!active.length} onClick={() => updateFilter()}><X size={15} />{t('filter.reset')}</button>
        </div>}
      </div>

      {error ? <ErrorState message={error} retry={() => load(1)} /> : loading && !data ? <Loading /> : data?.items.length ? (
        <>
          <div className="library-results-heading"><span>{config.title}</span><strong>{t('library.items', { count: data.total })}</strong></div>
          <div className="media-grid">{data.items.map((item) => <MediaCard item={item} onStatus={changeStatus} onFavorite={toggleFavorite} onRemove={removeFromList} key={item.id} />)}</div>
          {data.has_more && <div className="load-more-wrap"><button className="button secondary load-more-button" disabled={loadingMore} onClick={() => load(data.page + 1, true)}>{loadingMore ? t('library.loadingMore') : t('library.loadMore', { shown: data.items.length, total: data.total })}</button></div>}
        </>
      ) : (
        <div className="empty-state"><div className="empty-icon"><Film /></div><h3>{active.length ? t('discover.notFound') : config.empty}</h3>
          {active.length ? <button className="button secondary" onClick={() => updateFilter()}>{t('filter.reset')}</button> : <p>{t('library.emptyHint')}</p>}
        </div>
      )}
      {randomPick && <WatchlistPicker item={randomPick} typeLabel={typeLabels[randomPick.media_type]} picking={picking} onAgain={pickRandom} onClose={() => setRandomPick(null)} t={t} />}
    </div>
  )
}

function WatchlistPicker({ item, typeLabel, picking, onAgain, onClose, t }) {
  const backdrop = item.backdrop_url || item.poster_url
  return <div className="watchlist-picker-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="watchlist-picker" role="dialog" aria-modal="true" aria-labelledby="watchlist-picker-title" style={{ '--picker-backdrop': backdrop ? `url(${backdrop})` : 'none' }}>
      <button className="watchlist-picker-close" type="button" onClick={onClose} aria-label={t('library.randomClose')}><X size={20} /></button>
      <div className="watchlist-picker-poster"><Poster src={item.poster_url} alt={item.title} /></div>
      <div className="watchlist-picker-copy">
        <span className="eyebrow"><Sparkles size={14} /> {t('library.randomEyebrow')}</span>
        <h2 id="watchlist-picker-title">{item.title}</h2>
        <div className="watchlist-picker-meta"><span className={`type-pill ${item.media_type}`}>{typeLabel}</span><span>{item.release_date?.slice(0, 4) || t('common.noDate')}</span>{item.vote_average > 0 && <span><Star size={13} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}</div>
        <p>{item.overview || t('library.randomNoDescription')}</p>
        <div className="watchlist-picker-actions">
          <Link className="button primary" to={`/library/${item.id}`}>{t('library.randomDetails')} <ArrowRight size={17} /></Link>
          <button className="button secondary" type="button" disabled={picking} onClick={onAgain}>{picking ? <LoaderCircle className="spin" size={17} /> : <RefreshCw size={17} />} {t('library.randomAgain')}</button>
        </div>
      </div>
    </section>
  </div>
}
