import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n'
import { ToastProvider, useToast } from './Toast'

function Action({ commit }) {
  const toast = useToast()
  return <button onClick={async () => { if (await toast.defer('Test')) commit() }}>Start</button>
}
afterEach(() => { cleanup(); vi.useRealTimers() })
function setup() {
  localStorage.clear()
  const commit = vi.fn()
  const result = render(<I18nProvider><ToastProvider><Action commit={commit} /></ToastProvider></I18nProvider>)
  fireEvent.click(screen.getByText('Start'))
  return { ...result, commit }
}
it('counts down and applies immediately only once', async () => {
  vi.useFakeTimers()
  const { commit } = setup()
  expect(screen.getByText('8')).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  expect(screen.getByText('5')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Şimdi kaldır'))
  await act(async () => { await vi.advanceTimersByTimeAsync(9000) })
  expect(commit).toHaveBeenCalledTimes(1)
})
it('cancels without changing data', async () => {
  vi.useFakeTimers()
  const { commit } = setup()
  fireEvent.click(screen.getByText('Geri al'))
  await act(async () => { await vi.advanceTimersByTimeAsync(9000) })
  expect(commit).not.toHaveBeenCalled()
})
it('commits once when the grace period expires', async () => {
  vi.useFakeTimers()
  const { commit } = setup()
  await act(async () => { await vi.advanceTimersByTimeAsync(8000) })
  expect(commit).toHaveBeenCalledTimes(1)
})
it('cancels pending actions when the app unmounts', async () => {
  vi.useFakeTimers()
  const { commit, unmount } = setup()
  unmount()
  await act(async () => { await vi.advanceTimersByTimeAsync(9000) })
  expect(commit).not.toHaveBeenCalled()
})
