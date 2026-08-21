import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { I18nProvider, useI18n } from './i18n'

function LanguageHarness() {
  const { language, t, toggleLanguage } = useI18n()
  return <button onClick={toggleLanguage}>{language}:{t('nav.home')}</button>
}

describe('I18nProvider', () => {
  beforeEach(() => localStorage.clear())

  it('switches to English and persists the preference', async () => {
    render(<I18nProvider><LanguageHarness /></I18nProvider>)
    expect(screen.getByRole('button')).toHaveTextContent('tr:Ana Sayfa')

    fireEvent.click(screen.getByRole('button'))

    expect(screen.getByRole('button')).toHaveTextContent('en:Home')
    await waitFor(() => expect(localStorage.getItem('watchtrack-language')).toBe('en'))
    expect(document.documentElement.lang).toBe('en')
  })
})
