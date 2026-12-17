import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from '../router'
import { useReleases } from '../useReleases'
import { ErrorState, Loading } from '../components/Loading'
import ActivityCalendar, { toDateValue } from '../components/ActivityCalendar'
import CalendarSlide from '../components/CalendarSlide'
import Poster from '../components/Poster'
import { formatDate } from '../constants'
import { useI18n } from '../i18n'

export default function Upcoming() {
  const { locale, t, typeLabels } = useI18n()
  const [params, setParams] = useSearchParams()
  const today = toDateValue(new Date())
  const start = /^\d{4}-\d{2}-\d{2}$/.test(params.get('start')) && !isNaN(Date.parse(params.get('start'))) ? params.get('start') : today
  const weekday = (new Date(start + 'T12:00:00').getDay() + 6) % 7
  const dateAt = offset => {
    const date = new Date(start + 'T12:00:00')
    date.setDate(date.getDate() - weekday + offset)
    return toDateValue(date)
  }
  const week = Array.from({ length: 7 }, (_, index) => dateAt(index))
  const todayIndex = week.indexOf(today)
  const currentWeek = todayIndex >= 0
  const selected = week.includes(params.get('date')) ? params.get('date') : ''
  const [open, setOpen] = useState(false)
  const control = useRef(null)
  const trigger = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = e => { if (!control.current?.contains(e.target)) setOpen(false) }
    const escape = e => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const select = (first, date) => {
    const next = new URLSearchParams({ start: first })
    if (date) next.set('date', date)
    setParams(next, { replace: true, scroll: false })
    setOpen(false)
  }
  // Fetch elapsed weekdays for the dots, but keep the upcoming list future-only.
  const days = currentWeek ? 180 + todayIndex : 6
  const { data, error, retry } = useReleases(week[0], days)
  const groups = useMemo(() => {
    const result = {}
    for (const item of data?.items || []) (result[item.air_date] ||= []).push(item)
    return result
  }, [data])
  const visible = Object.entries(groups).filter(([date]) => selected ? date === selected : !currentWeek || date >= today)
  const count = visible.reduce((sum, [, items]) => sum + items.length, 0)

  return <div className="page upcoming-page">
    <div className="page-heading"><div><span className="eyebrow"><CalendarDays size={15} /> {t('upcoming.eyebrow')}</span><h1>{t('upcoming.title')}</h1><p>{t('upcoming.description')}</p></div>
      <div className="history-calendar-control" ref={control}>
        <button ref={trigger} className="release-control" aria-label={t('upcoming.calendar')} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}><CalendarDays size={23} /></button>
        {open && <ActivityCalendar upcoming revision={data?.total} initialDay={selected || (currentWeek ? today : start)} selectedDate={selected} locale={locale} t={t}
          onSelect={date => { select(week.includes(date) ? start : date, date); trigger.current?.focus() }} />}
      </div>
    </div>
    <div className="release-week">
      <button className="release-control" aria-label={t('upcoming.prev')} onClick={() => select(dateAt(-7))}><ChevronLeft /></button>
    <CalendarSlide period={week[0]}>
    <div className="calendar-strip">{week.map(date =>
      <button key={date} type="button" aria-pressed={selected === date}
        aria-current={date === today ? 'date' : undefined}
        aria-label={formatDate(date, { dateStyle: 'full' }, locale)}
        onClick={() => select(start, date === selected ? '' : date)}>
        <span>{formatDate(date, { weekday: 'short' }, locale)}</span>
        <strong>{Number(date.slice(-2))}</strong>
        <small>{formatDate(date, { month: 'short' }, locale)}</small>
        {groups[date] && <i aria-hidden="true" />}
      </button>
    )}</div>
    </CalendarSlide>
      <button className="release-control" aria-label={t('upcoming.next')} onClick={() => select(dateAt(7))}><ChevronRight /></button>
    </div>
    <div className="release-window" aria-live="polite">
      <span>{selected ? formatDate(selected, { dateStyle: 'long' }, locale)
        : [currentWeek ? today : week[0], dateAt(days)].map(day => formatDate(day, undefined, locale)).join(' – ')}</span>
      {data && <strong>{t('upcoming.count', { count })}</strong>}
      {selected && <button onClick={() => select(start)}>{t('upcoming.allDates')}</button>}
      {!currentWeek && <button onClick={() => select(today)}>{t('upcoming.all')}</button>}
      {data?.refreshing && <small>{t('upcoming.sync')}</small>}
    </div>
    {error && !data ? <ErrorState message={error} retry={retry} /> : !data || (data.refreshing && !count) ? <Loading rows={3} /> : selected && !count ? <div className="empty-state"><CalendarDays /><p>{t('upcoming.noDay')}</p></div> : !count ? <div className="empty-state large"><div className="empty-icon"><Radio /></div><h3>{t('upcoming.empty')}</h3><p>{t(days === 6 ? 'upcoming.noWeek' : 'upcoming.emptyText')}</p><Link to="/discover" className="button primary"><Sparkles size={17} /> {t('upcoming.discover')}</Link></div> : <div className="timeline">{visible.map(([date, items]) => <section className="timeline-day" key={date}><div className="timeline-date"><strong>{new Date(`${date}T12:00:00`).getDate()}</strong><div><span>{formatDate(date, { weekday: 'long' }, locale)}</span><small>{formatDate(date, { month: 'long', year: 'numeric' }, locale)}</small></div></div><div className="timeline-items">{items.map((item) => <Link className="upcoming-card" to={`/library/${item.media_id}`} key={`${item.media_id}-${item.season_number}-${item.episode_number}`}><Poster src={item.poster_url} alt={item.title} /><div><span className={`type-pill ${item.media_type}`}>{typeLabels[item.media_type]}</span><h2>{item.title}</h2><p>S{item.season_number} · {t('common.episodeShort')}{item.episode_number} — {item.episode_name}</p><small><Clock3 size={14} /> {formatDate(item.air_date, undefined, locale)}</small></div><ChevronRight /></Link>)}</div></section>)}</div>}
  </div>
}
