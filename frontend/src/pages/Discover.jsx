import { Check, Compass, Film, LoaderCircle, Plus, Search, Star, Tv2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from '../router'
import { addMedia, api, searchMedia } from '../api'
import Poster from '../components/Poster'
import { useToast } from '../components/Toast'
import { STATUS_LABELS, TYPE_LABELS } from '../constants'

const TABS = [['all', 'Tümü'], ['movie', 'Filmler'], ['tv', 'Diziler'], ['anime', 'Animeler']]

export default function Discover() {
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
      toast(`${item.title} arşivine eklendi.`)
    } catch (err) { toast(err.message, 'error') }
    finally { setAdding(null) }
  }

  return (
    <div className="page discover-page">
      <div className="discover-heading"><span className="eyebrow"><Compass size={15} /> Yeni bir hikâye bul</span><h1>Ne izlemek istiyorsun?</h1><p>Film, dizi ve anime dünyasında ara; arşivine tek dokunuşla ekle.</p></div>
      <div className="discover-search"><Search size={23} /><input ref={input} autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Örn. Dark, Dune, Frieren..." aria-label="Film, dizi veya anime ara" />{loading && <LoaderCircle className="spin" size={21} />}</div>
      <div className="discover-tabs">{TABS.map(([key, label]) => <button className={type === key ? 'active' : ''} key={key} onClick={() => setType(key)}>{key === 'movie' ? <Film size={17} /> : key === 'all' ? <Compass size={17} /> : <Tv2 size={17} />}{label}</button>)}</div>
      {!meta?.tmdb_configured && <div className="api-note"><span>TMDB anahtarı olmadan film/dizi araması demo katalogla sınırlı. Anime araması Jikan üzerinden canlı çalışır.</span><code>backend/.env → TMDB_API_KEY</code></div>}
      {warnings.length > 0 && query.length >= 2 && <div className="warning-list">{[...new Set(warnings)].map((warning) => <p key={warning}>{warning}</p>)}</div>}

      {query.trim().length < 2 ? <DiscoverEmpty onSearch={setQuery} /> : !loading && !results.length ? <div className="empty-state"><div className="empty-icon"><Search /></div><h3>Sonuç bulunamadı</h3><p>Farklı bir başlık veya orijinal yapım adı deneyebilirsin.</p></div> : (
        <div className="search-results">
          {results.map((item) => {
            const key = `${item.source}-${item.external_id}`
            return <article className="search-result" key={key}>
              <Poster src={item.poster_url} alt={item.title} className="search-poster" />
              <div className="search-result-copy">
                <div className="result-meta"><span className={`type-pill ${item.media_type}`}>{TYPE_LABELS[item.media_type]}</span><span>{item.release_date?.slice(0, 4) || 'Tarih yok'}</span>{item.vote_average > 0 && <span><Star size={14} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}</div>
                <h2>{item.title}</h2>{item.original_title && item.original_title !== item.title && <h3>{item.original_title}</h3>}
                <p>{item.overview || 'Bu yapım için henüz bir açıklama bulunmuyor.'}</p>
              </div>
              <div className="result-actions">
                {item.in_library ? <Link className="button success" to={`/library/${item.library_id}`}><Check size={17} /> Arşivde</Link> : <>
                  <button className="button primary" disabled={!!adding} onClick={() => add(item, 'watchlist')}>{adding === `${key}-watchlist` ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />} İzleme listeme ekle</button>
                  <select defaultValue="" onChange={(event) => event.target.value && add(item, event.target.value)} aria-label={`${item.title} için durum seç`}><option value="" disabled>Başka durumla ekle</option>{Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
                </>}
              </div>
            </article>
          })}
        </div>
      )}
    </div>
  )
}

function DiscoverEmpty({ onSearch }) { return <div className="discover-empty"><div className="discovery-orbs"><span /><span /><span /></div><h2>Aramaya başla</h2><p>TMDB'den film ve diziler, Jikan'dan binlerce anime seni bekliyor.</p><div className="suggestions"><span>Popüler aramalar</span>{['Dark', 'Dune', 'Frieren'].map((term) => <button onClick={() => onSearch(term)} key={term}>{term}</button>)}</div></div> }
