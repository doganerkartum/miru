import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { getHistoryCalendar, api } from '../api'
import { formatDate } from '../constants'
import CalendarSlide from './CalendarSlide'

export default function ActivityCalendar({ upcoming = false, revision, initialDay, selectedDate, type, locale, t, onSelect, onClear }) {
  const initialDate = initialDay || selectedDate ? new Date(`${initialDay || selectedDate}T12:00:00`) : new Date()
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1))
  const [activityCounts, setActivityCounts] = useState({})
  const [activityLoading, setActivityLoading] = useState(true)
  const todayValue = toDateValue(new Date())
  const monthValue = toMonthValue(visibleMonth)

  useEffect(() => {
    let active = true
    setActivityLoading(true)
    const params = new URLSearchParams({ month: monthValue, type })
    const request = upcoming
      ? api(`/upcoming?start=${monthValue}-01&days=30`).then(({ items }) => {
          const counts = {}
          for (const item of items) counts[item.air_date] = (counts[item.air_date] || 0) + 1
          return { days: Object.entries(counts).map(([date, count]) => ({ date, count })) }
        })
      : getHistoryCalendar(`?${params}`)
    request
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
  }, [monthValue, type, upcoming, revision])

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

  return <div className="history-calendar-popover" role="dialog" aria-label={t(upcoming ? 'upcoming.calendar' : 'history.dateAria')} aria-busy={activityLoading}>
    <div className="history-calendar-header">
      <strong>{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(visibleMonth)}</strong>
      <div>
        <button type="button" onClick={() => changeMonth(-1)} aria-label={t('history.previousMonth')}><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => changeMonth(1)} aria-label={t('history.nextMonth')}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className={`history-calendar-loading${activityLoading ? ' active' : ''}`} aria-hidden="true" />
    <div className="history-calendar-weekdays" aria-hidden="true">{weekdays.map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
    <CalendarSlide period={monthValue}>
    <div className="history-calendar-grid">{days.map((day) => {
      const value = toDateValue(day)
      const isOutsideMonth = day.getMonth() !== visibleMonth.getMonth()
      const activityCount = isOutsideMonth ? 0 : activityCounts[value] || 0
      const dateLabel = formatDate(value, { day: 'numeric', month: 'long', year: 'numeric' }, locale)
      return <button
        type="button"
        className={`${isOutsideMonth ? 'outside-month ' : ''}${activityCount ? 'has-activity ' : ''}${value === todayValue ? 'today ' : ''}${value === selectedDate ? 'selected' : ''}`}
        onClick={() => onSelect(value)}
        aria-label={activityCount ? upcoming ? dateLabel + ' · ' + t('upcoming.count', { count: activityCount }) : t('history.dayActivity', { date: dateLabel, count: activityCount }) : dateLabel}
        aria-current={value === todayValue ? 'date' : undefined}
        aria-pressed={value === selectedDate}
        key={value}
      ><span className="history-calendar-day-number">{day.getDate()}</span>{activityCount > 0 && upcoming && <i className="release-dot" aria-hidden="true" />}{activityCount > 0 && !upcoming && <span className="history-calendar-count" aria-hidden="true">{activityCount > 99 ? '99+' : activityCount}</span>}</button>
    })}</div>
    </CalendarSlide>
    <div className="history-calendar-footer">
      {upcoming ? <span className="release-legend">{t('upcoming.releaseDay')}</span> : <button type="button" onClick={onClear} disabled={!selectedDate}>{t('history.clear')}</button>}
      <button type="button" onClick={() => onSelect(todayValue)}>{t('history.today')}</button>
    </div>
  </div>
}

export function toDateValue(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toMonthValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}
