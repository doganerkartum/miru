import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLibrary, getRandomLibrary, removeMedia, updateMedia } from '../api'
import { ToastProvider } from '../components/Toast'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import Library from './Library'

vi.mock('../api', () => ({ getLibrary: vi.fn(), getRandomLibrary: vi.fn(), removeMedia: vi.fn(), updateMedia: vi.fn() }))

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
    removeMedia.mockReset().mockResolvedValue(null)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('removes a title without browser confirmation and refreshes the count', async () => {
    renderLibrary()
    const select = await screen.findByRole('combobox', { name: 'Dune durumunu değiştir' })
    getLibrary.mockResolvedValue({ ...library, items: [dark], total: 1 })
    fireEvent.change(select, { target: { value: '__remove__' } })
    expect(window.confirm).not.toHaveBeenCalled()
    expect(removeMedia).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Şimdi kaldır' }))
    await waitFor(() => expect(removeMedia).toHaveBeenCalledExactlyOnceWith(1))
    expect(updateMedia).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Dune' })).not.toBeInTheDocument())
    expect(await screen.findByText('1 yapım')).toBeInTheDocument()
  })

  it('keeps the title and restores the status when removal is cancelled', async () => {
    renderLibrary()
    const select = await screen.findByRole('combobox', { name: 'Dune durumunu değiştir' })
    fireEvent.change(select, { target: { value: '__remove__' } })
    fireEvent.click(screen.getByRole('button', { name: 'Geri al' }))
    await waitFor(() => expect(select).not.toBeDisabled())
    expect(select).toHaveValue('watchlist')
    expect(removeMedia).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Dune' })).toBeInTheDocument()
  })

  it('undoes a queued removal without deleting watch history', async () => {
    renderLibrary()
    const select = await screen.findByRole('combobox', { name: 'Dune durumunu değiştir' })
    fireEvent.change(select, { target: { value: '__remove__' } })
    fireEvent.click(screen.getByRole('button', { name: 'Geri al' }))
    await waitFor(() => expect(select).not.toBeDisabled())
    expect(removeMedia).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Dune' })).toBeInTheDocument()
  })

  it('keeps a title on server failure and permits retry', async () => {
    removeMedia.mockRejectedValueOnce(new Error('Removal failed'))
    renderLibrary()
    const select = await screen.findByRole('combobox', { name: 'Dune durumunu değiştir' })
    fireEvent.change(select, { target: { value: '__remove__' } })
    fireEvent.click(screen.getByRole('button', { name: 'Şimdi kaldır' }))
    expect(await screen.findByText('Removal failed')).toBeInTheDocument()
    expect(select).toHaveValue('watchlist')
    expect(select).not.toBeDisabled()
    expect(screen.getByRole('heading', { name: 'Dune' })).toBeInTheDocument()
  })

  it('offers removal in English on the currently watching page', async () => {
    localStorage.setItem('watchtrack-language', 'en')
    window.history.replaceState({}, '', '/library/current')
    renderLibrary()
    await screen.findByRole('combobox', { name: 'Change status for Dark' })
    expect(screen.getAllByRole('option', { name: 'Remove from library' })).toHaveLength(2)
  })

  it('shares library year filters with the random picker', async () => {
    renderLibrary()
    fireEvent.click(screen.getByRole('button', { name: 'Filtreler' }))
    fireEvent.change(screen.getByLabelText('Başlangıç yılı (dahil)'), { target: { value: '2018' } })
    await waitFor(() => expect(getLibrary).toHaveBeenLastCalledWith(expect.stringContaining('since=2018')))
    fireEvent.click(screen.getByRole('button', { name: 'Ne izlesem?' }))
    await waitFor(() => expect(getRandomLibrary).toHaveBeenCalledWith('?status=watchlist&since=2018'))
  })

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
