import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    api.mockReset().mockResolvedValue({ tmdb_configured: true })
    searchMedia.mockReset().mockResolvedValue({ results: [result], warnings: [] })
    addMedia.mockReset().mockResolvedValue({ id: 12 })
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
