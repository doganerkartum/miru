import { Award, BarChart3, Clock3, Clapperboard, Film, LibraryBig, Star, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import { useI18n } from '../i18n'

export default function Stats() {
  const { locale, statusLabels, t, typeLabels } = useI18n()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => { try { setError(''); setStats(await api('/stats')) } catch (err) { setError(err.message) } }, [])
  useEffect(() => { load() }, [load])
  const maxGenre = stats?.genres?.[0]?.count || 1

  if (error) return <div className="page"><ErrorState message={error} retry={load} /></div>
  if (!stats) return <div className="page"><Loading /></div>
  return <div className="page stats-page">
    <div className="page-heading"><div><span className="eyebrow"><BarChart3 size={15} /> {t('stats.eyebrow')}</span><h1>{t('stats.title')}</h1><p>{t('stats.description')}</p></div><div className="stats-badge"><Trophy size={21} /><span>{t('stats.topGenre')}<strong>{stats.top_genre || '—'}</strong></span></div></div>
    <section className="stats-grid">
      <StatCard icon={Clapperboard} value={stats.total_episodes} label={t('stats.watchedEpisodes')} note={t('stats.allTime')} tone="violet" />
      <StatCard icon={Film} value={stats.total_movies} label={t('stats.watchedMovies')} note={t('stats.completed')} tone="orange" />
      <StatCard icon={Clock3} value={<ScreenTime minutes={stats.total_minutes} />} label={t('stats.screenTime')}
        note={stats.total_minutes >= 1440
          ? `${Math.floor(stats.total_minutes / 60).toLocaleString(locale)} ${t('common.hourShort')} ${stats.total_minutes % 60} ${t('common.minuteShort')}`
          : t('stats.minutes', { count: stats.total_minutes.toLocaleString(locale) })} tone="cyan" />
      <StatCard icon={Star} value={stats.average_rating ?? '—'} label={t('stats.averageRating')} note={t('stats.outOfTen')} tone="pink" />
    </section>
    <div className="analytics-grid">
      <YearlyActivity years={stats.years} />
      <section className="panel genre-panel"><div className="panel-heading"><div><span className="eyebrow"><Award size={14} /> {t('stats.preferences')}</span><h2>{t('stats.genreDistribution')}</h2></div></div><div className="genre-bars">{stats.genres.map((genre, index) => <div key={genre.name}><div><span>{genre.name}</span><strong>{genre.count}</strong></div><div className="genre-track"><span style={{ width: `${genre.count / maxGenre * 100}%`, '--index': index }} /></div></div>)}{!stats.genres.length && <ChartEmpty />}</div></section>
      <section className="panel status-panel"><div className="panel-heading"><div><span className="eyebrow"><LibraryBig size={14} /> {t('stats.library')}</span><h2>{t('stats.statusDistribution')}</h2></div><span className="panel-value">{t('stats.items', { count: stats.library_size })}</span></div><div className="distribution-list">{Object.entries(statusLabels).map(([key, label]) => <div key={key}><span className={`distribution-dot ${key}`} /><span>{label}</span><strong>{stats.status_counts[key] || 0}</strong></div>)}</div></section>
      <section className="panel type-panel"><div className="panel-heading"><div><span className="eyebrow"><Film size={14} /> {t('stats.formats')}</span><h2>{t('stats.contentTypes')}</h2></div></div><div className="type-donuts">{Object.entries(typeLabels).map(([key, label]) => { const count = stats.type_counts[key] || 0; const percent = stats.library_size ? Math.round(count / stats.library_size * 100) : 0; return <div key={key}><div className={`mini-donut ${key}`} style={{ '--percent': `${percent * 3.6}deg` }}><strong>{percent}%</strong></div><span>{label}</span><small>{t('stats.countItems', { count })}</small></div> })}</div></section>
    </div>
  </div>
}

function StatCard({ icon: Icon, value, label, note, tone }) { return <article className="stat-large"><span className={`stat-icon ${tone}`}><Icon /></span><div><strong>{value}</strong><span>{label}</span><small>{note}</small></div></article> }
function ScreenTime({ minutes }) {
  const { locale } = useI18n()
  const days = Math.floor(minutes / 1440)
  // Elapsed viewing time has no calendar start: use 365-day years and 30-day months.
  const parts = days
    ? [['year', Math.floor(days / 365)], ['month', Math.floor((days % 365) / 30)], ['day', days % 365 % 30]]
    : [['hour', Math.floor(minutes / 60)], ['minute', minutes % 60]]
  return <span className="screen-duration">{parts.map(([unit, count]) => {
    if (!count && (minutes || unit !== 'minute')) return null
    const format = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' })
    return <span key={unit}>{format.format(count)}</span>
  })}</span>
}

function YearlyActivity({ years }) {
  const { locale, t } = useI18n()
  const [metric, setMetric] = useState('minutes')
  const metrics = [
    { key: 'minutes', label: t('stats.watchTime'), icon: Clock3 },
    { key: 'episodes', label: t('stats.episodes'), icon: Clapperboard },
    { key: 'movies', label: t('stats.movies'), icon: Film },
  ]
  const peak = Math.max(0, ...years.map(row => row[metric]))
  const format = (row, key) => {
    if (key !== 'minutes') return row[key].toLocaleString(locale)
    return Math.floor(row.minutes / 60).toLocaleString(locale) + ' ' + t('common.hourShort') +
      ' ' + (row.minutes % 60) + ' ' + t('common.minuteShort')
  }
  return <section className="panel annual" aria-labelledby="annual-title">
    <div className="panel-heading">
      <h2 id="annual-title">{t('stats.yearly')}</h2>
      {years.length > 1 && <span className="panel-value">{years[0].year} – {years.at(-1).year}</span>}
    </div>
    {!years.length ? <ChartEmpty /> : <>
      <div className="annual-options" role="group" aria-labelledby="annual-title">
        {metrics.map(({ key, label, icon: Icon }) =>
          <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>)}
      </div>
      {years.map(row => {
        const best = peak > 0 && row[metric] === peak
        return <div className="annual-row" key={row.year}>
          <div className="annual-values">
            <strong>{row.year} {best && <Trophy size={17} aria-label={t('stats.peak')} />}</strong>
            <b>{format(row, metric)}</b>
          </div>
          <div className="annual-track" aria-hidden="true">
            <div style={{ width: (peak ? row[metric] / peak * 100 : 0) + '%' }} />
          </div>
          <div className="annual-meta">
            {metrics.filter(m => m.key !== metric).map(({ key, icon: Icon, label }) =>
              <span key={key}><Icon size={15} aria-hidden="true" />{key === 'minutes' ? format(row, key) : label + ': ' + format(row, key)}</span>)}
          </div>
        </div>
      })}
    </>}
  </section>
}

function ChartEmpty() { const { t } = useI18n(); return <div className="chart-empty">{t('stats.empty')}</div> }
