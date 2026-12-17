import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getHistory, getHistoryCalendar } from '../api'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import History from './History'

vi.mock('../api', () => ({ getHistory: vi.fn(), getHistoryCalendar: vi.fn() }))

const response = {
  items: [{
    id: 'episode-1',
    kind: 'episode',
    media_id: 7,
    media_type: 'tv',
    title: 'Dark',
    poster_url: '',
    watched_at: '2026-08-24T18:30:00+00:00',
    rating: 9,
    season_number: 1,
    episode_number: 5,
    episode_name: 'Gerçekler',
  }],
  total: 1,
  page: 1,
  per_page: 40,
  has_more: false,
}

describe('History page', () => {
  afterEach(cleanup)

  it('expands one series card to reveal its episodes and ratings', async () => {
    const episode = response.items[0]
    getHistory.mockResolvedValue({ ...response, total: 2, items: [{ ...episode, episodes: [
      episode, { ...episode, id: 'episode-2', episode_number: 4, episode_name: 'Geçmiş', rating: null },
    ] }] })
    render(<I18nProvider><BrowserRouter><History /></BrowserRouter></I18nProvider>)
    const toggle = await screen.findByRole('button', { name: /Dark.*2 bölüm izlendi/ })
    expect(screen.queryByText(/Gerçekler/)).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByText('S1 · B5 — Gerçekler')).toBeInTheDocument()
    expect(screen.getByText('S1 · B4 — Geçmiş')).toBeInTheDocument()
    expect(screen.getByText('9 / 10')).toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/Gerçekler/)).not.toBeInTheDocument()
  })
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState({}, '', '/history')
    getHistory.mockReset().mockResolvedValue(response)
    const today = new Date()
    const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    getHistoryCalendar.mockReset().mockResolvedValue({ month: todayValue.slice(0, 7), days: [{ date: todayValue, count: 3 }], total: 3 })
  })

  it('opens a dashboard day deep link and clears it in the URL', async () => {
    window.history.replaceState({}, '', '/history?date=2026-08-24')
    render(<I18nProvider><BrowserRouter><History /></BrowserRouter></I18nProvider>)
    await waitFor(() => expect(getHistory).toHaveBeenCalledWith(expect.stringContaining('date=2026-08-24')))
    fireEvent.click(screen.getByRole('button', { name: 'Tarih filtresini temizle' }))
    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.not.stringContaining('date=')))
    expect(window.location.search).toBe('')
  })

  it('ignores invalid calendar dates in deep links', async () => {
    window.history.replaceState({}, '', '/history?date=2026-02-31')
    render(<I18nProvider><BrowserRouter><History /></BrowserRouter></I18nProvider>)
    await waitFor(() => expect(getHistory).toHaveBeenCalledWith(expect.not.stringContaining('date=')))
  })

  it('renders watch events and requests the selected media filter', async () => {
    render(<I18nProvider><BrowserRouter><History /></BrowserRouter></I18nProvider>)

    expect(await screen.findByRole('heading', { name: 'Dark' })).toBeInTheDocument()
    expect(screen.getByText('S1 · B5 — Gerçekler')).toBeInTheDocument()
    expect(screen.getByText('9 / 10')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Film' }))

    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.stringContaining('type=movie')))

    fireEvent.click(screen.getByRole('button', { name: 'Tarih seç' }))
    expect(screen.getByRole('dialog', { name: 'Tarih seç' })).toBeInTheDocument()
    const todayLabel = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
    expect(await screen.findByRole('button', { name: `${todayLabel}, kayıt: 3` })).toBeInTheDocument()
    await waitFor(() => expect(getHistoryCalendar).toHaveBeenCalledWith(expect.stringMatching(/month=\d{4}-\d{2}/)))
    expect(getHistoryCalendar).toHaveBeenLastCalledWith(expect.stringContaining('type=movie'))
    fireEvent.click(screen.getByRole('button', { name: 'Bugün' }))

    const today = new Date()
    const selectedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.stringContaining(`date=${selectedDate}`)))
  })
})
