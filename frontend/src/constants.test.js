import { describe, expect, it } from 'vitest'
import { formatDate, formatDuration, STATUS_LABELS, STATUS_LABELS_EN } from './constants'

describe('format helpers', () => {
  it('formats duration in Turkish units', () => {
    expect(formatDuration(166)).toBe('2 sa 46 dk')
    expect(formatDuration(24)).toBe('24 dk')
  })

  it('formats duration in English units', () => {
    expect(formatDuration(166, 'en')).toBe('2 h 46 min')
    expect(formatDuration(24, 'en')).toBe('24 min')
  })

  it('contains every supported watch state', () => {
    expect(Object.keys(STATUS_LABELS)).toEqual(['watching', 'watchlist', 'completed', 'dropped', 'rewatching'])
    expect(STATUS_LABELS_EN.completed).toBe('Completed')
  })

  it('formats ISO dates', () => {
    expect(formatDate('2026-08-03')).toContain('2026')
    expect(formatDate('2026-08-03', undefined, 'en-US')).toContain('2026')
  })
})
