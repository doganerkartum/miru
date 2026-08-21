export const STATUS_LABELS = {
  watching: 'İzleniyor',
  watchlist: 'İzlenecek',
  completed: 'Tamamlandı',
  dropped: 'Yarım Bırakıldı',
  rewatching: 'Tekrar İzleniyor',
}

export const TYPE_LABELS = { movie: 'Film', tv: 'Dizi', anime: 'Anime' }

export const STATUS_LABELS_EN = {
  watching: 'Watching',
  watchlist: 'Watchlist',
  completed: 'Completed',
  dropped: 'Dropped',
  rewatching: 'Rewatching',
}

export const TYPE_LABELS_EN = { movie: 'Movie', tv: 'TV Show', anime: 'Anime' }

export const STATUS_LABELS_BY_LANGUAGE = { tr: STATUS_LABELS, en: STATUS_LABELS_EN }
export const TYPE_LABELS_BY_LANGUAGE = { tr: TYPE_LABELS, en: TYPE_LABELS_EN }

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS)

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }, locale = 'tr-TR') {
  if (!value) return locale === 'en-US' ? 'No date' : 'Tarih yok'
  return new Intl.DateTimeFormat(locale, options).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

export function formatDuration(minutes = 0, language = 'tr') {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const hourUnit = language === 'en' ? 'h' : 'sa'
  const minuteUnit = language === 'en' ? 'min' : 'dk'
  if (!hours) return `${rest} ${minuteUnit}`
  return rest ? `${hours} ${hourUnit} ${rest} ${minuteUnit}` : `${hours} ${hourUnit}`
}
