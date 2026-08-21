import { ArrowLeft, Calendar, Check, CheckCheck, ChevronDown, Clock3, Film, LoaderCircle, MessageSquareText, RotateCcw, Save, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from '../router'
import { bulkEpisodes, getMedia, removeMedia, updateEpisode, updateMedia } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import Poster from '../components/Poster'
import StatusSelect from '../components/StatusSelect'
import { useToast } from '../components/Toast'
import { formatDate, formatDuration } from '../constants'
import { useI18n } from '../i18n'

export default function MediaDetail() {
  const { language, t, typeLabels } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [media, setMedia] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [openSeasons, setOpenSeasons] = useState(new Set([1]))
  const [review, setReview] = useState('')
  const load = useCallback(async () => {
    try { setError(''); const data = await getMedia(id); setMedia(data); setReview(data.watch.review || '') }
    catch (err) { setError(err.message) }
  }, [id])
  useEffect(() => { load() }, [load])

  const update = async (body, success) => {
    setSaving(true)
    try { const data = await updateMedia(id, body); setMedia(data); if (success) toast(success) }
    catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }
  const episodeUpdate = async (episodeId, body) => {
    try {
      const updated = await updateEpisode(episodeId, body)
      if (media.watch.status !== 'completed' && updated.watch.status === 'completed') toast(t('detail.allWatchedMoved'))
      setMedia(updated)
    }
    catch (err) { toast(err.message, 'error') }
  }
  const bulk = async (seasonNumber, watched) => {
    setSaving(true)
    try {
      const updated = await bulkEpisodes(id, { season_number: seasonNumber, watched })
      setMedia(updated)
      toast(media.watch.status !== 'completed' && updated.watch.status === 'completed' ? t('detail.allWatchedMoved') : watched ? t('detail.seasonWatched') : t('detail.seasonCleared'))
    }
    catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!window.confirm(t('detail.removeConfirm', { title: media.title }))) return
    try { await removeMedia(id); toast(t('detail.removed')); navigate('/library/current') } catch (err) { toast(err.message, 'error') }
  }

  if (error) return <div className="page"><ErrorState message={error} retry={load} /></div>
  if (!media) return <div className="page"><Loading /></div>

  const returnPath = media.watch.status === 'watchlist'
    ? '/library/watchlist'
    : media.watch.status === 'completed'
      ? '/library/completed'
      : media.watch.status === 'dropped'
        ? '/library/dropped'
        : '/library/current'

  return (
    <div className="detail-page">
      <section className="detail-hero" style={media.backdrop_url ? { '--backdrop': `url("${media.backdrop_url}")` } : {}}>
        <div className="backdrop-layer" />
        <div className="detail-hero-content">
          <Link className="back-link" to={returnPath}><ArrowLeft size={18} /> {media.watch.status === 'watchlist' ? t('detail.backWatchlist') : media.watch.status === 'completed' ? t('detail.backCompleted') : t('detail.backLibrary')}</Link>
          <div className="detail-main">
            <Poster src={media.poster_url} alt={media.title} className="detail-poster" />
            <div className="detail-copy">
              <div className="detail-tags"><span className={`type-pill ${media.media_type}`}>{typeLabels[media.media_type]}</span>{media.external_status && <span>{media.external_status}</span>}</div>
              <h1>{media.title}</h1>{media.original_title && media.original_title !== media.title && <h2>{media.original_title}</h2>}
              <div className="detail-meta"><span><Calendar size={16} /> {media.release_date?.slice(0, 4) || '—'}</span><span><Clock3 size={16} /> {media.media_type === 'movie' ? formatDuration(media.runtime_minutes, language) : t('detail.seasonsEpisodes', { seasons: media.total_seasons, episodes: media.total_episodes })}</span>{media.vote_average && <span><Star size={16} fill="currentColor" /> {Number(media.vote_average).toFixed(1)}</span>}</div>
              <p>{media.overview || t('detail.noDescription')}</p>
              <div className="genre-list">{media.genres.map((genre) => <span key={genre}>{genre}</span>)}</div>
              <div className="detail-controls"><StatusSelect value={media.watch.status} onChange={(status) => update({ status }, status === 'completed' && media.media_type !== 'movie' ? t('library.completedToast') : t('library.statusUpdated'))} /><label className="rating-field"><Star size={18} /><span>{t('detail.myRating')}</span><input type="number" min="1" max="10" step="0.1" value={media.watch.rating ?? ''} placeholder="—" onChange={(event) => event.target.value && update({ rating: event.target.value }, t('detail.ratingSaved'))} onBlur={(event) => !event.target.value && update({ rating: null }, t('detail.ratingRemoved'))} aria-label={t('detail.myRating')} /><b>/ 10</b></label></div>
            </div>
          </div>
        </div>
      </section>

      <div className="detail-content page">
        <section className="detail-summary-cards">
          <div><span className="summary-icon violet"><CheckCheck /></span><strong>{media.watched_episodes}</strong><small>{t('detail.watchedEpisodes')}</small></div>
          <div><span className="summary-icon cyan"><Film /></span><strong>{media.total_episodes || 1}</strong><small>{media.media_type === 'movie' ? t('detail.totalMovie') : t('detail.totalEpisode')}</small></div>
          <div><span className="summary-icon orange"><Star /></span><strong>{media.episode_average_rating || media.watch.rating || '—'}</strong><small>{t('detail.averageRating')}</small></div>
          <div><span className="summary-icon pink"><Clock3 /></span><strong>%{media.progress_percent}</strong><small>{t('detail.completion')}</small></div>
        </section>

        {media.media_type === 'movie' ? <MoviePanel media={media} review={review} setReview={setReview} update={update} saving={saving} /> : <EpisodePanel media={media} openSeasons={openSeasons} setOpenSeasons={setOpenSeasons} episodeUpdate={episodeUpdate} bulk={bulk} saving={saving} />}

        {media.media_type !== 'movie' && <ReviewPanel review={review} setReview={setReview} update={update} saving={saving} />}
        <div className="danger-zone"><button onClick={remove}><Trash2 size={17} /> {t('detail.remove')}</button></div>
      </div>
    </div>
  )
}

function MoviePanel({ media, review, setReview, update, saving }) {
  const { t } = useI18n()
  return <div className="detail-columns"><section className="panel movie-log"><div className="panel-heading"><div><span className="eyebrow"><Film size={14} /> {t('detail.movieLog')}</span><h2>{t('detail.watchRecord')}</h2></div></div><label>{t('detail.watchDate')}<input type="date" value={media.watch.watched_at || ''} onChange={(event) => update({ watched_at: event.target.value })} /></label><label>{t('detail.rewatchCount')}<div className="stepper"><button onClick={() => update({ rewatch_count: Math.max(0, media.watch.rewatch_count - 1) })}>−</button><strong>{media.watch.rewatch_count}</strong><button onClick={() => update({ rewatch_count: media.watch.rewatch_count + 1 })}>+</button></div></label></section><ReviewPanel review={review} setReview={setReview} update={update} saving={saving} /></div>
}

function ReviewPanel({ review, setReview, update, saving }) {
  const { t } = useI18n()
  return <section className="panel review-panel"><div className="panel-heading"><div><span className="eyebrow"><MessageSquareText size={14} /> {t('detail.personalNote')}</span><h2>{t('detail.yourReview')}</h2></div></div><textarea value={review} onChange={(event) => setReview(event.target.value)} placeholder={t('detail.reviewPlaceholder')} maxLength={5000} /><div className="review-footer"><span>{review.length} / 5000</span><button className="button primary" disabled={saving} onClick={() => update({ review }, t('detail.reviewSaved'))}>{saving ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />} {t('detail.save')}</button></div></section>
}

function EpisodePanel({ media, openSeasons, setOpenSeasons, episodeUpdate, bulk, saving }) {
  const { t } = useI18n()
  const toggle = (number) => setOpenSeasons((current) => { const next = new Set(current); next.has(number) ? next.delete(number) : next.add(number); return next })
  return <section className="episodes-section"><div className="section-heading"><div><h2>{t('detail.seasonsTitle')}</h2><p>{t('detail.seasonsDescription')}</p></div></div>{media.seasons.map((season) => {
    const open = openSeasons.has(season.season_number)
    return <article className={`season-card ${open ? 'open' : ''}`} key={season.id}>
      <button className="season-header" onClick={() => toggle(season.season_number)}><div><span className="season-number">S{String(season.season_number).padStart(2, '0')}</span><div><strong>{season.name}</strong><small>{t('detail.seasonProgress', { watched: season.watched_count, total: season.episode_count })}{season.average_rating ? ` · ${t('detail.averageShort')} ${season.average_rating}` : ''}</small></div></div><div className="season-progress"><div><span style={{ width: `${season.episode_count ? season.watched_count / season.episode_count * 100 : 0}%` }} /></div><ChevronDown size={20} /></div></button>
      {open && <div className="episode-list"><div className="season-actions"><button disabled={saving} onClick={() => bulk(season.season_number, true)}><CheckCheck size={16} /> {t('detail.markSeason')}</button><button disabled={saving} onClick={() => bulk(season.season_number, false)}><RotateCcw size={16} /> {t('detail.clearSeason')}</button></div>{season.episodes.map((episode) => <EpisodeRow key={episode.id} episode={episode} onUpdate={episodeUpdate} />)}</div>}
    </article>
  })}</section>
}

function EpisodeRow({ episode, onUpdate }) {
  const { locale, t } = useI18n()
  const [note, setNote] = useState(episode.progress.note || '')
  useEffect(() => setNote(episode.progress.note || ''), [episode.progress.note])
  const future = episode.air_date && new Date(`${episode.air_date}T23:59:59`) > new Date()
  return <div className={`episode-row ${episode.progress.watched ? 'watched' : ''}`}>
    <button className="episode-check" disabled={future} aria-label={episode.progress.watched ? t('detail.unwatchAria') : t('detail.watchAria')} onClick={() => onUpdate(episode.id, { watched: !episode.progress.watched })}>{episode.progress.watched && <Check size={16} />}</button>
    <div className="episode-number">{String(episode.episode_number).padStart(2, '0')}</div>
    <div className="episode-info"><strong>{episode.name}</strong><span>{episode.air_date ? formatDate(episode.air_date, undefined, locale) : t('detail.noAirDate')}{episode.runtime_minutes ? ` · ${episode.runtime_minutes} ${t('common.minuteShort')}` : ''}{future ? ` · ${t('detail.soon')}` : ''}</span></div>
    <label className="episode-rating"><Star size={15} /><input type="number" min="1" max="10" step="0.1" value={episode.progress.rating ?? ''} placeholder={t('detail.rating')} onChange={(event) => event.target.value && onUpdate(episode.id, { rating: event.target.value })} onBlur={(event) => !event.target.value && onUpdate(episode.id, { rating: null })} aria-label={t('detail.ratingAria', { title: episode.name })} /></label>
    <div className="episode-note"><input value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => note !== episode.progress.note && onUpdate(episode.id, { note })} placeholder={t('detail.note')} aria-label={t('detail.noteAria', { title: episode.name })} maxLength={2000} /></div>
  </div>
}
