import { Check, CheckCircle2, Clock3, LoaderCircle, Play, Star } from 'lucide-react'
import { useState } from 'react'
import { Link } from '../router'
import { useI18n } from '../i18n'
import Poster from './Poster'

export default function MediaCard({ item, onStatus, onWatchNext, onFavorite, onRemove, disabled = false }) {
  const { statusLabels, typeLabels, t } = useI18n()
  const [markingNext, setMarkingNext] = useState(false)
  const [savingFavorite, setSavingFavorite] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const nextEpisode = item.next_episode

  const changeSelection = async (event) => {
    const value = event.target.value
    event.target.value = item.watch.status
    setSavingStatus(true)
    try {
      if (value === '__remove__') await onRemove?.(item)
      else await onStatus(item.id, value)
    } finally { setSavingStatus(false) }
  }

  const markNextWatched = async () => {
    setMarkingNext(true)
    try { await onWatchNext(item) }
    finally { setMarkingNext(false) }
  }

  const toggleFavorite = async () => {
    setSavingFavorite(true)
    try { await onFavorite(item, !item.watch.is_favorite) }
    finally { setSavingFavorite(false) }
  }

  return (
    <article className="media-card">
      <Link to={`/library/${item.id}`} className="poster-link" aria-label={t('card.details', { title: item.title })}>
        <Poster src={item.poster_url} alt={item.title} className="media-poster" />
        <span className={`type-pill ${item.media_type}`}>{typeLabels[item.media_type]}</span>
        {item.watch.rating && <span className="rating-pill"><Star size={13} fill="currentColor" /> {item.watch.rating}</span>}
        <div className="poster-overlay"><Play size={22} fill="currentColor" /></div>
      </Link>
      <div className="media-card-body">
        <div className="media-card-title-row">
          <Link to={`/library/${item.id}`} title={item.title}><h3>{item.title}</h3></Link>
          {onFavorite && <button
            className={`favorite-button ${item.watch.is_favorite ? 'active' : ''}`}
            disabled={disabled || savingFavorite || savingStatus}
            onClick={toggleFavorite}
            aria-pressed={Boolean(item.watch.is_favorite)}
            aria-label={t(item.watch.is_favorite ? 'card.removeFavorite' : 'card.addFavorite', { title: item.title })}
            title={t(item.watch.is_favorite ? 'card.removeFavorite' : 'card.addFavorite', { title: item.title })}
          ><Star size={18} fill={item.watch.is_favorite ? 'currentColor' : 'none'} /></button>}
        </div>
        <div className="media-meta">
          <span>{item.release_date?.slice(0, 4) || '—'}</span>
          <span>•</span>
          <span className={`status-text ${item.watch.status}`}>
            {item.watch.status === 'completed' ? <Check size={13} /> : <Clock3 size={13} />}
            {statusLabels[item.watch.status]}
          </span>
        </div>
        {item.media_type !== 'movie' && (
          <div className="progress-wrap" title={t('card.episodes', { watched: item.watched_episodes, total: item.total_episodes })}>
            <div className="progress-label"><span>{t('card.episodes', { watched: item.watched_episodes, total: item.total_episodes })}</span><strong>%{item.progress_percent}</strong></div>
            <div className="progress-track"><span style={{ width: `${item.progress_percent}%` }} /></div>
          </div>
        )}
        {onWatchNext && nextEpisode && (
          <button
            className="next-episode-button"
            disabled={disabled || markingNext}
            onClick={markNextWatched}
            title={nextEpisode.name}
            aria-label={t('card.nextEpisodeAria', { title: item.title, season: nextEpisode.season_number, episode: nextEpisode.episode_number })}
          >
            {markingNext ? <LoaderCircle className="spin" size={17} /> : <CheckCircle2 size={17} />}
            <span><strong>S{String(nextEpisode.season_number).padStart(2, '0')} · {t('common.episodeShort')}{String(nextEpisode.episode_number).padStart(2, '0')}</strong><small>{t('card.markNextWatched')}</small></span>
          </button>
        )}
        {onStatus && (
          <select className="card-status" disabled={disabled || savingStatus} value={item.watch.status} onChange={changeSelection} aria-label={t('card.changeStatus', { title: item.title })}>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            {onRemove && <option value="__remove__">{t('library.remove')}</option>}
          </select>
        )}
      </div>
    </article>
  )
}
