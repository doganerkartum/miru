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
    await waitFor(() => expect(searchMedia).toHaveBeenCalledWith('Dark', 'all'))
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
    await act(async () => resolve({ results: [result], warnings: [] }))
    expect(screen.queryByRole('heading', { name: 'The Avengers' })).not.toBeInTheDocument()
  })

  it('turns a franchise card into a filtered search', async () => {
    renderDiscover()

    fireEvent.click(screen.getByRole('button', { name: /Marvel Evreni/ }))

    await waitFor(() => expect(searchMedia).toHaveBeenCalledWith('Avengers', 'movie'))
    expect(await screen.findByRole('heading', { name: 'The Avengers' })).toBeInTheDocument()
    expect(screen.getByText('“Avengers” için bulunanlar')).toBeInTheDocument()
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
    expect(await screen.findByRole('link', { name: 'Arşivde' })).toHaveAttribute('href', '/library/12')
  })
})
