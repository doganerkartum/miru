const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export function resolveArtworkUrls(data, base = API_BASE) {
  if (Array.isArray(data)) return data.map((item) => resolveArtworkUrls(item, base))
  if (!data || typeof data !== 'object') return data
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key,
    ['poster_url', 'backdrop_url'].includes(key) && typeof value === 'string' && /^\/api\/library\/\d+\/artwork\/(poster|backdrop)$/.test(value)
      ? `${base.replace(/\/$/, '')}${value.slice(4)}`
      : resolveArtworkUrls(value, base),
  ]))
}

export async function api(path, options = {}) {
  const language = localStorage.getItem('watchtrack-language') === 'en' ? 'en' : 'tr'
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'Accept-Language': language, ...options.headers },
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || (language === 'en' ? 'Request failed.' : 'İstek tamamlanamadı.'))
  return resolveArtworkUrls(data)
}

export const getLibrary = (params = '') => api(`/library${params}`)
export const getRandomLibrary = (params = '') => api(`/library/random${params}`)
export const getHistory = (params = '') => api(`/history${params}`)
export const getHistoryCalendar = (params = '') => api(`/history/calendar${params}`)
const syncRequests = new Map()
export function syncEpisodes(id) {
  const key = String(id)
  if (!syncRequests.has(key)) {
    syncRequests.set(key, api(`/library/${key}/sync-episodes`, { method: 'POST' })
      .catch(() => null)
      .finally(() => syncRequests.delete(key)))
  }
  return syncRequests.get(key)
}

export async function getMedia(id) {
  const data = await api(`/library/${id}`)
  if (data.media_type === 'movie') return data
  const count = data.seasons.reduce((sum, season) => sum + season.episodes.length, 0)
  const regular = data.seasons.filter(season => season.season_number > 0)
  if (!count || count < data.total_episodes || regular.length < data.total_seasons || regular.some(s => !s.episodes.length)) {
    const result = await syncEpisodes(id)
    if (result?.added) return api(`/library/${id}`)
  }
  return data
}
export const updateMedia = (id, body) => api(`/library/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
export const removeMedia = (id) => api(`/library/${id}`, { method: 'DELETE' })
export const updateEpisode = (id, body) => api(`/episodes/${id}/progress`, { method: 'PATCH', body: JSON.stringify(body) })
export const bulkEpisodes = (id, body) => api(`/library/${id}/episodes/bulk`, { method: 'POST', body: JSON.stringify(body) })
export const searchMedia = (query, type, { filters = '', ...options } = {}) => api(`/search?q=${encodeURIComponent(query)}&type=${type}${filters}`, options)
export const addMedia = (body) => api('/library', { method: 'POST', body: JSON.stringify(body) })
