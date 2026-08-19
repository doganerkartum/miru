import { Award, BarChart3, Clock3, Clapperboard, Film, LibraryBig, Star, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import { useI18n } from '../i18n'

export default function Stats() {
  const { locale, statusLabels, t, typeLabels } = useI18n()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => { try { setError(''); setStats(await api('/stats')) } catch (err) { setError(err.message) } }, [])
  useEffect(() => { load() }, [load])
  const maxYear = useMemo(() => Math.max(1, ...(stats?.years || []).map((item) => item.minutes)), [stats])
  const maxGenre = stats?.genres?.[0]?.count || 1

  if (error) return <div className="page"><ErrorState message={error} retry={load} /></div>
  if (!stats) return <div className="page"><Loading /></div>
  return <div className="page stats-page">
    <div className="page-heading"><div><span className="eyebrow"><BarChart3 size={15} /> {t('stats.eyebrow')}</span><h1>{t('stats.title')}</h1><p>{t('stats.description')}</p></div><div className="stats-badge"><Trophy size={21} /><span>{t('stats.topGenre')}<strong>{stats.top_genre || '—'}</strong></span></div></div>
    <section className="stats-grid">
      <StatCard icon={Clapperboard} value={stats.total_episodes} label={t('stats.watchedEpisodes')} note={t('stats.allTime')} tone="violet" />
      <StatCard icon={Film} value={stats.total_movies} label={t('stats.watchedMovies')} note={t('stats.completed')} tone="orange" />
      <StatCard icon={Clock3} value={`${stats.total_hours} ${t('common.hourShort')}`} label={t('stats.screenTime')} note={t('stats.minutes', { count: stats.total_minutes.toLocaleString(locale) })} tone="cyan" />
      <StatCard icon={Star} value={stats.average_rating ?? '—'} label={t('stats.averageRating')} note={t('stats.outOfTen')} tone="pink" />
    </section>
    <div className="analytics-grid">
      <section className="panel chart-panel wide"><div className="panel-heading"><div><span className="eyebrow"><BarChart3 size={14} /> {t('stats.yearly')}</span><h2>{t('stats.watchTime')}</h2></div><span className="panel-value">{t('stats.hours', { count: stats.total_hours })}</span></div>{stats.years.length ? <div className="year-chart">{stats.years.map((item) => <div className="year-column" key={item.year}><div className="bar-tooltip">{t('stats.tooltip', { hours: Math.round(item.minutes / 60), episodes: item.episodes, movies: item.movies })}</div><div className="bar" style={{ height: `${Math.max(12, item.minutes / maxYear * 100)}%` }}><span /></div><strong>{item.year}</strong></div>)}</div> : <ChartEmpty />}</section>
      <section className="panel genre-panel"><div className="panel-heading"><div><span className="eyebrow"><Award size={14} /> {t('stats.preferences')}</span><h2>{t('stats.genreDistribution')}</h2></div></div><div className="genre-bars">{stats.genres.map((genre, index) => <div key={genre.name}><div><span>{genre.name}</span><strong>{genre.count}</strong></div><div className="genre-track"><span style={{ width: `${genre.count / maxGenre * 100}%`, '--index': index }} /></div></div>)}{!stats.genres.length && <ChartEmpty />}</div></section>
      <section className="panel status-panel"><div className="panel-heading"><div><span className="eyebrow"><LibraryBig size={14} /> {t('stats.library')}</span><h2>{t('stats.statusDistribution')}</h2></div><span className="panel-value">{t('stats.items', { count: stats.library_size })}</span></div><div className="distribution-list">{Object.entries(statusLabels).map(([key, label]) => <div key={key}><span className={`distribution-dot ${key}`} /><span>{label}</span><strong>{stats.status_counts[key] || 0}</strong></div>)}</div></section>
      <section className="panel type-panel"><div className="panel-heading"><div><span className="eyebrow"><Film size={14} /> {t('stats.formats')}</span><h2>{t('stats.contentTypes')}</h2></div></div><div className="type-donuts">{Object.entries(typeLabels).map(([key, label]) => { const count = stats.type_counts[key] || 0; const percent = stats.library_size ? Math.round(count / stats.library_size * 100) : 0; return <div key={key}><div className={`mini-donut ${key}`} style={{ '--percent': `${percent * 3.6}deg` }}><strong>{percent}%</strong></div><span>{label}</span><small>{t('stats.countItems', { count })}</small></div> })}</div></section>
    </div>
  </div>
}

function StatCard({ icon: Icon, value, label, note, tone }) { return <article className="stat-large"><span className={`stat-icon ${tone}`}><Icon /></span><div><strong>{value}</strong><span>{label}</span><small>{note}</small></div></article> }
function ChartEmpty() { const { t } = useI18n(); return <div className="chart-empty">{t('stats.empty')}</div> }
