import { describe, expect, it } from 'vitest'
import { resolveArtworkUrls } from './api'

describe('Server-side artwork URLs', () => {
  it('resolves nested artwork for a separately hosted production backend', () => {
    const input = { items: [{ poster_url: '/api/library/49/artwork/poster', backdrop_url: '/api/library/49/artwork/backdrop', title: '300', id: 49 }] }
    const output = resolveArtworkUrls(input, 'https://api.example.test/api/')
    expect(output.items[0].poster_url).toBe('https://api.example.test/api/library/49/artwork/poster')
    expect(output.items[0].backdrop_url).toBe('https://api.example.test/api/library/49/artwork/backdrop')
    expect(input.items[0].poster_url).toBe('/api/library/49/artwork/poster')
    expect(output.items[0].id).toBe(49)
  })

  it('keeps provider URLs and missing images unchanged without touching ordinary text', () => {
    const data = { poster_url: 'https://image.tmdb.org/t/p/w500/test.jpg', backdrop_url: null, overview: '/api/library/1/artwork/poster' }
    expect(resolveArtworkUrls(data)).toEqual(data)
    expect(resolveArtworkUrls({ poster_url: '/api/library/1/artwork/poster' })).toEqual({ poster_url: '/api/library/1/artwork/poster' })
  })
})
