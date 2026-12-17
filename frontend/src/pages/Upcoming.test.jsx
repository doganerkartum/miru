import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { BrowserRouter, useLocation } from '../router'
import { I18nProvider } from '../i18n'
import { api, getMedia } from '../api'
import Upcoming from './Upcoming'
import MediaDetail from './MediaDetail'

vi.mock('../api', () => ({ api: vi.fn(), getMedia: vi.fn() }))
vi.mock('../components/ExpandableOverview', () => ({ default: () => null }))

function Routes() {
  return useLocation().pathname === '/upcoming' ? <Upcoming /> : <MediaDetail />
}

it('filters by day and restores the range and day after visiting a watchlist title', async () => {
  localStorage.clear()
  history.replaceState({}, '', '/upcoming')
  const today = new Date().toLocaleDateString('sv-SE')
  const item = { media_id: 407, media_type: 'tv', poster_url: '/poster.jpg', season_number: 1, episode_number: 12, title: 'Overgeared', air_date: today }
  api.mockResolvedValue({ items: [item] })
  getMedia.mockResolvedValue({ ...item, id: 407, watch: { status: 'watchlist' }, genres: [], seasons: [] })
  const { container } = render(<I18nProvider><BrowserRouter><Routes /></BrowserRouter></I18nProvider>)
  await screen.findByText('Overgeared')
  expect(api).toHaveBeenLastCalledWith(expect.stringMatching(/days=18[0-6]&live=1/), expect.anything())
  expect(container.querySelector('.calendar-strip button:first-child')).toHaveAccessibleName(/Pazartesi/)
  expect(container.querySelector('.calendar-strip button:last-child')).toHaveAccessibleName(/Pazar$/)
  fireEvent.click(screen.getByLabelText('Sonraki hafta'))
  expect(api).toHaveBeenLastCalledWith(expect.stringMatching(/start=.*&days=6/), expect.anything())
  fireEvent.click(screen.getByLabelText('Önceki hafta'))
  await screen.findByText('Overgeared')
  const days = container.querySelectorAll('.calendar-strip button')
  fireEvent.click([...days].find(day => !day.hasAttribute('aria-current')))
  expect(screen.queryByText('Overgeared')).toBeNull()
  fireEvent.click(screen.getByLabelText('Yayın takvimini aç'))
  const release = await screen.findByRole('button', { name: /1 bölüm/ })
  expect(release.querySelector('.release-dot')).toBeInTheDocument()
  fireEvent.click(release)
  fireEvent.click(screen.getByText('Overgeared'))
  fireEvent.click(await screen.findByText('Geri dön'))
  await screen.findByLabelText('Sonraki hafta')
  expect(location.pathname).toBe('/upcoming')
  const params = new URLSearchParams(location.search)
  expect(new Date(params.get('start') + 'T12:00:00').getDay()).toBe(1)
  expect(params.get('date')).toBe(today)
  expect(container.querySelector('.calendar-strip button[aria-current]')).toHaveAttribute('aria-pressed', 'true')
})
