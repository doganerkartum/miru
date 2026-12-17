import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addMedia, api, searchMedia } from '../api'
import { ToastProvider } from '../components/Toast'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import Discover from './Discover'

vi.mock('../api', () => ({ api: vi.fn(), searchMedia: vi.fn(), addMedia: vi.fn() }))

const result = {
  source: 'tmdb',
  external_id: 24428,
  media_type: 'movie',
  title: 'The Avengers',
  original_title: 'The Avengers',
  overview: 'Earth’s mightiest heroes assemble.',
  release_date: '2012-04-25',
  poster_url: '',
  vote_average: 7.7,
  in_library: false,
}

function renderDiscover() {
  return render(
    <I18nProvider>
      <BrowserRouter>
        <ToastProvider><Discover /></ToastProvider>
      </BrowserRouter>
    </I18nProvider>,
  )
}

describe('Discover page', () => {
  afterEach(cleanup)

  it('returns to the discovery hub from a quick search and random picks', async () => {
    window.history.replaceState({}, '', '/discover?q=Avengers')
    api.mockResolvedValue({ tmdb_configured: true, results: [result] })
    renderDiscover()
    for (const random of [false, true]) {
      if (random) fireEvent.click(screen.getByRole('button', { name: 'Filmler' }))
      await screen.findByRole('heading', { name: result.title })
      fireEvent.click(screen.getByRole('button', { name: 'Keşfet’e dön' }))
      expect(window.location.search).toBe('')
      expect(screen.getByRole('textbox')).toHaveValue('')
      expect(document.querySelector('.discovery-hub')).toBeInTheDocument()
    }
  })

  it('appends two more batches without repeating visible or saved titles', async () => {
    const batch = start => Array.from({ length: 20 }, (_, i) => ({
      ...result, external_id: start + i, title: 'Movie ' + (start + i),
    }))
    api.mockResolvedValueOnce({ tmdb_configured: true })
      .mockResolvedValueOnce({ results: batch(1), page: 6 })
      .mockResolvedValueOnce({ results: batch(20), page: 7 })
      .mockResolvedValueOnce({ results: [{ ...result, in_library: true }, ...batch(40)], page: 8 })
      .mockResolvedValueOnce({ results: batch(60), page: 9 })
    renderDiscover()
    fireEvent.click(screen.getByRole('button', { name: 'Filmler' }))
    const more = await screen.findByRole('button', { name: 'Daha fazla öneri yükle' })
    for (const size of [40, 60]) {
      fireEvent.click(more)
      await waitFor(() => expect(document.querySelectorAll('.discover-result-card')).toHaveLength(size))
      expect(document.querySelector('.discover-result-copy h2')).toHaveTextContent('Movie 1')
      expect(screen.getByRole('heading', { name: 'Movie ' + size })).toBeInTheDocument()
    }
    expect(api).toHaveBeenLastCalledWith('/search?random=1&type=movie&page=9', expect.anything())
    fireEvent.click(screen.getByRole('button', { name: 'En yukarı çık' }))
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    expect(document.querySelectorAll('.discover-result-card')).toHaveLength(60)
  })

  it('filters recommendations and searches, then resets the filters', async () => {
    api.mockResolvedValue({ tmdb_configured: true, results: [] })
    renderDiscover()
    fireEvent.click(screen.getByRole('button', { name: 'Filtreler' }))
    fireEvent.change(screen.getByLabelText('Tür'), { target: { value: 'action' } })
    fireEvent.change(screen.getByLabelText('Minimum puan'), { target: { value: '7' } })
    await waitFor(() => expect(api).toHaveBeenCalledWith('/search?random=1&type=all&genre=action&rating=7', expect.anything()))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Blade' } })
    await waitFor(() => expect(searchMedia).toHaveBeenCalledWith('Blade', 'all', expect.objectContaining({ filters: '&genre=action&rating=7' })))
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırla' }))
    await waitFor(() => expect(searchMedia).toHaveBeenLastCalledWith('Blade', 'all', expect.objectContaining({ filters: '' })))
    fireEvent.change(screen.getByLabelText('Yayın yılı'), { target: { value: '2021' } })
    fireEvent.change(screen.getByLabelText('Başlangıç yılı (dahil)'), { target: { value: '2018' } })
    expect(screen.getByLabelText('Yayın yılı')).toHaveValue('')
    await waitFor(() => expect(searchMedia).toHaveBeenLastCalledWith('Blade', 'all', expect.objectContaining({ filters: '&after=2017-12-31' })))
  })

  it('previews the cast and switches seasons without adding to the library', async () => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
    window.history.replaceState({}, '', '/discover?q=Dark')
    searchMedia.mockResolvedValue({ results: [{ ...result, title: 'Dark', media_type: 'tv' }] })
    api.mockImplementation(async path => {
      if (path === '/meta') return { tmdb_configured: true }
      if (path.includes('/seasons/')) return { episodes: [{ number: 1, name: path.endsWith('/1') ? 'Secrets' : 'Beginnings' }] }
      return { genres: ['Drama'], creators: [], cast: [{ name: 'Louis Hofmann', role: 'Jonas' }], seasons: [1, 2] }
    })
    renderDiscover()
    fireEvent.click(await screen.findByRole('button', { name: 'Dark detayları' }))
    expect(await screen.findByText('Jonas')).toBeInTheDocument()
    expect(await screen.findByText('1. Secrets')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Sezonlar ve bölümler' }), { target: { value: '2' } })
    expect(await screen.findByText('1. Beginnings')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(addMedia).not.toHaveBeenCalled()
  })

  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState({}, '', '/discover')
    api.mockReset().mockResolvedValue({ tmdb_configured: true })
    searchMedia.mockReset().mockResolvedValue({ results: [result], warnings: [] })
    addMedia.mockReset().mockResolvedValue({ id: 12 })
  })

  it('loads the quick-search query, including repeated navigation to the same URL', async () => {
    window.history.replaceState({}, '', '/discover?q=Dark')
    renderDiscover()
    const input = screen.getByRole('textbox', { name: 'Film, dizi veya anime ara' })
    expect(input).toHaveValue('Dark')
    await waitFor(() => expect(searchMedia).toHaveBeenCalledWith('Dark', 'all', expect.objectContaining({ signal: expect.any(AbortSignal) })))
    fireEvent.change(input, { target: { value: 'Changed locally' } })
    act(() => window.dispatchEvent(new Event('watchtrack:navigate')))
    expect(input).toHaveValue('Dark')
  })

  it('does not restore results from an older search after the field is cleared', async () => {
    let resolve
    searchMedia.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    renderDiscover()
    const input = screen.getByRole('textbox', { name: 'Film, dizi veya anime ara' })
    fireEvent.change(input, { target: { value: 'Avengers' } })
    await waitFor(() => expect(searchMedia).toHaveBeenCalled())
    fireEvent.change(input, { target: { value: '' } })
    expect(searchMedia.mock.calls[0][2].signal.aborted).toBe(true)
    await act(async () => resolve({ results: [result], warnings: [] }))
    expect(screen.queryByRole('heading', { name: 'The Avengers' })).not.toBeInTheDocument()
  })

  it('turns a franchise card into a filtered search', async () => {
    renderDiscover()

    fireEvent.click(screen.getByRole('button', { name: /Marvel Evreni/ }))

    await waitFor(() => expect(searchMedia).toHaveBeenCalledWith('Avengers', 'movie', expect.objectContaining({ signal: expect.any(AbortSignal) })))
    expect(await screen.findByRole('heading', { name: 'The Avengers' })).toBeInTheDocument()
    expect(screen.getByText('“Avengers” için bulunanlar')).toBeInTheDocument()
  })

  it('refills the same slot from the next page without repeating visible or saved titles', async () => {
    const other = { ...result, external_id: 2, title: 'Other' }
    const next = { ...result, external_id: 3, title: 'Next' }
    searchMedia.mockResolvedValueOnce({ results: [result, other] })
      .mockResolvedValueOnce({ results: [other, { ...result, external_id: 4, in_library: true }, next] })
    renderDiscover()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Avengers' } })
    await screen.findByRole('heading', { name: 'Other' })
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'completed' } })
    await screen.findByRole('heading', { name: 'Next' })
    expect(searchMedia).toHaveBeenLastCalledWith('Avengers', 'all', expect.objectContaining({ filters: '&page=2' }))
    expect(screen.getAllByRole('article').map(el => el.querySelector('h2').textContent)).toEqual(['Next', 'Other'])
  })

  it('adds a search result to the watchlist', async () => {
    renderDiscover()

    fireEvent.change(screen.getByRole('textbox', { name: 'Film, dizi veya anime ara' }), { target: { value: 'Avengers' } })
    expect(await screen.findByRole('heading', { name: 'The Avengers' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'İzleme listeme ekle' }))

    await waitFor(() => expect(addMedia).toHaveBeenCalledWith({
      source: 'tmdb',
      external_id: 24428,
      media_type: 'movie',
      status: 'watchlist',
    }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: result.title })).not.toBeInTheDocument())
  })

  it('hides existing titles in search and random picks', async () => {
    const data = { results: [result, { ...result, external_id: 22, title: 'Already saved', in_library: true }] }
    searchMedia.mockResolvedValue(data)
    api.mockResolvedValueOnce({ tmdb_configured: true }).mockResolvedValue(data)
    renderDiscover()
    fireEvent.click(screen.getByRole('button', { name: 'Filmler' }))
    expect(await screen.findByRole('heading', { name: result.title })).toBeInTheDocument()
    expect(screen.queryByText('Already saved')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Avengers' } })
    expect(await screen.findByRole('heading', { name: result.title })).toBeInTheDocument()
    expect(screen.queryByText('Already saved')).not.toBeInTheDocument()
  })

  it('distinguishes an outage from no matches and retries the anime tab', async () => {
    localStorage.setItem('watchtrack-language', 'en')
    api.mockResolvedValueOnce({ tmdb_configured: true })
      .mockResolvedValueOnce({ results: [], warnings: ['offline'] })
      .mockResolvedValueOnce({ results: [{ ...result, media_type: 'anime', title: 'Example' }], warnings: [] })
    renderDiscover()
    fireEvent.click(screen.getByRole('button', { name: 'Anime' }))
    const retry = await screen.findByRole('button', { name: /retry|try again/i })
    expect(screen.queryByText('No results found')).not.toBeInTheDocument()
    fireEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'Example' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('loads and refreshes random titles when a type is clicked without a query', async () => {
    api.mockImplementation((path) => Promise.resolve(path === '/meta' ? { tmdb_configured: true } : { results: [result], warnings: [] }))
    renderDiscover()
    const movies = screen.getByRole('button', { name: 'Filmler' })
    fireEvent.click(movies)
    expect(await screen.findByRole('heading', { name: 'The Avengers' })).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/search?random=1&type=movie', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(searchMedia).not.toHaveBeenCalled()
    fireEvent.click(movies)
    await waitFor(() => expect(api.mock.calls.filter(([path]) => path === '/search?random=1&type=movie')).toHaveLength(2))
  })
})
