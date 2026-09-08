import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { I18nProvider } from '../i18n'
import Poster from './Poster'

afterEach(cleanup)

it('recovers from a failed image when the source changes', () => {
  localStorage.clear()
  const { rerender } = render(<I18nProvider><Poster src="/broken.jpg" alt="Dark" /></I18nProvider>)
  fireEvent.error(screen.getByRole('img', { name: 'Dark' }))
  expect(screen.getByLabelText('Dark posteri yok')).toBeInTheDocument()
  rerender(<I18nProvider><Poster src="/working.jpg" alt="Dark" /></I18nProvider>)
  expect(screen.getByRole('img', { name: 'Dark' })).toHaveAttribute('src', '/working.jpg')
})
