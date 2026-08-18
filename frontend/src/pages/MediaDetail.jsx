import { ArrowLeft, Calendar, Check, CheckCheck, ChevronDown, Clock3, Film, LoaderCircle, MessageSquareText, RotateCcw, Save, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from '../router'
import { bulkEpisodes, getMedia, removeMedia, updateEpisode, updateMedia } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import Poster from '../components/Poster'
import StatusSelect from '../components/StatusSelect'
import { useToast } from '../components/Toast'
import { formatDate, formatDuration, TYPE_LABELS } from '../constants'

export default function MediaDetail() {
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
      if (media.watch.status !== 'completed' && updated.watch.status === 'completed') toast('Tüm bölümler izlendi; yapım İzlenmişler’e taşındı.')
      setMedia(updated)
    }
    catch (err) { toast(err.message, 'error') }
  }
  const bulk = async (seasonNumber, watched) => {
    setSaving(true)
    try {
      const updated = await bulkEpisodes(id, { season_number: seasonNumber, watched })
      setMedia(updated)
      toast(media.watch.status !== 'completed' && updated.watch.status === 'completed' ? 'Tüm bölümler izlendi; yapım İzlenmişler’e taşındı.' : watched ? 'Sezon izlendi olarak işaretlendi.' : 'Sezon işaretleri kaldırıldı.')
    }
    catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!window.confirm(`${media.title} arşivinden kaldırılsın mı? Bölüm ilerlemen de silinecek.`)) return
    try { await removeMedia(id); toast('Yapım arşivden kaldırıldı.'); navigate('/library/current') } catch (err) { toast(err.message, 'error') }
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
          <Link className="back-link" to={returnPath}><ArrowLeft size={18} /> {media.watch.status === 'watchlist' ? 'İzleneceklere dön' : media.watch.status === 'completed' ? 'İzlenmişlere dön' : 'Arşive dön'}</Link>
          <div className="detail-main">
            <Poster src={media.poster_url} alt={media.title} className="detail-poster" />
            <div className="detail-copy">
              <div className="detail-tags"><span className={`type-pill ${media.media_type}`}>{TYPE_LABELS[media.media_type]}</span>{media.external_status && <span>{media.external_status}</span>}</div>
              <h1>{media.title}</h1>{media.original_title && media.original_title !== media.title && <h2>{media.original_title}</h2>}
              <div className="detail-meta"><span><Calendar size={16} /> {media.release_date?.slice(0, 4) || '—'}</span><span><Clock3 size={16} /> {media.media_type === 'movie' ? formatDuration(media.runtime_minutes) : `${media.total_seasons} sezon · ${media.total_episodes} bölüm`}</span>{media.vote_average && <span><Star size={16} fill="currentColor" /> {Number(media.vote_average).toFixed(1)}</span>}</div>
              <p>{media.overview || 'Bu yapım için açıklama bulunmuyor.'}</p>
              <div className="genre-list">{media.genres.map((genre) => <span key={genre}>{genre}</span>)}</div>
              <div className="detail-controls"><StatusSelect value={media.watch.status} onChange={(status) => update({ status }, status === 'completed' && media.media_type !== 'movie' ? 'Tamamlandı; bütün bölümler izlendi olarak işaretlendi.' : 'İzleme durumu güncellendi.')} /><label className="rating-field"><Star size={18} /><span>Puanım</span><input type="number" min="1" max="10" step="0.1" value={media.watch.rating ?? ''} placeholder="—" onChange={(event) => event.target.value && update({ rating: event.target.value }, 'Puan kaydedildi.')} onBlur={(event) => !event.target.value && update({ rating: null }, 'Puan kaldırıldı.')} aria-label="Puanım" /><b>/ 10</b></label></div>
            </div>
          </div>
        </div>
      </section>

      <div className="detail-content page">
        <section className="detail-summary-cards">
          <div><span className="summary-icon violet"><CheckCheck /></span><strong>{media.watched_episodes}</strong><small>izlenen bölüm</small></div>
          <div><span className="summary-icon cyan"><Film /></span><strong>{media.total_episodes || 1}</strong><small>toplam {media.media_type === 'movie' ? 'film' : 'bölüm'}</small></div>
          <div><span className="summary-icon orange"><Star /></span><strong>{media.episode_average_rating || media.watch.rating || '—'}</strong><small>ortalama puan</small></div>
          <div><span className="summary-icon pink"><Clock3 /></span><strong>%{media.progress_percent}</strong><small>tamamlanma</small></div>
        </section>

        {media.media_type === 'movie' ? <MoviePanel media={media} review={review} setReview={setReview} update={update} saving={saving} /> : <EpisodePanel media={media} openSeasons={openSeasons} setOpenSeasons={setOpenSeasons} episodeUpdate={episodeUpdate} bulk={bulk} saving={saving} />}

        {media.media_type !== 'movie' && <ReviewPanel review={review} setReview={setReview} update={update} saving={saving} />}
        <div className="danger-zone"><button onClick={remove}><Trash2 size={17} /> Arşivden kaldır</button></div>
      </div>
    </div>
  )
}

function MoviePanel({ media, review, setReview, update, saving }) {
  return <div className="detail-columns"><section className="panel movie-log"><div className="panel-heading"><div><span className="eyebrow"><Film size={14} /> Film günlüğü</span><h2>İzleme kaydın</h2></div></div><label>İzleme tarihi<input type="date" value={media.watch.watched_at || ''} onChange={(event) => update({ watched_at: event.target.value })} /></label><label>Tekrar izleme sayısı<div className="stepper"><button onClick={() => update({ rewatch_count: Math.max(0, media.watch.rewatch_count - 1) })}>−</button><strong>{media.watch.rewatch_count}</strong><button onClick={() => update({ rewatch_count: media.watch.rewatch_count + 1 })}>+</button></div></label></section><ReviewPanel review={review} setReview={setReview} update={update} saving={saving} /></div>
}

function ReviewPanel({ review, setReview, update, saving }) {
  return <section className="panel review-panel"><div className="panel-heading"><div><span className="eyebrow"><MessageSquareText size={14} /> Kişisel not</span><h2>Yorumun</h2></div></div><textarea value={review} onChange={(event) => setReview(event.target.value)} placeholder="Bu yapım sende nasıl bir iz bıraktı?" maxLength={5000} /><div className="review-footer"><span>{review.length} / 5000</span><button className="button primary" disabled={saving} onClick={() => update({ review }, 'Yorum kaydedildi.')}>{saving ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />} Kaydet</button></div></section>
}

function EpisodePanel({ media, openSeasons, setOpenSeasons, episodeUpdate, bulk, saving }) {
  const toggle = (number) => setOpenSeasons((current) => { const next = new Set(current); next.has(number) ? next.delete(number) : next.add(number); return next })
  return <section className="episodes-section"><div className="section-heading"><div><h2>Sezonlar ve bölümler</h2><p>İlerlemeni, puanlarını ve bölüm notlarını burada tut.</p></div></div>{media.seasons.map((season) => {
    const open = openSeasons.has(season.season_number)
    return <article className={`season-card ${open ? 'open' : ''}`} key={season.id}>
      <button className="season-header" onClick={() => toggle(season.season_number)}><div><span className="season-number">S{String(season.season_number).padStart(2, '0')}</span><div><strong>{season.name}</strong><small>{season.watched_count} / {season.episode_count} bölüm izlendi{season.average_rating ? ` · ort. ${season.average_rating}` : ''}</small></div></div><div className="season-progress"><div><span style={{ width: `${season.episode_count ? season.watched_count / season.episode_count * 100 : 0}%` }} /></div><ChevronDown size={20} /></div></button>
      {open && <div className="episode-list"><div className="season-actions"><button disabled={saving} onClick={() => bulk(season.season_number, true)}><CheckCheck size={16} /> Tümünü izlendi yap</button><button disabled={saving} onClick={() => bulk(season.season_number, false)}><RotateCcw size={16} /> İşaretleri kaldır</button></div>{season.episodes.map((episode) => <EpisodeRow key={episode.id} episode={episode} onUpdate={episodeUpdate} />)}</div>}
    </article>
  })}</section>
}

function EpisodeRow({ episode, onUpdate }) {
  const [note, setNote] = useState(episode.progress.note || '')
  useEffect(() => setNote(episode.progress.note || ''), [episode.progress.note])
  const future = episode.air_date && new Date(`${episode.air_date}T23:59:59`) > new Date()
  return <div className={`episode-row ${episode.progress.watched ? 'watched' : ''}`}>
    <button className="episode-check" disabled={future} aria-label={episode.progress.watched ? 'İzlendi işaretini kaldır' : 'İzlendi olarak işaretle'} onClick={() => onUpdate(episode.id, { watched: !episode.progress.watched })}>{episode.progress.watched && <Check size={16} />}</button>
    <div className="episode-number">{String(episode.episode_number).padStart(2, '0')}</div>
    <div className="episode-info"><strong>{episode.name}</strong><span>{episode.air_date ? formatDate(episode.air_date) : 'Yayın tarihi yok'}{episode.runtime_minutes ? ` · ${episode.runtime_minutes} dk` : ''}{future ? ' · Yakında' : ''}</span></div>
    <label className="episode-rating"><Star size={15} /><input type="number" min="1" max="10" step="0.1" value={episode.progress.rating ?? ''} placeholder="Puan" onChange={(event) => event.target.value && onUpdate(episode.id, { rating: event.target.value })} onBlur={(event) => !event.target.value && onUpdate(episode.id, { rating: null })} aria-label={`${episode.name} puanı`} /></label>
    <div className="episode-note"><input value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => note !== episode.progress.note && onUpdate(episode.id, { note })} placeholder="Kısa not..." aria-label={`${episode.name} notu`} maxLength={2000} /></div>
  </div>
}
