import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { I18nProvider } from '../i18n'
import AppearanceSettings from './AppearanceSettings'

beforeEach(() => localStorage.clear())
afterEach(cleanup)
const view = (theme = 'dark') => <I18nProvider><AppearanceSettings theme={theme} /></I18nProvider>

it('applies a preset, persists it, and restores defaults', () => {
  const { unmount } = render(view())
  fireEvent.click(screen.getByText('Görünüm'))
  fireEvent.click(screen.getByRole('button', { name: 'Lavanta' }))
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe('#b2a1e8')
  unmount()
  render(view())
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe('#b2a1e8')
  fireEvent.click(screen.getByText('Görünüm'))
  fireEvent.click(screen.getByRole('button', { name: 'Varsayılana dön' }))
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe('')
})

it('keeps text colors separate for dark and light mode', () => {
  const { rerender } = render(view())
  fireEvent.change(screen.getByLabelText('Yazı rengi'), { target: { value: '#dddddd' } })
  expect(document.documentElement.style.getPropertyValue('--color-ink')).toBe('#dddddd')
  rerender(view('light'))
  expect(document.documentElement.style.getPropertyValue('--color-ink')).toBe('')
  fireEvent.change(screen.getByLabelText('Yazı rengi'), { target: { value: '#222222' } })
  rerender(view())
  expect(document.documentElement.style.getPropertyValue('--color-ink')).toBe('#dddddd')
})

it('ignores malformed stored settings', () => {
  localStorage.setItem('watchtrack-appearance', '{broken')
  render(view())
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe('')
})

it('saves and restores LED, card size, and spoiler settings together', () => {
  render(view())
  fireEvent.click(screen.getByText('Görünüm'))
  fireEvent.change(screen.getByLabelText('LED yoğunluğu'), { target: { value: 'off' } })
  fireEvent.change(screen.getByLabelText('Kart boyutu'), { target: { value: 'comfortable' } })
  fireEvent.click(screen.getByLabelText('Spoiler koruması'))
  fireEvent.click(screen.getByText('Görünümümü kaydet'))
  fireEvent.click(screen.getByText('Varsayılana dön'))
  expect(document.documentElement.dataset.led).toBe('soft')
  fireEvent.click(screen.getByText('Kayıtlı görünümü uygula'))
  expect(document.documentElement.dataset.led).toBe('off')
  expect(document.documentElement.dataset.cards).toBe('comfortable')
  expect(document.documentElement.dataset.spoilers).toBe('hidden')
})
