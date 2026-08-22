import { Film, Grid3X3, Search, SlidersHorizontal } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from '../router'
import { getLibrary, updateMedia } from '../api'
import MediaCard from '../components/MediaCard'
import { ErrorState, Loading } from '../components/Loading'
import { useToast } from '../components/Toast'
import { useI18n } from '../i18n'

const PAGE_STATUSES = new Set(['favorites', 'current', 'watchlist', 'completed', 'dropped'])

export default function Library() {
  const { t, typeLabels } = useI18n()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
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
      const result = await getLibrary(`?${params}`)
      if (activeRequest !== requestId.current) return
      setData((previous) => append && previous
        ? { ...result, items: [...previous.items, ...result.items] }
        : result)
    } catch (err) {
      if (activeRequest === requestId.current) setError(err.message)
    } finally {
      if (activeRequest === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [status, type, query])

  useEffect(() => {
    const id = setTimeout(() => load(1), 180)
    return () => clearTimeout(id)
  }, [load])
  useEffect(() => setData(null), [status, type])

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

  return (
    <div className="page library-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow"><Film size={15} /> {t('library.eyebrow')}</span>
          <h1>{config.title}</h1>
          <p>{config.description}</p>
        </div>
        <div className="library-count"><Grid3X3 size={18} /><strong>{data?.total ?? '—'}</strong><span>{t('library.count')}</span></div>
      </div>

      <div className="filter-panel library-filters">
        <div className="search-field"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('library.search', { title: config.title })} aria-label={t('library.search', { title: config.title })} /></div>
        <div className="filter-row"><span><SlidersHorizontal size={16} /> {t('library.type')}</span><div className="filter-chips"><button className={type === 'all' ? 'active' : ''} onClick={() => setType('all')}>{t('common.all')}</button>{Object.entries(typeLabels).map(([key, label]) => <button className={type === key ? 'active' : ''} onClick={() => setType(key)} key={key}>{label}</button>)}</div></div>
      </div>

      {error ? <ErrorState message={error} retry={() => load(1)} /> : loading && !data ? <Loading /> : data?.items.length ? (
        <>
          <div className="library-results-heading"><span>{config.title}</span><strong>{t('library.items', { count: data.total })}</strong></div>
          <div className="media-grid">{data.items.map((item) => <MediaCard item={item} onStatus={changeStatus} onFavorite={toggleFavorite} key={item.id} />)}</div>
          {data.has_more && <div className="load-more-wrap"><button className="button secondary load-more-button" disabled={loadingMore} onClick={() => load(data.page + 1, true)}>{loadingMore ? t('library.loadingMore') : t('library.loadMore', { shown: data.items.length, total: data.total })}</button></div>}
        </>
      ) : (
        <div className="empty-state"><div className="empty-icon"><Film /></div><h3>{config.empty}</h3><p>{t('library.emptyHint')}</p></div>
      )}
    </div>
  )
}
