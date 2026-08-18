import { CalendarDays, ChevronRight, Clock3, Radio, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '../router'
import { api } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import Poster from '../components/Poster'
import { formatDate, TYPE_LABELS } from '../constants'

const RANGES = [[30, '30 gün'], [90, '3 ay'], [180, '6 ay']]

export default function Upcoming() {
  const [days, setDays] = useState(90)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try { setError(''); setData(await api(`/upcoming?days=${days}`)) } catch (err) { setError(err.message) }
  }, [days])
  useEffect(() => { load() }, [load])
  const groups = useMemo(() => {
    const result = {}
    for (const item of data?.items || []) (result[item.air_date] ||= []).push(item)
    return result
  }, [data])

  return <div className="page upcoming-page">
    <div className="page-heading"><div><span className="eyebrow"><CalendarDays size={15} /> Yayın takvimi</span><h1>Yaklaşan bölümler</h1><p>Takip ettiğin yapımların sıradaki yayınları.</p></div><div className="range-switch">{RANGES.map(([value, label]) => <button className={days === value ? 'active' : ''} onClick={() => setDays(value)} key={value}>{label}</button>)}</div></div>
    <div className="calendar-strip">{Array.from({ length: 7 }, (_, index) => { const day = new Date(); day.setDate(day.getDate() + index); return <div className={index === 0 ? 'today' : ''} key={index}><span>{new Intl.DateTimeFormat('tr-TR', { weekday: 'short' }).format(day)}</span><strong>{day.getDate()}</strong><small>{new Intl.DateTimeFormat('tr-TR', { month: 'short' }).format(day)}</small></div> })}</div>
    {error ? <ErrorState message={error} retry={load} /> : !data ? <Loading rows={3} /> : !data.items.length ? <div className="empty-state large"><div className="empty-icon"><Radio /></div><h3>Takvim şu an sakin</h3><p>Seçilen aralıkta yayın tarihi belli yeni bir bölüm yok. Canlı API'den devam eden bir dizi veya anime eklediğinde burada otomatik görünür.</p><Link to="/discover" className="button primary"><Sparkles size={17} /> Yeni yapım keşfet</Link></div> : <div className="timeline">{Object.entries(groups).map(([date, items]) => <section className="timeline-day" key={date}><div className="timeline-date"><strong>{new Date(`${date}T12:00:00`).getDate()}</strong><div><span>{formatDate(date, { weekday: 'long' })}</span><small>{formatDate(date, { month: 'long', year: 'numeric' })}</small></div></div><div className="timeline-items">{items.map((item) => <Link className="upcoming-card" to={`/library/${item.media_id}`} key={`${item.media_id}-${item.season_number}-${item.episode_number}`}><Poster src={item.poster_url} alt={item.title} /><div><span className={`type-pill ${item.media_type}`}>{TYPE_LABELS[item.media_type]}</span><h2>{item.title}</h2><p>S{item.season_number} · B{item.episode_number} — {item.episode_name}</p><small><Clock3 size={14} /> {formatDate(item.air_date)}</small></div><ChevronRight /></Link>)}</div></section>)}</div>}
  </div>
}
