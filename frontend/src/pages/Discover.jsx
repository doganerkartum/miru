import { Check, Compass, Film, LoaderCircle, Plus, Search, Star, Tv2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from '../router'
import { addMedia, api, searchMedia } from '../api'
import Poster from '../components/Poster'
import { useToast } from '../components/Toast'
import { useI18n } from '../i18n'

export default function Discover() {
  const { statusLabels, t, typeLabels } = useI18n()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [results, setResults] = useState([])
  const [warnings, setWarnings] = useState([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(null)
  const [meta, setMeta] = useState(null)
  const toast = useToast()
  const input = useRef(null)
  useEffect(() => { api('/meta').then(setMeta).catch(() => {}) }, [])
  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); setWarnings([]); return }
    const timer = setTimeout(async () => {
      setLoading(true)
      try { const data = await searchMedia(query, type); setResults(data.results); setWarnings(data.warnings || []) }
      catch (err) { toast(err.message, 'error') }
      finally { setLoading(false) }
    }, 450)
    return () => clearTimeout(timer)
  }, [query, type, toast])

  const add = async (item, status) => {
    const key = `${item.source}-${item.external_id}-${status}`
    setAdding(key)
    try {
      const added = await addMedia({ source: item.source, external_id: item.external_id, media_type: item.media_type, status })
      setResults((all) => all.map((result) => result.source === item.source && result.external_id === item.external_id ? { ...result, in_library: true, library_id: added.id } : result))
      toast(t('discover.added', { title: item.title }))
    } catch (err) { toast(err.message, 'error') }
    finally { setAdding(null) }
  }

  return (
    <div className="page discover-page">
      <div className="discover-heading"><span className="eyebrow"><Compass size={15} /> {t('discover.eyebrow')}</span><h1>{t('discover.title')}</h1><p>{t('discover.description')}</p></div>
      <div className="discover-search"><Search size={23} /><input ref={input} autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('discover.placeholder')} aria-label={t('discover.searchAria')} />{loading && <LoaderCircle className="spin" size={21} />}</div>
      <div className="discover-tabs">{[['all', t('discover.all')], ['movie', t('discover.movies')], ['tv', t('discover.shows')], ['anime', t('discover.anime')]].map(([key, label]) => <button className={type === key ? 'active' : ''} key={key} onClick={() => setType(key)}>{key === 'movie' ? <Film size={17} /> : key === 'all' ? <Compass size={17} /> : <Tv2 size={17} />}{label}</button>)}</div>
      {!meta?.tmdb_configured && <div className="api-note"><span>{t('discover.apiNote')}</span><code>backend/.env → TMDB_API_KEY</code></div>}
      {warnings.length > 0 && query.length >= 2 && <div className="warning-list">{[...new Set(warnings)].map((warning) => <p key={warning}>{warning}</p>)}</div>}

      {query.trim().length < 2 ? <DiscoverEmpty onSearch={setQuery} /> : !loading && !results.length ? <div className="empty-state"><div className="empty-icon"><Search /></div><h3>{t('discover.notFound')}</h3><p>{t('discover.notFoundText')}</p></div> : (
        <div className="search-results">
          {results.map((item) => {
            const key = `${item.source}-${item.external_id}`
            return <article className="search-result" key={key}>
              <Poster src={item.poster_url} alt={item.title} className="search-poster" />
              <div className="search-result-copy">
                <div className="result-meta"><span className={`type-pill ${item.media_type}`}>{typeLabels[item.media_type]}</span><span>{item.release_date?.slice(0, 4) || t('common.noDate')}</span>{item.vote_average > 0 && <span><Star size={14} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}</div>
                <h2>{item.title}</h2>{item.original_title && item.original_title !== item.title && <h3>{item.original_title}</h3>}
                <p>{item.overview || t('discover.noDescription')}</p>
              </div>
              <div className="result-actions">
                {item.in_library ? <Link className="button success" to={`/library/${item.library_id}`}><Check size={17} /> {t('discover.inLibrary')}</Link> : <>
                  <button className="button primary" disabled={!!adding} onClick={() => add(item, 'watchlist')}>{adding === `${key}-watchlist` ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />} {t('discover.addWatchlist')}</button>
                  <select defaultValue="" onChange={(event) => event.target.value && add(item, event.target.value)} aria-label={t('discover.chooseStatus', { title: item.title })}><option value="" disabled>{t('discover.addWithStatus')}</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
                </>}
              </div>
            </article>
          })}
        </div>
      )}
    </div>
  )
}

function DiscoverEmpty({ onSearch }) { const { t } = useI18n(); return <div className="discover-empty"><div className="discovery-orbs"><span /><span /><span /></div><h2>{t('discover.start')}</h2><p>{t('discover.startText')}</p><div className="suggestions"><span>{t('discover.popular')}</span>{['Dark', 'Dune', 'Frieren'].map((term) => <button onClick={() => onSearch(term)} key={term}>{term}</button>)}</div></div> }
