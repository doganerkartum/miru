import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n'
import RatingPicker from './RatingPicker'

afterEach(cleanup)

it('selects a rating and clears it explicitly', () => {
  localStorage.clear()
  const onChange = vi.fn()
  render(<I18nProvider><RatingPicker value={7} onChange={onChange} /></I18nProvider>)
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '9' } })
  expect(onChange).toHaveBeenCalledWith(9)
  fireEvent.click(screen.getByRole('button', { name: 'Puanı sil' }))
  expect(onChange).toHaveBeenCalledWith(null)
})

it('preserves existing decimal scores and disables changes while saving', () => {
  render(<I18nProvider><RatingPicker value={7.5} disabled onChange={vi.fn()} /></I18nProvider>)
  expect(screen.getByRole('combobox')).toHaveValue('7.5')
  expect(screen.getByRole('combobox')).toBeDisabled()
  expect(screen.getByRole('button')).toBeDisabled()
})

it('disables clear when there is no score', () => {
  render(<I18nProvider><RatingPicker value={null} onChange={vi.fn()} /></I18nProvider>)
  expect(screen.getByRole('combobox')).toHaveValue('')
  expect(screen.getByRole('button')).toBeDisabled()
})
