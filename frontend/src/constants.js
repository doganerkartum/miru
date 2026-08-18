export const STATUS_LABELS = {
  watching: 'İzleniyor',
  watchlist: 'İzlenecek',
  completed: 'Tamamlandı',
  dropped: 'Yarım Bırakıldı',
  rewatching: 'Tekrar İzleniyor',
}

export const TYPE_LABELS = { movie: 'Film', tv: 'Dizi', anime: 'Anime' }

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS)

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return 'Tarih yok'
  return new Intl.DateTimeFormat('tr-TR', options).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

export function formatDuration(minutes = 0) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} dk`
  return rest ? `${hours} sa ${rest} dk` : `${hours} sa`
}

