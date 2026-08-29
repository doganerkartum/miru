import { ArrowRight, CalendarDays, Clapperboard, Clock3, Film, PlayCircle, Search, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from '../router'
import { api, getLibrary, updateEpisode, updateMedia } from '../api'
import MediaCard from '../components/MediaCard'
import { ErrorState, Loading } from '../components/Loading'
import { formatDate } from '../constants'
import { useI18n } from '../i18n'
import { useToast } from '../components/Toast'

const HERO_BACKDROPS = [
  'https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg',
  'https://image.tmdb.org/t/p/w1280/3lBDg3i6nn5R2NKFCJ6oKyUo2j5.jpg',
  'https://image.tmdb.org/t/p/w1280/8BTsTfln4jlQrLXUBquXJ0ASQy9.jpg',
  'https://image.tmdb.org/t/p/w1280/x2RS3uTcsJJ9IfjNPcgDmukoEcQ.jpg',
  'https://image.tmdb.org/t/p/w1280/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg',
]

export default function Dashboard() {
  const { locale, t } = useI18n()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [heroBackdrop, setHeroBackdrop] = useState(0)
  const load = useCallback(async () => {
    try {
      setError('')
      const [current, completed, stats, upcoming] = await Promise.all([
        getLibrary('?status=current&per_page=4'),
        getLibrary('?status=completed&per_page=4'),
        api('/stats'),
        api('/upcoming?days=45'),
      ])
      setData({ current, completed, stats, upcoming })
    } catch (err) { setError(err.message) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroBackdrop((current) => (current + 1) % HERO_BACKDROPS.length)
    }, 6800)
    return () => window.clearInterval(timer)
  }, [])

  const watchNext = async (item) => {
    const episode = item.next_episode
    try {
      await updateEpisode(episode.id, { watched: true })
      toast(t('card.nextWatched', { season: episode.season_number, episode: episode.episode_number }))
      await load()
    } catch (err) { toast(err.message, 'error') }
  }

  const toggleFavorite = async (item, isFavorite) => {
    try {
      await updateMedia(item.id, { is_favorite: isFavorite })
      toast(t(isFavorite ? 'library.favoriteAdded' : 'library.favoriteRemoved', { title: item.title }))
      await load()
    } catch (err) { toast(err.message, 'error') }
  }

  if (error) return <Page><ErrorState message={error} retry={load} /></Page>
  if (!data) return <Page><Loading /></Page>
  const continueItems = data.current.items
  const recent = data.completed.items

  return (
    <Page>
      <section className="dashboard-hero">
        <div className="dashboard-hero-backdrops" aria-hidden="true">
          {HERO_BACKDROPS.map((image, index) => <span className={heroBackdrop === index ? 'active' : ''} style={{ backgroundImage: `url(${image})` }} key={image} />)}
        </div>
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={15} /> {t('dashboard.eyebrow')}</span>
          <h1>{t('dashboard.title')}</h1>
          <p>{t('dashboard.description')}</p>
          <div className="hero-actions"><Link className="button primary" to="/library/current"><PlayCircle size={18} /> {t('dashboard.continue')}</Link><Link className="button glass" to="/discover"><Search size={18} /> {t('dashboard.find')}</Link></div>
        </div>
        <div className="hero-orbit" aria-hidden="true"><div className="orbit-card one" /><div className="orbit-card two" /><div className="orbit-glow" /></div>
      </section>

      <section className="quick-stats">
        <Stat icon={Clapperboard} value={data.stats.total_episodes} label={t('stats.watchedEpisodes')} tone="violet" />
        <Stat icon={Film} value={data.stats.total_movies} label={t('stats.watchedMovies')} tone="orange" />
        <Stat icon={Clock3} value={`${data.stats.total_hours} ${t('common.hourShort')}`} label={t('dashboard.totalTime')} tone="cyan" />
        <Stat icon={Sparkles} value={data.stats.average_rating ?? '—'} label={t('stats.averageRating')} tone="pink" />
      </section>

      <Section title={t('dashboard.continue')} subtitle={t('dashboard.continueSubtitle')} link="/library/current" viewAll={t('dashboard.viewAll')}>
        {continueItems.length ? <div className="media-grid compact-grid">{continueItems.map((item) => <MediaCard item={item} onWatchNext={watchNext} onFavorite={toggleFavorite} key={item.id} />)}</div> : <MiniEmpty text={t('dashboard.currentEmpty')} />}
      </Section>

      <div className="dashboard-split">
        <Section title={t('dashboard.upcoming')} subtitle={t('dashboard.upcomingSubtitle')} link="/upcoming" viewAll={t('dashboard.viewAll')} compact>
          <div className="upcoming-mini-list">
            {data.upcoming.items.slice(0, 4).map((item) => (
              <Link className="upcoming-mini" to={`/library/${item.media_id}`} key={`${item.media_id}-${item.season_number}-${item.episode_number}`}>
                <div className="date-tile"><strong>{new Date(`${item.air_date}T12:00:00`).getDate()}</strong><span>{formatDate(item.air_date, { month: 'short' }, locale)}</span></div>
                <div><strong>{item.title}</strong><span>S{item.season_number} · {t('common.episodeShort')}{item.episode_number} — {item.episode_name}</span></div>
                <ArrowRight size={17} />
              </Link>
            ))}
            {!data.upcoming.items.length && <MiniEmpty icon={CalendarDays} text={t('dashboard.upcomingEmpty')} />}
          </div>
        </Section>
        <Section title={t('dashboard.recent')} subtitle={t('dashboard.recentSubtitle')} link="/library/completed" viewAll={t('dashboard.viewAll')} compact>
          <div className="recent-list">
            {recent.map((item) => <Link to={`/library/${item.id}`} className="recent-row" key={item.id}><img src={item.poster_url} alt="" /><div><strong>{item.title}</strong><span>{item.watch.watched_at ? formatDate(item.watch.watched_at, undefined, locale) : t('dashboard.completed')}</span></div><b>{item.watch.rating || '—'}</b></Link>)}
          </div>
        </Section>
      </div>
    </Page>
  )
}

function Page({ children }) { return <div className="page dashboard-page">{children}</div> }
function Stat({ icon: Icon, value, label, tone }) { return <div className="stat-card"><span className={`stat-icon ${tone}`}><Icon size={21} /></span><div><strong>{value}</strong><span>{label}</span></div></div> }
function Section({ title, subtitle, link, viewAll, children, compact = false }) { return <section className={`content-section ${compact ? 'compact-section' : ''}`}><div className="section-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{link && <Link to={link}>{viewAll} <ArrowRight size={16} /></Link>}</div>{children}</section> }
function MiniEmpty({ icon: Icon = Sparkles, text }) { return <div className="mini-empty"><Icon size={24} /><span>{text}</span></div> }
