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
export const getMedia = (id) => api(`/library/${id}`)
export const updateMedia = (id, body) => api(`/library/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
export const removeMedia = (id) => api(`/library/${id}`, { method: 'DELETE' })
export const updateEpisode = (id, body) => api(`/episodes/${id}/progress`, { method: 'PATCH', body: JSON.stringify(body) })
export const bulkEpisodes = (id, body) => api(`/library/${id}/episodes/bulk`, { method: 'POST', body: JSON.stringify(body) })
export const searchMedia = (query, type) => api(`/search?q=${encodeURIComponent(query)}&type=${type}`)
export const addMedia = (body) => api('/library', { method: 'POST', body: JSON.stringify(body) })
