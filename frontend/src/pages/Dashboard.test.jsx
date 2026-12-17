import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, updateEpisode, updateMedia } from '../api'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import { ToastProvider } from '../components/Toast'
import Dashboard from './Dashboard'

vi.mock('../api', () => ({ api: vi.fn(), updateEpisode: vi.fn(), updateMedia: vi.fn() }))
const title = { id: 1, title: 'Dark', media_type: 'tv', poster_url: '', total_episodes: 26, watched_episodes: 2, progress_percent: 8, watch: { status: 'watching' }, next_episode: { id: 9, season_number: 1, episode_number: 3, name: 'Past and Present' } }
const response = {
  current: [title],
  activity: { today: '2026-09-08', total: 3, streak: 2, days: [{ date: '2026-09-07', count: 2 }, { date: '2026-09-08', count: 1 }] },
  stats: { library_size: 4, total_episodes: 2, total_movies: 0, total_hours: 2.5, average_rating: 8 },
  upcoming: [],
  watchlist: [
    { id: 2, title: 'Short anime', media_type: 'anime', pick_runtime: 24, match_genre: 'Fantasy' },
    { id: 3, title: 'Long movie', media_type: 'movie', pick_runtime: 140 },
    { id: 4, title: 'Unknown show', media_type: 'tv', pick_runtime: null },
  ],
}
const renderHome = () => render(<I18nProvider><BrowserRouter><ToastProvider><Dashboard /></ToastProvider></BrowserRouter></I18nProvider>)

describe('Personal dashboard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    localStorage.clear()
    api.mockReset().mockResolvedValue(response)
    updateEpisode.mockReset().mockResolvedValue({})
    updateMedia.mockReset().mockResolvedValue({})
  })

  it('shows the poster inside each upcoming episode link', async () => {
    api.mockResolvedValue({ ...response, upcoming: [{ media_id: 8, title: 'Firefly Wedding',
      poster_url: '/poster.jpg', media_type: 'anime', air_date: '2026-12-18', season_number: 1, episode_number: 11 }] })
    renderHome()
    const link = await screen.findByRole('link', { name: /Firefly Wedding/ })
    expect(link).toHaveAttribute('href', '/library/8')
    expect(link.querySelector('img')).toHaveAttribute('src', '/poster.jpg')
  })

  it('renders real progress, activity deep links, and empty upcoming state', async () => {
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Kaldığın yerden.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '2026-09-08, kayıt: 1' })).toHaveAttribute('href', '/history?date=2026-09-08')
    expect(screen.getByText('2 günlük seri')).toBeInTheDocument()
    expect(screen.getByText(/Önümüzdeki 45 gün için bilinen/)).toBeInTheDocument()
  })

  it('marks the featured next episode once and refreshes progress', async () => {
    let resolve
    updateEpisode.mockImplementation(() => new Promise((done) => { resolve = done }))
    renderHome()
    const button = await screen.findByRole('button', { name: 'Bölümü izledim' })
    fireEvent.click(button); fireEvent.click(button)
    expect(screen.queryByRole('button', { name: 'Şimdi kaldır' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Geri al' })).not.toBeInTheDocument()
    await waitFor(() => expect(updateEpisode).toHaveBeenCalledExactlyOnceWith(9, { watched: true }))
    expect(button).toBeDisabled()
    expect(screen.getByRole('button', { name: /Dark: S1 B3/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Dark favorilere/ })).toBeDisabled()
    resolve({})
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2))
  })

  it('filters watchlist by per-episode runtime and type without inventing unknown runtimes', async () => {
    renderHome()
    await screen.findByRole('heading', { name: 'Short anime' })
    fireEvent.click(screen.getByRole('button', { name: '≤ 30 dk' }))
    expect(screen.queryByRole('heading', { name: 'Long movie' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Unknown show' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Tür' }), { target: { value: 'movie' } })
    expect(screen.getByText(/Bu süre ve türe uygun/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Süre fark etmez' }))
    expect(screen.getByRole('heading', { name: 'Long movie' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Short anime' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Long movie izlemeye başla' }))
    await waitFor(() => expect(updateMedia).toHaveBeenCalledWith(3, { status: 'watching' }))
  })

  it('retains the dashboard if refreshing after a successful mutation fails', async () => {
    renderHome()
    const button = await screen.findByRole('button', { name: 'Bölümü izledim' })
    api.mockRejectedValueOnce(new Error('Offline'))
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline')
    expect(screen.getByRole('heading', { name: 'Kaldığın yerden.' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('supports English and an empty library', async () => {
    localStorage.setItem('watchtrack-language', 'en')
    api.mockResolvedValue({ ...response, current: [], watchlist: [] })
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Good stories stay with you.' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark episode watched' })).not.toBeInTheDocument()
  })

  it('offers a retry when the initial summary request fails', async () => {
    api.mockRejectedValueOnce(new Error('Connection unavailable'))
    renderHome()
    expect(await screen.findByText('Connection unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }))
    expect(await screen.findByRole('heading', { name: 'Kaldığın yerden.' })).toBeInTheDocument()
  })

  it('keeps the carousel paused while keyboard focus remains inside after the pointer leaves', async () => {
    api.mockResolvedValue({ ...response, current: [title, { ...title, id: 5, title: 'Another story' }] })
    renderHome()
    const spotlight = await screen.findByRole('region', { name: 'Öne çıkan izlemelerin' })
    vi.useFakeTimers()
    try {
      fireEvent.mouseEnter(spotlight)
      fireEvent.focus(within(spotlight).getByRole('button', { name: 'Bölümü izledim' }))
      fireEvent.mouseLeave(spotlight)
      act(() => vi.advanceTimersByTime(11000))
      expect(within(spotlight).getByRole('heading', { name: 'Dark' })).toBeInTheDocument()
      fireEvent.blur(spotlight, { relatedTarget: document.body })
      act(() => vi.advanceTimersByTime(10000))
      expect(within(spotlight).getByRole('heading', { name: 'Another story' })).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })
})
