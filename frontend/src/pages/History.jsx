import { ChevronLeft, ChevronRight, Clock3, Film, History as HistoryIcon, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getHistory, getHistoryCalendar } from '../api'
import { ErrorState, Loading } from '../components/Loading'
import Poster from '../components/Poster'
import { formatDate } from '../constants'
import { useI18n } from '../i18n'
import { Link, useSearchParams } from '../router'

export default function History() {
  const { locale, t, typeLabels } = useI18n()
  const [params, setParams] = useSearchParams()
  const dateParam = params.get('date') || ''
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && !Number.isNaN(Date.parse(dateParam)) && new Date(dateParam).toISOString().slice(0, 10) === dateParam ? dateParam : ''
  const setSelectedDate = (date) => {
    const next = new URLSearchParams(params)
    date ? next.set('date', date) : next.delete('date')
    setParams(next)
  }
  const [type, setType] = useState('all')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const requestId = useRef(0)
  const calendarControlRef = useRef(null)

  useEffect(() => {
    if (!calendarOpen) return undefined
    const closeOnOutsideClick = (event) => {
      if (!calendarControlRef.current?.contains(event.target)) setCalendarOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setCalendarOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [calendarOpen])

  const load = useCallback(async (page = 1, append = false) => {
    const activeRequest = ++requestId.current
    try {
      setError('')
      append ? setLoadingMore(true) : setLoading(true)
      const params = new URLSearchParams({ page: String(page), per_page: '40', type })
      if (selectedDate) params.set('date', selectedDate)
      const result = await getHistory(`?${params}`)
      if (activeRequest !== requestId.current) return
      setData((previous) => append && previous
        ? { ...result, items: [...previous.items, ...result.items] }
        : result)
    } catch (err) {
      if (activeRequest === requestId.current) setError(err.message)
    } finally {
      if (activeRequest === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [type, selectedDate])

  useEffect(() => {
    setData(null)
    load(1)
    return () => { requestId.current++ }
  }, [load])

  const groups = useMemo(() => {
    const result = new Map()
    for (const item of data?.items || []) {
      const day = item.watched_at.slice(0, 10)
      if (!result.has(day)) result.set(day, [])
      result.get(day).push(item)
    }
    return Array.from(result.entries())
  }, [data])

  const filters = [
    ['all', t('common.all')],
    ['movie', typeLabels.movie],
    ['tv', typeLabels.tv],
    ['anime', typeLabels.anime],
  ]

  return <div className="page history-page">
    <div className="page-heading">
      <div>
        <span className="eyebrow"><HistoryIcon size={15} /> {t('history.eyebrow')}</span>
        <h1>{t('history.title')}</h1>
        <p>{t('history.description')}</p>
      </div>
      <div className="library-count"><Clock3 size={18} /><strong>{data?.total ?? '—'}</strong><span>{t('history.records')}</span></div>
    </div>

    <div className="filter-panel history-filters">
      <div className="filter-row"><span><Film size={16} /> {t('history.filter')}</span><div className="filter-chips">{filters.map(([value, label]) => <button className={type === value ? 'active' : ''} onClick={() => setType(value)} key={value}>{label}</button>)}</div></div>
      <div className="history-calendar-control" ref={calendarControlRef}>
        <button className="history-calendar-trigger" type="button" onClick={() => setCalendarOpen((open) => !open)} aria-label={t('history.dateAria')} title={t('history.dateAria')} aria-expanded={calendarOpen} aria-haspopup="dialog">
          <span /><span /><span /><span />
        </button>
        {calendarOpen && <HistoryCalendar selectedDate={selectedDate} type={type} locale={locale} t={t} onSelect={(date) => { setSelectedDate(date); setCalendarOpen(false) }} onClear={() => { setSelectedDate(''); setCalendarOpen(false) }} />}
      </div>
    </div>

    {selectedDate && <div className="history-selected-date"><span>{formatDate(selectedDate, { day: 'numeric', month: 'long', year: 'numeric' }, locale)}</span><button onClick={() => setSelectedDate('')} aria-label={t('history.clearDate')}>×</button></div>}
    {error ? <ErrorState message={error} retry={() => load(1)} /> : loading && !data ? <Loading rows={4} /> : data?.items.length ? <>
      <div className="history-timeline">{groups.map(([day, items]) => <section className="history-day" key={day}>
        <div className="history-date"><strong>{new Date(`${day}T12:00:00`).getDate()}</strong><div><span>{formatDate(day, { weekday: 'long' }, locale)}</span><small>{formatDate(day, { month: 'long', year: 'numeric' }, locale)}</small></div></div>
        <div className="history-list">{items.map((item) => <HistoryEntry item={item} locale={locale} t={t} typeLabel={typeLabels[item.media_type]} key={item.id} />)}</div>
      </section>)}</div>
      {data.has_more && <div className="load-more-wrap"><button className="button secondary load-more-button" disabled={loadingMore} onClick={() => load(data.page + 1, true)}>{loadingMore ? t('history.loadingMore') : t('history.loadMore', { shown: data.items.length, total: data.total })}</button></div>}
    </> : <div className="empty-state large"><div className="empty-icon"><HistoryIcon /></div><h3>{t('history.empty')}</h3><p>{selectedDate ? t('history.emptyDate', { date: formatDate(selectedDate, { day: 'numeric', month: 'long', year: 'numeric' }, locale) }) : t('history.emptyText')}</p></div>}
  </div>
}

function HistoryCalendar({ selectedDate, type, locale, t, onSelect, onClear }) {
  const initialDate = selectedDate ? new Date(`${selectedDate}T12:00:00`) : new Date()
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1))
  const [activityCounts, setActivityCounts] = useState({})
  const [activityLoading, setActivityLoading] = useState(true)
  const todayValue = toDateValue(new Date())
  const monthValue = toMonthValue(visibleMonth)

  useEffect(() => {
    let active = true
    setActivityLoading(true)
    const params = new URLSearchParams({ month: monthValue, type })
    getHistoryCalendar(`?${params}`)
      .then((result) => {
        if (active) setActivityCounts(Object.fromEntries(result.days.map((day) => [day.date, day.count])))
      })
      .catch(() => {
        if (active) setActivityCounts({})
      })
      .finally(() => {
        if (active) setActivityLoading(false)
      })
    return () => { active = false }
  }, [monthValue, type])

  const days = useMemo(() => {
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
    const gridStart = new Date(first)
    gridStart.setDate(first.getDate() - first.getDay())
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart)
      day.setDate(gridStart.getDate() + index)
      return day
    })
  }, [visibleMonth])
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const day = new Date(2024, 0, 7 + index)
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(day).slice(0, 2)
  }), [locale])

  const changeMonth = (amount) => setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))

  return <div className="history-calendar-popover" role="dialog" aria-label={t('history.dateAria')} aria-busy={activityLoading}>
    <div className="history-calendar-header">
      <strong>{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(visibleMonth)}</strong>
      <div>
        <button type="button" onClick={() => changeMonth(-1)} aria-label={t('history.previousMonth')}><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => changeMonth(1)} aria-label={t('history.nextMonth')}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className={`history-calendar-loading${activityLoading ? ' active' : ''}`} aria-hidden="true" />
    <div className="history-calendar-weekdays" aria-hidden="true">{weekdays.map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
    <div className="history-calendar-grid">{days.map((day) => {
      const value = toDateValue(day)
      const isOutsideMonth = day.getMonth() !== visibleMonth.getMonth()
      const activityCount = isOutsideMonth ? 0 : activityCounts[value] || 0
      const dateLabel = formatDate(value, { day: 'numeric', month: 'long', year: 'numeric' }, locale)
      return <button
        type="button"
        className={`${isOutsideMonth ? 'outside-month ' : ''}${activityCount ? 'has-activity ' : ''}${value === todayValue ? 'today ' : ''}${value === selectedDate ? 'selected' : ''}`}
        onClick={() => onSelect(value)}
        aria-label={activityCount ? t('history.dayActivity', { date: dateLabel, count: activityCount }) : dateLabel}
        aria-current={value === todayValue ? 'date' : undefined}
        aria-pressed={value === selectedDate}
        key={value}
      ><span className="history-calendar-day-number">{day.getDate()}</span>{activityCount > 0 && <span className="history-calendar-count" aria-hidden="true">{activityCount > 99 ? '99+' : activityCount}</span>}</button>
    })}</div>
    <div className="history-calendar-footer">
      <button type="button" onClick={onClear} disabled={!selectedDate}>{t('history.clear')}</button>
      <button type="button" onClick={() => onSelect(todayValue)}>{t('history.today')}</button>
    </div>
  </div>
}

function toDateValue(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toMonthValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function HistoryEntry({ item, locale, t, typeLabel }) {
  const watchedTime = item.watched_at.includes('T')
    ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(item.watched_at))
    : null
  return <Link className="history-entry" to={`/library/${item.media_id}`}>
    <Poster className="history-poster" src={item.poster_url} alt={item.title} />
    <div className="history-entry-copy">
      <div className="history-entry-kicker"><span className={`type-pill ${item.media_type}`}>{typeLabel}</span><span>{t(item.kind === 'movie' ? 'history.movieWatched' : 'history.episodeWatched')}</span></div>
      <h2>{item.title}</h2>
      <p>{item.kind === 'episode' ? t('history.episodeLabel', { season: item.season_number, episode: item.episode_number, name: item.episode_name }) : t('history.movieLabel')}</p>
      <div className="history-entry-meta">{watchedTime && <span><Clock3 size={14} /> {watchedTime}</span>}{item.rating != null && <span className="history-rating"><Star size={14} fill="currentColor" /> {t('history.rating', { rating: item.rating })}</span>}</div>
    </div>
    <ChevronRight className="history-chevron" size={20} />
  </Link>
}
