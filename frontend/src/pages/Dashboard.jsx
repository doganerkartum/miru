import { ArrowRight, CalendarDays, Clapperboard, Clock3, Film, PlayCircle, Search, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from '../router'
import { api, getLibrary } from '../api'
import MediaCard from '../components/MediaCard'
import { ErrorState, Loading } from '../components/Loading'
import { formatDate } from '../constants'

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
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

  if (error) return <Page><ErrorState message={error} retry={load} /></Page>
  if (!data) return <Page><Loading /></Page>
  const continueItems = data.current.items
  const recent = data.completed.items

  return (
    <Page>
      <section className="dashboard-hero">
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={15} /> Kişisel izleme alanın</span>
          <h1>Tekrar hoş geldin.</h1>
          <p>Hikâyelerin kaldığı yeri unutma. Bir sonraki bölümün hazır.</p>
          <div className="hero-actions"><Link className="button primary" to="/library/current"><PlayCircle size={18} /> İzlemeye devam et</Link><Link className="button glass" to="/discover"><Search size={18} /> İçerik bul</Link></div>
        </div>
        <div className="hero-orbit" aria-hidden="true"><div className="orbit-card one" /><div className="orbit-card two" /><div className="orbit-glow" /></div>
      </section>

      <section className="quick-stats">
        <Stat icon={Clapperboard} value={data.stats.total_episodes} label="İzlenen bölüm" tone="violet" />
        <Stat icon={Film} value={data.stats.total_movies} label="İzlenen film" tone="orange" />
        <Stat icon={Clock3} value={`${data.stats.total_hours} sa`} label="Toplam süre" tone="cyan" />
        <Stat icon={Sparkles} value={data.stats.average_rating ?? '—'} label="Ortalama puan" tone="pink" />
      </section>

      <Section title="İzlemeye devam et" subtitle="Yarım kalan hikâyelerin" link="/library/current">
        {continueItems.length ? <div className="media-grid compact-grid">{continueItems.map((item) => <MediaCard item={item} key={item.id} />)}</div> : <MiniEmpty text="Şu anda izlediğin bir yapım yok." />}
      </Section>

      <div className="dashboard-split">
        <Section title="Yaklaşan bölümler" subtitle="Takvimindeki sıradakiler" link="/upcoming" compact>
          <div className="upcoming-mini-list">
            {data.upcoming.items.slice(0, 4).map((item) => (
              <Link className="upcoming-mini" to={`/library/${item.media_id}`} key={`${item.media_id}-${item.season_number}-${item.episode_number}`}>
                <div className="date-tile"><strong>{new Date(`${item.air_date}T12:00:00`).getDate()}</strong><span>{formatDate(item.air_date, { month: 'short' })}</span></div>
                <div><strong>{item.title}</strong><span>S{item.season_number} · B{item.episode_number} — {item.episode_name}</span></div>
                <ArrowRight size={17} />
              </Link>
            ))}
            {!data.upcoming.items.length && <MiniEmpty icon={CalendarDays} text="Önümüzdeki 45 gün için yayınlanacak bölüm görünmüyor." />}
          </div>
        </Section>
        <Section title="Son tamamlananlar" subtitle="Arşivine yeni katılanlar" link="/library/completed" compact>
          <div className="recent-list">
            {recent.map((item) => <Link to={`/library/${item.id}`} className="recent-row" key={item.id}><img src={item.poster_url} alt="" /><div><strong>{item.title}</strong><span>{item.watch.watched_at ? formatDate(item.watch.watched_at) : 'Tamamlandı'}</span></div><b>{item.watch.rating || '—'}</b></Link>)}
          </div>
        </Section>
      </div>
    </Page>
  )
}

function Page({ children }) { return <div className="page dashboard-page">{children}</div> }
function Stat({ icon: Icon, value, label, tone }) { return <div className="stat-card"><span className={`stat-icon ${tone}`}><Icon size={21} /></span><div><strong>{value}</strong><span>{label}</span></div></div> }
function Section({ title, subtitle, link, children, compact = false }) { return <section className={`content-section ${compact ? 'compact-section' : ''}`}><div className="section-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{link && <Link to={link}>Tümünü gör <ArrowRight size={16} /></Link>}</div>{children}</section> }
function MiniEmpty({ icon: Icon = Sparkles, text }) { return <div className="mini-empty"><Icon size={24} /><span>{text}</span></div> }
