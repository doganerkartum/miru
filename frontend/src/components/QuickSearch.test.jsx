import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api'
import { I18nProvider } from '../i18n'
import { BrowserRouter } from '../router'
import Layout from './Layout'

vi.mock('../api', () => ({ api: vi.fn() }))
const result = { id: 42, title: 'Dark', media_type: 'tv', poster_url: '', watch: { status: 'completed' } }
const renderSearch = () => render(<I18nProvider><BrowserRouter><Layout><h1>Page</h1></Layout></BrowserRouter></I18nProvider>)

describe('Global command search', () => {
  afterEach(cleanup)
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState({}, '', '/')
    api.mockReset().mockResolvedValue({ items: [result] })
  })

  it('keeps the wordmark without the personal-library subtitle in either language', () => {
    const { container } = renderSearch()
    expect(container.querySelector('.brand')).toHaveTextContent('WatchTrack')
    expect(container.querySelector('.brand small')).not.toBeInTheDocument()
    expect(screen.queryByText('kişisel arşiv')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Switch to English' }))
    expect(container.querySelector('.brand small')).not.toBeInTheDocument()
    expect(screen.queryByText('personal library')).not.toBeInTheDocument()
  })

  it('opens by Ctrl K, traps focus, closes by Escape, and restores focus', async () => {
    renderSearch()
    const trigger = screen.getAllByRole('button', { name: 'Hızlı arama' })[0]
    trigger.focus()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const input = screen.getByRole('combobox', { name: 'Arşivde hızlı arama' })
    expect(input).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('button', { name: 'kapat' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement, { key: 'Tab' })
    expect(input).toHaveFocus()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).toBe('')
    expect(trigger).toHaveFocus()
  })

  it('searches all statuses and opens the selected media with Enter', async () => {
    renderSearch()
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const input = screen.getByRole('combobox', { name: 'Arşivde hızlı arama' })
    fireEvent.change(input, { target: { value: 'Dark' } })
    expect(await screen.findByRole('option', { name: /Dark Dizi · Tamamlandı/ })).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/library?status=all&q=Dark&per_page=8', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(window.location.pathname).toBe('/library/42')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('supports arrow navigation and carries online searches into Discover', async () => {
    api.mockResolvedValue({ items: [] })
    renderSearch()
    fireEvent.click(screen.getAllByRole('button', { name: 'Hızlı arama' })[0])
    const input = screen.getByRole('combobox', { name: 'Arşivde hızlı arama' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: 'Güncel İzlenenler' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.change(input, { target: { value: 'One Piece' } })
    expect(await screen.findByText('Arşivinde bu isimde bir yapım yok.')).toBeInTheDocument()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(window.location.pathname).toBe('/discover')
    expect(new URLSearchParams(window.location.search).get('q')).toBe('One Piece')
  })

  it('ignores stale search responses and cancels requests on close', async () => {
    let resolveOld
    api.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
    renderSearch()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const input = screen.getByRole('combobox', { name: 'Arşivde hızlı arama' })
    fireEvent.change(input, { target: { value: 'Old' } })
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const oldSignal = api.mock.calls[0][1].signal
    fireEvent.change(input, { target: { value: 'Dark' } })
    expect(await screen.findByRole('option', { name: /Dark Dizi/ })).toBeInTheDocument()
    expect(oldSignal.aborted).toBe(true)
    resolveOld({ items: [{ ...result, title: 'Obsolete' }] })
    await waitFor(() => expect(screen.queryByText('Obsolete')).not.toBeInTheDocument())
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(api.mock.calls[1][1].signal.aborted).toBe(true)
  })
})
