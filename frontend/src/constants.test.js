import { describe, expect, it } from 'vitest'
import { formatDate, formatDuration, STATUS_LABELS } from './constants'

describe('format helpers', () => {
  it('formats duration in Turkish units', () => {
    expect(formatDuration(166)).toBe('2 sa 46 dk')
    expect(formatDuration(24)).toBe('24 dk')
  })

  it('contains every supported watch state', () => {
    expect(Object.keys(STATUS_LABELS)).toEqual(['watching', 'watchlist', 'completed', 'dropped', 'rewatching'])
  })

  it('formats ISO dates', () => {
    expect(formatDate('2026-08-03')).toContain('2026')
  })
})

