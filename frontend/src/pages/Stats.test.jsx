import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n'
import Stats from './Stats'

const stats = vi.hoisted(() => ({ minutes: 225 }))
vi.mock('../api', () => ({ api: async () => ({
  years: [
    { year: '2025', minutes: 150, episodes: 3, movies: 0 },
    { year: '2026', minutes: 75, episodes: 1, movies: 1 },
  ],
  total_minutes: stats.minutes, total_episodes: 4, total_movies: 1,
  genres: [], status_counts: {}, type_counts: {}, library_size: 0,
}) }))

it('compares years on the selected scale, including zero counts', async () => {
  localStorage.setItem('watchtrack-language', 'en')
  const { container } = render(<I18nProvider><Stats /></I18nProvider>)
  await screen.findByText('2 h 30 min')
  expect(screen.getByText('3 hours')).toBeInTheDocument()
  const widths = () => [...container.querySelectorAll('.annual-track div')].map(bar => bar.style.width)
  expect(widths()).toEqual(['100%', '50%'])
  fireEvent.click(screen.getByRole('button', { name: 'Movies' }))
  expect(widths()).toEqual(['0%', '100%'])
  expect(screen.getByLabelText('Highest value').parentElement).toHaveTextContent('2026')
})

it('shows elapsed years, months and days in Turkish', async () => {
  stats.minutes = (365 + 60 + 8) * 1440 + 15
  localStorage.setItem('watchtrack-language', 'tr')
  render(<I18nProvider><Stats /></I18nProvider>)
  expect(await screen.findByText('1 yıl')).toBeInTheDocument()
  expect(screen.getByText('2 ay')).toBeInTheDocument()
  expect(screen.getByText('8 gün')).toBeInTheDocument()
})
