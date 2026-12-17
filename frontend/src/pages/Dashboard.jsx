import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Film, Flame, Pause, Play, Search, Sparkles, Star, Tv2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, updateEpisode, updateMedia } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import MediaCard from '../components/MediaCard'
import Poster from '../components/Poster'
import { useToast } from '../components/Toast'
import { formatDate } from '../constants'
import { useI18n } from '../i18n'
import { Link } from '../router'
import { useReleases } from '../useReleases'

function episodeLabel(episode, short) {
  return `S${String(episode.season_number).padStart(2, '0')} · ${short}${String(episode.episode_number).padStart(2, '0')}`
}

function SpotlightArt({ src }) {
  const [failed, setFailed] = useState(false)
  return <div className="spotlight-art" aria-hidden="true">{src && !failed && <img src={src} alt="" decoding="async" onError={() => setFailed(true)} />}</div>
}

export default function Dashboard() {
  const { t, locale, typeLabels } = useI18n()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [budget, setBudget] = useState(0)
  const [type, setType] = useState('all')
  const request = useRef(0)
  const action = useRef(false)
  const load = useCallback(async () => {
    const id = ++request.current
    try {
      const result = await api('/dashboard')
      if (id === request.current) { setData(result); setError('') }
    } catch (err) { if (id === request.current) setError(err.message) }
  }, [])
  useEffect(() => {
    load()
    const refresh = () => { if (!document.hidden && !action.current) load() }
    document.addEventListener('visibilitychange', refresh)
    return () => { request.current++; document.removeEventListener('visibilitychange', refresh) }
  }, [load])

  const { data: schedule } = useReleases(data?.activity.today, 45, Boolean(data?.live_releases))
  const upcoming = schedule?.items.slice(0, 4) ?? data?.upcoming
  const featured = data?.current || []
  const index = active % (featured.length || 1)
  const selected = featured[index]
  useEffect(() => {
    if (paused || focused || hovered || busy || featured.length < 2) return undefined
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const timer = setInterval(() => {
      if (!document.hidden && !motion.matches) setActive((value) => value + 1)
    }, 10000)
    return () => clearInterval(timer)
  }, [paused, focused, hovered, busy, featured.length])

  const mutate = async (operation, message) => {
    if (action.current) return
    action.current = true
    setBusy(true)
    try { await operation(); toast(message); await load() }
    catch (err) { toast(err.message, 'error') }
    finally { action.current = false; setBusy(false) }
  }
  const watchNext = (item) => mutate(
    () => updateEpisode(item.next_episode.id, { watched: true }),
    t('card.nextWatched', { season: item.next_episode.season_number, episode: item.next_episode.episode_number }),
  )
  const favorite = (item, value) => mutate(
    () => updateMedia(item.id, { is_favorite: value }),
    t(value ? 'library.favoriteAdded' : 'library.favoriteRemoved', { title: item.title }),
  )

  if (!data) return <div className="page home-page">{error ? <ErrorState message={error} retry={load} /> : <Loading />}</div>
  const number = (value) => new Intl.NumberFormat(locale).format(value)
  const picks = data.watchlist.filter((item) => (type === 'all' || item.media_type === type)
    && (!budget || (item.pick_runtime > 0 && item.pick_runtime <= budget))).slice(0, 3)
  const next = selected?.next_episode
  const maxActivity = Math.max(1, ...data.activity.days.map((day) => day.count))

  return <div className="page home-page">
    <header className="home-heading">
      <div><span className="home-kicker">{formatDate(data.activity.today, { weekday: 'long', day: 'numeric', month: 'long' }, locale)}</span><h1>{t('home.heading')}</h1></div>
      <Link className="home-discover-link" to="/discover">{t('home.discover')} <ArrowRight size={18} /></Link>
    </header>
    {error && <div className="home-refresh-error" role="alert">{error} <button onClick={load}>{t('error.retry')}</button></div>}

    <div className="home-top-grid">
      <section className="spotlight" aria-label={t('home.spotlight')} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
        {selected && <SpotlightArt key={`${selected.id}-${selected.backdrop_url || selected.poster_url}`} src={selected.backdrop_url || selected.poster_url} />}
        <div className="spotlight-shade" />
        <div className="spotlight-copy">
          <span className="spotlight-badge"><span /> {t(selected ? 'home.resume' : 'home.yourNextStory')}</span>
          <h2>{selected?.title || t('home.emptyTitle')}</h2>
          {selected && <div className="spotlight-meta"><span>{typeLabels[selected.media_type]}</span><span>{selected.release_date?.slice(0, 4)}</span>{selected.watch.rating && <span><Star size={14} /> {selected.watch.rating} / 10</span>}</div>}
          <p>{selected?.overview || t(selected ? 'home.resumeHint' : 'home.emptyHint')}</p>
          {next && <div className="spotlight-episode"><span>{episodeLabel(next, t('common.episodeShort'))}</span><span>{next.name}</span></div>}
          <div className="spotlight-actions">
            {next && <button className="button primary" disabled={busy} onClick={() => watchNext(selected)}><Check size={18} /> {t('home.markNext')}</button>}
            <Link className={`button ${next ? 'spotlight-detail' : 'primary'}`} to={selected ? `/library/${selected.id}` : '/discover'}>{selected ? <Play size={16} /> : <Search size={16} />}{t(selected ? 'home.details' : 'home.discover')}</Link>
          </div>
        </div>
        <div className="spotlight-bottom">
          {selected?.media_type !== 'movie' && selected?.total_episodes > 0 ? <div className="spotlight-progress"><span>{t('card.episodes', { watched: selected.watched_episodes, total: selected.total_episodes })}</span><div><span style={{ width: `${Math.min(100, selected.progress_percent)}%` }} /></div></div> : <span />}
          {featured.length > 1 && <div className="spotlight-controls">
            <button aria-label={t('home.previous')} onClick={() => setActive((index + featured.length - 1) % featured.length)}><ChevronLeft size={18} /></button>
            <span>{String(index + 1).padStart(2, '0')} <i>/ {String(featured.length).padStart(2, '0')}</i></span>
            <button aria-label={t(paused ? 'home.play' : 'home.pause')} onClick={() => setPaused(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}</button>
            <button aria-label={t('home.next')} onClick={() => setActive(index + 1)}><ChevronRight size={18} /></button>
          </div>}
        </div>
      </section>

      <section className="rhythm-panel">
        <div className="home-panel-label"><span>{t('home.yourRhythm')}</span><span className="rhythm-live" /></div>
        <div className="rhythm-total"><strong>{number(data.activity.total)}</strong><span>{t('home.entries')}<small>{t('home.lastSeven')}</small></span></div>
        <div className="rhythm-chart" aria-label={t('home.activityChart')}>
          {data.activity.days.map((day) => <Link key={day.date} to={`/history?date=${day.date}`} className={day.date === data.activity.today ? 'today' : ''} aria-label={t('history.dayActivity', { date: day.date, count: day.count })} title={t('history.dayActivity', { date: day.date, count: day.count })}>
            <span className="rhythm-bar"><span style={{ height: `${Math.max(4, day.count / maxActivity * 100)}%` }} data-empty={day.count === 0} /></span><small>{formatDate(day.date, { weekday: 'short' }, locale)}</small>
          </Link>)}
        </div>
        <div className="rhythm-streak"><span><Flame size={19} /><strong>{t('home.streak', { count: data.activity.streak })}</strong></span><Link to="/history" aria-label={t('nav.history')}><ArrowRight size={19} /></Link></div>
        <p className="rhythm-note">{t('home.activityNote')}</p>
      </section>
    </div>

    <div className="home-metrics">
      {[[Tv2, data.stats.total_episodes, 'dashboard.watchedEpisodes'], [Film, data.stats.total_movies, 'dashboard.watchedMovies'], [Clock3, `${number(data.stats.total_hours)} ${t('common.hourShort')}`, 'dashboard.totalTime'], [Star, data.stats.average_rating ?? '—', 'dashboard.averageRating']].map(([Icon, value, label]) => <Link to="/stats" key={label}><Icon size={20} /><div><strong>{typeof value === 'number' ? number(value) : value}</strong><span>{t(label)}</span></div><ArrowRight size={15} /></Link>)}
    </div>

    <section className="home-queue">
      <div className="home-section-heading"><div><span className="home-kicker">{t('home.queue')}</span><h2>{t('dashboard.continue')}</h2></div><Link to="/library/current">{t('dashboard.viewAll')} <ArrowRight size={17} /></Link></div>
      {featured.length ? <div className="home-poster-grid" aria-busy={busy}>{featured.map((item) => <MediaCard item={item} key={item.id} disabled={busy} onWatchNext={watchNext} onFavorite={favorite} />)}</div> : <div className="home-empty"><Play size={24} /><p>{t('dashboard.currentEmpty')}</p><Link to="/library/watchlist">{t('nav.watchlist')} <ArrowRight size={16} /></Link></div>}
    </section>

    <div className="home-bottom-grid">
      <section className="tonight-panel">
        <div className="home-section-heading"><div><span className="home-kicker"><Sparkles size={14} /> {t('home.fromWatchlist')}</span><h2>{t('home.tonight')}</h2></div><Link to="/library/watchlist" aria-label={t('nav.watchlist')}><ArrowRight size={19} /></Link></div>
        <div className="tonight-filters"><div className="time-chips" role="group" aria-label={t('home.timeAvailable')}>{[0, 30, 60, 120].map((minutes) => <button key={minutes} aria-pressed={budget === minutes} onClick={() => setBudget(minutes)}>{minutes ? `≤ ${minutes} ${t('common.minuteShort')}` : t('home.anyTime')}</button>)}</div><select value={type} onChange={(e) => setType(e.target.value)} aria-label={t('library.type')}><option value="all">{t('common.all')}</option>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="tonight-list">{picks.map((item) => <article className="tonight-pick" key={item.id}>
          <Link to={`/library/${item.id}`} aria-label={t('card.details', { title: item.title })}><Poster src={item.poster_url} alt={item.title} /></Link>
          <div><Link to={`/library/${item.id}`}><h3>{item.title}</h3></Link><span>{typeLabels[item.media_type]}{item.pick_runtime ? ` · ${item.pick_runtime} ${t('common.minuteShort')}${item.media_type !== 'movie' ? ` / ${t('common.episode')}` : ''}` : ''}</span><small>{item.match_genre ? t('home.becauseGenre', { genre: item.match_genre }) : t('home.savedForLater')}</small></div>
          <button disabled={busy} onClick={() => mutate(() => updateMedia(item.id, { status: 'watching' }), t('library.statusUpdated'))} aria-label={t('home.startTitle', { title: item.title })} title={t('home.start')}><Play size={18} /></button>
        </article>)}</div>
        {!picks.length && <div className="home-empty"><p>{t('home.noPicks')}</p><Link to="/discover">{t('home.discover')} <ArrowRight size={16} /></Link></div>}
        <p className="home-footnote">{t('home.runtimeNote')}</p>
      </section>

      <section className="home-calendar">
        <div className="home-section-heading"><div><span className="home-kicker"><CalendarDays size={14} /> {t('home.onCalendar')}</span><h2>{t('dashboard.upcoming')}</h2></div><Link to="/upcoming" aria-label={t('nav.upcoming')}><ArrowRight size={19} /></Link></div>
        <div className="home-calendar-list">{upcoming.map((item) => (
          <Link key={`${item.media_id}-${item.season_number}-${item.episode_number}`} to={`/library/${item.media_id}`}>
            <div className="release-date">
              <small>{formatDate(item.air_date, { month: 'short' }, locale)}</small>
              <strong>{formatDate(item.air_date, { day: '2-digit' }, locale)}</strong>
            </div>
            <Poster className="release-poster" src={item.poster_url} alt="" />
            <div className="release-copy">
              <h3 title={item.title}>{item.title}</h3>
              <span>{episodeLabel(item, t('common.episodeShort'))} · {typeLabels[item.media_type]}</span>
            </div>
            <ChevronRight size={17} />
          </Link>
        ))}</div>
        {!upcoming.length && <div className="home-empty"><CalendarDays size={28} /><p>{t(schedule?.refreshing ? 'upcoming.sync' : 'home.calendarEmpty')}</p></div>}
      </section>
    </div>
    <footer className="home-footer"><span>WatchTrack <i>/</i> {t('home.libraryNote')}</span><span>{number(data.stats.library_size)} {t('common.production')}</span></footer>
  </div>
}
