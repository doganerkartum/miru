import { useEffect, useRef, useState } from 'react'
import { Star, UserRound, X } from 'lucide-react'
import { api } from '../api'
import { useI18n } from '../i18n'
import './DiscoverPreview.css'

function PreviewData({ path, children }) {
  const { t } = useI18n()
  const [attempt, retry] = useState(0)
  const [data, setData] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(() => {
      if (!controller.signal.aborted) setData(false)
    })
    return () => controller.abort()
  }, [path, attempt])
  if (data === false) return <p role="alert">{t('preview.error')} <button className="button secondary" onClick={() => { setData(null); retry(n => n + 1) }}>{t('error.retry')}</button></p>
  if (!data) return <p role="status">{t('loading')}</p>
  return children(data)
}

function Episodes({ seasons, path }) {
  const { t, locale } = useI18n()
  const [season, select] = useState(seasons[0])
  return <section>
    <div className="preview-season">
      <h3>{t('detail.seasonsTitle')}</h3>
      {!!seasons.length && <select aria-label={t('detail.seasonsTitle')} value={season} onChange={e => select(Number(e.target.value))}>
        {seasons.map(number => <option key={number} value={number}>{t('preview.season', { number })}</option>)}
      </select>}
    </div>
    {!season ? <p>{t('preview.empty')}</p> : <PreviewData key={season} path={path + '/seasons/' + season}>
      {({ episodes }) => episodes.length ? episodes.map(ep => <details className="preview-episode" key={ep.number}>
        <summary>
          {ep.image && <img loading="lazy" src={ep.image} alt="" />}
          <span><strong>{ep.number}. {ep.name || t('preview.episode', { number: ep.number })}</strong>
            <small>{[ep.date && new Date(ep.date + 'T12:00:00').toLocaleDateString(locale, { dateStyle: 'medium' }), ep.runtime && ep.runtime + ' ' + t('common.minuteShort')].filter(Boolean).join(' · ')}</small>
          </span>
        </summary>
        <p>{ep.overview || t('detail.noDescription')}</p>
      </details>) : <p>{t('preview.empty')}</p>}
    </PreviewData>}
  </section>
}

export default function DiscoverPreview({ item, close, children }) {
  const { t, typeLabels } = useI18n()
  const dialog = useRef(null)
  const path = '/preview/' + item.media_type + '/' + item.external_id
  const movie = item.media_type === 'movie'
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog className="discover-preview" ref={dialog} aria-label={item.title} onCancel={close}
    onClick={event => { if (event.target === dialog.current) close() }}>
    <div className="preview-body">
      <button className="preview-close" aria-label={t('preview.close')} onClick={close}><X size={20} /></button>
      <PreviewData path={path}>{data => <>
        <header style={{ backgroundImage: 'linear-gradient(transparent, rgba(0,0,0,.92)), url("' + (data.backdrop_url || item.backdrop_url || item.poster_url || '') + '")' }}>
          <div>{[typeLabels[item.media_type], item.release_date?.slice(0, 4), movie && data.runtime && data.runtime + ' ' + t('common.minuteShort'),
            !movie && data.episode_count && t('detail.seasonsEpisodes', { seasons: data.seasons.length, episodes: data.episode_count })].filter(Boolean).join(' · ')}
            {item.vote_average > 0 && <span><Star size={15} fill="currentColor" /> {Number(item.vote_average).toFixed(1)}</span>}
          </div>
          <h2>{item.title}</h2>
        </header>
        <div className="preview-content">
          <strong>{data.genres.join(' · ')}</strong>
          <p>{data.overview || item.overview || t('detail.noDescription')}</p>
          {!!data.creators.length && <p><b>{t(movie ? 'preview.director' : 'preview.creator')}:</b> {data.creators.join(', ')}</p>}
          {children}
          <h3>{t('preview.cast')}</h3>
          <div className="preview-cast">{data.cast.length ? data.cast.map((actor, index) => <div key={index}>
            {actor.image ? <img loading="lazy" src={actor.image} alt="" /> : <UserRound />}
            <b>{actor.name}</b><small>{actor.role}</small>
          </div>) : t('preview.noCast')}</div>
          {!movie && <Episodes seasons={data.seasons} path={path} />}
        </div>
      </>}</PreviewData>
    </div>
  </dialog>
}
