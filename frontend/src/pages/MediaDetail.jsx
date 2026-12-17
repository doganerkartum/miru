import { ArrowLeft, Calendar, Check, CheckCheck, ChevronDown, Clock3, Film, LoaderCircle, MessageSquareText, RotateCcw, Save, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from '../router'
import { api, bulkEpisodes, getMedia, removeMedia, updateEpisode, updateMedia } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import Poster from '../components/Poster'
import RatingPicker from '../components/RatingPicker'
import ExpandableOverview from '../components/ExpandableOverview'
import StatusSelect from '../components/StatusSelect'
import { useToast } from '../components/Toast'
import { formatDate, formatDuration } from '../constants'
import { useI18n } from '../i18n'

export default function MediaDetail() {
  const { language, t, typeLabels } = useI18n()
  const { id } = useParams()
  const currentId = useRef(id)
  currentId.current = id
  const navigate = useNavigate()
  const { from } = useLocation()
  const toast = useToast()
  const [media, setMedia] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [openSeasons, setOpenSeasons] = useState(new Set([1]))
  const [review, setReview] = useState('')
  const load = useCallback(async () => {
    try {
      setError('')
      const data = await getMedia(id)
      setMedia(data)
      if (data.linked_season) setOpenSeasons(new Set([data.linked_season.season.season_number]))
      setReview(data.watch.review || '')
    }
    catch (err) { setError(err.message) }
  }, [id])
  useEffect(() => { load() }, [load])

  const update = async (body, success) => {
    setSaving(true)
    try { const data = await updateMedia(id, body); setMedia(data); if (success) toast(success) }
    catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }
  const applyEpisodes = updated => {
    if (!media.linked_season) return setMedia(updated)
    const season = updated.seasons.find(s => s.season_number === media.linked_season.season.season_number)
    if (season) setMedia(current => ({ ...current, linked_season: { ...current.linked_season, season } }))
  }
  const episodeUpdate = async (episodeId, body) => {
    try {
      const updated = await updateEpisode(episodeId, body)
      if (currentId.current !== id) return
      if (!media.linked_season && media.watch.status !== 'completed' && updated.watch.status === 'completed') toast(t('detail.allWatchedMoved'))
      applyEpisodes(updated)
    }
    catch (err) { toast(err.message, 'error') }
  }
  const bulk = async (seasonNumber, watched) => {
    setSaving(true)
    try {
      const updated = await bulkEpisodes(media.linked_season?.media_id ?? id, { season_number: seasonNumber, watched })
      applyEpisodes(updated)
      toast(!media.linked_season && media.watch.status !== 'completed' && updated.watch.status === 'completed' ? t('detail.allWatchedMoved') : watched ? t('detail.seasonWatched') : t('detail.seasonCleared'))
    }
    catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!await toast.defer(media.title)) return
    try { await removeMedia(id); toast(t('detail.removed')); if (currentId.current === id) goBack() } catch (err) { toast(err.message, 'error') }
  }

  if (error) return <div className="page"><ErrorState message={error} retry={load} /></div>
  if (!media) return <div className="page"><Loading /></div>

  const linked = media.linked_season?.season
  const returnPath = media.watch.status === 'watchlist'
    ? '/library/watchlist'
    : media.watch.status === 'completed'
      ? '/library/completed'
      : media.watch.status === 'dropped'
        ? '/library/dropped'
        : '/library/current'

  function goBack() {
    if (from) window.history.back()
    else navigate(returnPath, { replace: true })
  }

  return (
    <div className="detail-page">
      <section className="detail-hero" style={media.backdrop_url ? { '--backdrop': `url("${media.backdrop_url}")` } : {}}>
        <div className="backdrop-layer" />
        <div className="detail-hero-content">
          <Link className="back-link" to={from || returnPath} onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            goBack()
          }}><ArrowLeft size={18} /> {t('detail.goBack')}</Link>
          <div className="detail-main">
            <Poster src={media.poster_url} alt={media.title} className="detail-poster" />
            <div className="detail-copy">
              <div className="detail-tags"><span className={`type-pill ${media.media_type}`}>{typeLabels[media.media_type]}</span>{media.external_status && <span>{media.external_status}</span>}</div>
              <div className="detail-title-row">
                <h1>{media.title}</h1>
                <button
                  type="button"
                  className={`favorite-button detail-favorite ${media.watch.is_favorite ? 'active' : ''}`}
                  disabled={saving}
                  aria-pressed={Boolean(media.watch.is_favorite)}
                  aria-label={t(media.watch.is_favorite ? 'card.removeFavorite' : 'card.addFavorite', { title: media.title })}
                  title={t(media.watch.is_favorite ? 'card.removeFavorite' : 'card.addFavorite', { title: media.title })}
                  onClick={() => update({ is_favorite: !media.watch.is_favorite }, t(media.watch.is_favorite ? 'library.favoriteRemoved' : 'library.favoriteAdded', { title: media.title }))}
                ><Star size={24} fill={media.watch.is_favorite ? 'currentColor' : 'none'} aria-hidden="true" /></button>
              </div>
              <div className="detail-meta"><span><Calendar size={16} /> {media.release_date?.slice(0, 4) || '—'}</span><span><Clock3 size={16} /> {media.media_type === 'movie' ? formatDuration(media.runtime_minutes, language) : t('detail.seasonsEpisodes', { seasons: media.total_seasons, episodes: media.total_episodes })}</span>{media.vote_average && <span><Star size={16} fill="currentColor" /> {Number(media.vote_average).toFixed(1)}</span>}</div>
              <ExpandableOverview key={media.id} text={media.overview || t('detail.noDescription')} />
              <div className="genre-list">{media.genres.map((genre) => <span key={genre}>{genre}</span>)}</div>
              <div className="detail-controls"><StatusSelect value={media.watch.status} onChange={(status) => update({ status }, status === 'completed' && media.media_type !== 'movie' ? t('library.completedToast') : t('library.statusUpdated'))} /><RatingPicker value={media.watch.rating} disabled={saving} onChange={(rating) => update({ rating }, t(rating === null ? 'detail.ratingRemoved' : 'detail.ratingSaved'))} /></div>
            </div>
          </div>
        </div>
      </section>

      <div className="detail-content page">
        <section className="detail-summary-cards">
          <div><span className="summary-icon violet"><CheckCheck /></span><strong>{linked?.watched_count ?? media.watched_episodes}</strong><small>{t('detail.watchedEpisodes')}</small></div>
          <div><span className="summary-icon cyan"><Film /></span><strong>{linked?.episode_count || media.total_episodes || 1}</strong><small>{!linked && media.media_type === 'movie' ? t('detail.totalMovie') : t('detail.totalEpisode')}</small></div>
          <div><span className="summary-icon orange"><Star /></span><strong>{linked?.average_rating || media.episode_average_rating || media.watch.rating || '—'}</strong><small>{t('detail.averageRating')}</small></div>
          <div><span className="summary-icon pink"><Clock3 /></span><strong>%{linked ? Math.round(linked.watched_count * 100 / linked.episode_count) : media.progress_percent}</strong><small>{t('detail.completion')}</small></div>
        </section>

        {linked && <p>{t('detail.sharedSeason', { number: linked.season_number })}</p>}
        {(media.media_type !== 'movie' || media.linked_season) && <EpisodePanel
          media={media.linked_season ? { id: media.linked_season.media_id, seasons: [media.linked_season.season] } : media}
          openSeasons={openSeasons} setOpenSeasons={setOpenSeasons} episodeUpdate={episodeUpdate} bulk={bulk} saving={saving} />}
        {media.media_type === 'movie' && <MoviePanel media={media} review={review} setReview={setReview} update={update} saving={saving} />}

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
      {open && <div className="episode-list"><div className="season-actions"><button disabled={saving} onClick={() => bulk(season.season_number, true)}><CheckCheck size={16} /> {t('detail.markSeason')}</button><button disabled={saving} onClick={() => bulk(season.season_number, false)}><RotateCcw size={16} /> {t('detail.clearSeason')}</button></div><SeasonRows mediaId={media.id} season={season} onUpdate={episodeUpdate} /></div>}
    </article>
  })}</section>
}

function SeasonRows({ mediaId, season, onUpdate }) {
  const [images, setImages] = useState({})
  const missing = season.episodes.some(ep => !ep.still_url)
  useEffect(() => {
    if (!missing) return
    const controller = new AbortController()
    api(`/library/${mediaId}/seasons/${season.season_number}/stills`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setImages(data) })
      .catch(() => {}) // Artwork is optional; tracking stays available offline.
    return () => controller.abort()
  }, [mediaId, season.season_number, missing])
  return season.episodes.map(ep => <EpisodeRow key={ep.id} episode={ep}
    image={ep.still_url || images[ep.episode_number]} onUpdate={onUpdate} />)
}

function EpisodeRow({ episode, image, onUpdate }) {
  const [failed, setFailed] = useState(null)
  const { locale, t } = useI18n()
  const [savingRating, setSavingRating] = useState(false)
  const [savingWatch, setSavingWatch] = useState(false)
  const changeWatched = async () => {
    setSavingWatch(true)
    try { await onUpdate(episode.id, { watched: !episode.progress.watched, include_previous: !episode.progress.watched }) }
    finally { setSavingWatch(false) }
  }
  const [revealed, setRevealed] = useState(false)
  const changeRating = async (rating) => {
    setSavingRating(true)
    try { await onUpdate(episode.id, { rating }) }
    finally { setSavingRating(false) }
  }
  const [note, setNote] = useState(episode.progress.note || '')
  useEffect(() => setNote(episode.progress.note || ''), [episode.progress.note])
  const future = episode.air_date && new Date(`${episode.air_date}T23:59:59`) > new Date()
  return <div className={`episode-row ${episode.progress.watched ? 'watched' : ''}`}>
    <button className="episode-check" disabled={future || savingWatch} aria-label={episode.progress.watched ? t('detail.unwatchAria') : t('detail.watchAria')} onClick={changeWatched}>{episode.progress.watched && <Check size={16} />}</button>
    <div className="episode-number">{String(episode.episode_number).padStart(2, '0')}</div>
    <div className={`episode-preview ${!episode.progress.watched && !revealed ? 'spoiler-protected' : ''}`}>
      <div className="episode-still" aria-hidden="true">
        <Film size={20} />
        {image && image !== failed && <img src={image} alt="" loading="lazy" decoding="async" onError={() => setFailed(image)} />}
      </div>
      <div className="episode-info">
        <strong className="episode-title">{episode.name}</strong>
        {!episode.progress.watched && !revealed && <button className="spoiler-reveal" onClick={() => setRevealed(true)}>{t('spoiler.reveal')}</button>}
        <span>{episode.air_date ? formatDate(episode.air_date, undefined, locale) : t('detail.noAirDate')}{episode.runtime_minutes ? ` · ${episode.runtime_minutes} ${t('common.minuteShort')}` : ''}{future ? ` · ${t('detail.soon')}` : ''}</span>
      </div>
    </div>
    <RatingPicker compact value={episode.progress.rating} disabled={savingRating} onChange={changeRating} label={t('detail.ratingAria', { title: episode.name })} />
    <div className="episode-note"><input value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => note !== episode.progress.note && onUpdate(episode.id, { note })} placeholder={t('detail.note')} aria-label={t('detail.noteAria', { title: episode.name })} maxLength={2000} /></div>
  </div>
}
