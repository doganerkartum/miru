import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLibrary, getRandomLibrary, updateMedia } from '../api'
import { ToastProvider } from '../components/Toast'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import Library from './Library'

vi.mock('../api', () => ({ getLibrary: vi.fn(), getRandomLibrary: vi.fn(), updateMedia: vi.fn() }))

const makeItem = (id, title, mediaType = 'movie') => ({
  id,
  source: 'tmdb',
  external_id: id * 100,
  media_type: mediaType,
  title,
  original_title: title,
  overview: `${title} için kısa açıklama.`,
  poster_url: '',
  backdrop_url: '',
  release_date: '2024-01-01',
  genres: ['Drama'],
  vote_average: 8.2,
  total_episodes: mediaType === 'movie' ? 0 : 10,
  watched_episodes: 0,
  progress_percent: 0,
  watch: { status: 'watchlist', is_favorite: false, rating: null },
})

const dune = makeItem(1, 'Dune')
const dark = makeItem(2, 'Dark', 'tv')
const library = { items: [dark, dune], total: 2, page: 1, per_page: 48, has_more: false }

function renderLibrary() {
  return render(
    <I18nProvider>
      <BrowserRouter>
        <ToastProvider><Library /></ToastProvider>
      </BrowserRouter>
    </I18nProvider>,
  )
}

describe('Watchlist random picker', () => {
  beforeEach(() => {
    localStorage.clear()
    window.scrollTo = vi.fn()
    window.history.replaceState({}, '', '/library/watchlist')
    getLibrary.mockReset().mockResolvedValue(library)
    getRandomLibrary.mockReset().mockResolvedValueOnce(dune).mockResolvedValueOnce(dark)
    updateMedia.mockReset().mockResolvedValue({})
  })

  afterEach(cleanup)

  it('picks from the active type filter and can reroll without repeating', async () => {
    renderLibrary()

    expect(await screen.findByRole('heading', { name: 'İzlenecekler' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Film' }))
    await waitFor(() => expect(getLibrary).toHaveBeenLastCalledWith(expect.stringContaining('type=movie')))

    fireEvent.click(screen.getByRole('button', { name: 'Ne izlesem?' }))
    await waitFor(() => expect(getRandomLibrary).toHaveBeenCalledWith('?status=watchlist&type=movie'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Dune')
    expect(screen.getByRole('link', { name: /Detaya git/ })).toHaveAttribute('href', '/library/1')

    fireEvent.click(screen.getByRole('button', { name: 'Başka seç' }))
    await waitFor(() => expect(getRandomLibrary).toHaveBeenLastCalledWith('?status=watchlist&type=movie&exclude_id=1'))
    expect(await screen.findByRole('heading', { name: 'Dark', level: 2 })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
