import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import MediaCard from './MediaCard'

const item = {
  id: 1,
  media_type: 'tv',
  title: 'Dark',
  release_date: '2017-12-01',
  poster_url: '',
  watched_episodes: 4,
  total_episodes: 12,
  progress_percent: 33,
  watch: { status: 'watching', rating: null, is_favorite: false },
  next_episode: { id: 15, season_number: 1, episode_number: 5, name: 'Gerçekler' },
}

describe('MediaCard next episode action', () => {
  it('exposes the full title on hover without changing the details link', () => {
    const title = 'I Was Reincarnated as the 7th Prince so I Can Take My Time Perfecting My Magical Ability'
    render(<I18nProvider><BrowserRouter><MediaCard item={{ ...item, title }} /></BrowserRouter></I18nProvider>)

    const titleLink = screen.getByRole('link', { name: title })
    expect(titleLink).toHaveAttribute('title', title)
    expect(titleLink).toHaveAttribute('href', '/library/1')
    expect(titleLink).toHaveTextContent(title)
  })

  it('marks the next episode with one click', async () => {
    const onWatchNext = vi.fn().mockResolvedValue(undefined)
    render(<I18nProvider><BrowserRouter><MediaCard item={item} onWatchNext={onWatchNext} /></BrowserRouter></I18nProvider>)

    fireEvent.click(screen.getByRole('button', { name: /S1 B5 bölümünü izlendi işaretle/ }))

    await waitFor(() => expect(onWatchNext).toHaveBeenCalledOnce())
    expect(onWatchNext).toHaveBeenCalledWith(item)
  })

  it('adds the title to favorites from the star button', async () => {
    const onFavorite = vi.fn().mockResolvedValue(undefined)
    render(<I18nProvider><BrowserRouter><MediaCard item={item} onFavorite={onFavorite} /></BrowserRouter></I18nProvider>)

    fireEvent.click(screen.getByRole('button', { name: /Dark favorilere eklensin/ }))

    await waitFor(() => expect(onFavorite).toHaveBeenCalledOnce())
    expect(onFavorite).toHaveBeenCalledWith(item, true)
  })
})
