import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import DiscoverBackdrop from './DiscoverBackdrop'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('rotates every four seconds independently of results and switches pools on tab change', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.stubGlobal('Image', class { set src(value) { this.onload() } })
  const { container, rerender, unmount } = render(<DiscoverBackdrop type="all" results={[]} />)
  const current = () => container.querySelector('img:last-child').src
  const first = current()
  act(() => vi.advanceTimersByTime(3000))
  rerender(<DiscoverBackdrop type="all" results={[{ backdrop_url: '/sample.jpg' }]} />)
  act(() => vi.advanceTimersByTime(999))
  expect(current()).toBe(first)
  act(() => vi.advanceTimersByTime(1))
  expect(current()).not.toBe(first)
  rerender(<DiscoverBackdrop type="anime" results={[]} />)
  expect(current()).toContain('rBOnrVlck7BIlGeWVlzYiZeg4l2')
  act(() => vi.advanceTimersByTime(4000))
  expect(current()).toContain('v38qp4bySLTXYu3MF8r5GD51FN3')
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
