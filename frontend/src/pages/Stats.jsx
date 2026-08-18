import { Award, BarChart3, Clock3, Clapperboard, Film, LibraryBig, Star, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import { STATUS_LABELS, TYPE_LABELS } from '../constants'

export default function Stats() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => { try { setError(''); setStats(await api('/stats')) } catch (err) { setError(err.message) } }, [])
  useEffect(() => { load() }, [load])
  const maxYear = useMemo(() => Math.max(1, ...(stats?.years || []).map((item) => item.minutes)), [stats])
  const maxGenre = stats?.genres?.[0]?.count || 1

  if (error) return <div className="page"><ErrorState message={error} retry={load} /></div>
  if (!stats) return <div className="page"><Loading /></div>
  return <div className="page stats-page">
    <div className="page-heading"><div><span className="eyebrow"><BarChart3 size={15} /> İzleme özeti</span><h1>İstatistiklerin</h1><p>Hikâyelerle geçirdiğin zamanın küçük bir portresi.</p></div><div className="stats-badge"><Trophy size={21} /><span>En çok izlenen tür<strong>{stats.top_genre || '—'}</strong></span></div></div>
    <section className="stats-grid">
      <StatCard icon={Clapperboard} value={stats.total_episodes} label="İzlenen bölüm" note="Tüm zamanlar" tone="violet" />
      <StatCard icon={Film} value={stats.total_movies} label="İzlenen film" note="Tamamlananlar" tone="orange" />
      <StatCard icon={Clock3} value={`${stats.total_hours} sa`} label="Ekran başında" note={`${stats.total_minutes.toLocaleString('tr-TR')} dakika`} tone="cyan" />
      <StatCard icon={Star} value={stats.average_rating ?? '—'} label="Ortalama puan" note="10 üzerinden" tone="pink" />
    </section>
    <div className="analytics-grid">
      <section className="panel chart-panel wide"><div className="panel-heading"><div><span className="eyebrow"><BarChart3 size={14} /> Yıllık aktivite</span><h2>İzleme süresi</h2></div><span className="panel-value">{stats.total_hours} saat</span></div>{stats.years.length ? <div className="year-chart">{stats.years.map((item) => <div className="year-column" key={item.year}><div className="bar-tooltip">{Math.round(item.minutes / 60)} sa · {item.episodes} bölüm · {item.movies} film</div><div className="bar" style={{ height: `${Math.max(12, item.minutes / maxYear * 100)}%` }}><span /></div><strong>{item.year}</strong></div>)}</div> : <ChartEmpty />}</section>
      <section className="panel genre-panel"><div className="panel-heading"><div><span className="eyebrow"><Award size={14} /> Tercihlerin</span><h2>Tür dağılımı</h2></div></div><div className="genre-bars">{stats.genres.map((genre, index) => <div key={genre.name}><div><span>{genre.name}</span><strong>{genre.count}</strong></div><div className="genre-track"><span style={{ width: `${genre.count / maxGenre * 100}%`, '--index': index }} /></div></div>)}{!stats.genres.length && <ChartEmpty />}</div></section>
      <section className="panel status-panel"><div className="panel-heading"><div><span className="eyebrow"><LibraryBig size={14} /> Arşiv</span><h2>Durum dağılımı</h2></div><span className="panel-value">{stats.library_size} yapım</span></div><div className="distribution-list">{Object.entries(STATUS_LABELS).map(([key, label]) => <div key={key}><span className={`distribution-dot ${key}`} /><span>{label}</span><strong>{stats.status_counts[key] || 0}</strong></div>)}</div></section>
      <section className="panel type-panel"><div className="panel-heading"><div><span className="eyebrow"><Film size={14} /> Formatlar</span><h2>İçerik türleri</h2></div></div><div className="type-donuts">{Object.entries(TYPE_LABELS).map(([key, label]) => { const count = stats.type_counts[key] || 0; const percent = stats.library_size ? Math.round(count / stats.library_size * 100) : 0; return <div key={key}><div className={`mini-donut ${key}`} style={{ '--percent': `${percent * 3.6}deg` }}><strong>{percent}%</strong></div><span>{label}</span><small>{count} yapım</small></div> })}</div></section>
    </div>
  </div>
}

function StatCard({ icon: Icon, value, label, note, tone }) { return <article className="stat-large"><span className={`stat-icon ${tone}`}><Icon /></span><div><strong>{value}</strong><span>{label}</span><small>{note}</small></div></article> }
function ChartEmpty() { return <div className="chart-empty">İzleme kaydı oluştukça grafik burada şekillenecek.</div> }

