import { Palette } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'

const STORAGE = 'watchtrack-appearance'
const validColor = (value) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
const PRESETS = ['#f98025', '#b2a1e8', '#69a9c2', '#94b69b', '#d492ac']
function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE)) || {}
    return {
      ...Object.fromEntries(['accent', 'darkText', 'lightText'].filter((key) => validColor(stored[key])).map((key) => [key, stored[key]])),
      led: ['off', 'soft', 'bright'].includes(stored.led) ? stored.led : 'soft',
      cards: stored.cards === 'comfortable' ? 'comfortable' : 'compact',
      spoilers: stored.spoilers === true,
    }
  } catch { return {} }
}
function contrastInk(hex) {
  const rgb = hex.slice(1).match(/../g).map((part) => {
    const value = parseInt(part, 16) / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 > .179 ? '#171513' : '#ffffff'
}

export default function AppearanceSettings({ theme }) {
  const { t } = useI18n()
  const [settings, setSettings] = useState(readSettings)
  const [notice, setNotice] = useState('')
  const textKey = theme === 'light' ? 'lightText' : 'darkText'
  useEffect(() => {
    const root = document.documentElement
    root.dataset.led = settings.led || 'soft'
    root.dataset.cards = settings.cards || 'compact'
    root.dataset.spoilers = settings.spoilers ? 'hidden' : 'visible'
    const text = settings[textKey]
    const values = {
      '--color-accent': settings.accent,
      '--color-accent-ink': settings.accent && contrastInk(settings.accent),
      '--color-focus': settings.accent,
      '--color-ink': text,
      '--color-ink-2': text && `color-mix(in srgb, ${text} 82%, var(--color-paper))`,
      '--color-ink-3': text && `color-mix(in srgb, ${text} 65%, var(--color-paper))`,
      '--color-detail-ink': theme === 'dark' ? text : undefined,
    }
    Object.entries(values).forEach(([key, value]) => value ? root.style.setProperty(key, value) : root.style.removeProperty(key))
    try { localStorage.setItem(STORAGE, JSON.stringify(settings)) } catch { /* Preferences still work for this session. */ }
    return () => Object.keys(values).forEach((key) => root.style.removeProperty(key))
  }, [settings, textKey, theme])

  const setColor = (key, value) => { if (validColor(value)) setSettings((current) => ({ ...current, [key]: value })) }
  return (
    <details className="appearance-settings">
      <summary><Palette size={18} /><span>{t('appearance.title')}</span></summary>
      <div className="appearance-options">
        <label>{t('appearance.led')}<select value={settings.led || 'soft'} onChange={(e) => setSettings({ ...settings, led: e.target.value })}>{['off', 'soft', 'bright'].map((value) => <option key={value} value={value}>{t(`appearance.${value}`)}</option>)}</select></label>
        <label>{t('appearance.cards')}<select value={settings.cards || 'compact'} onChange={(e) => setSettings({ ...settings, cards: e.target.value })}>{['compact', 'comfortable'].map((value) => <option key={value} value={value}>{t(`appearance.${value}`)}</option>)}</select></label>
        <label>{t('appearance.spoilers')}<input type="checkbox" checked={Boolean(settings.spoilers)} onChange={(e) => setSettings({ ...settings, spoilers: e.target.checked })} /></label>
        <label>{t('appearance.accent')}<input type="color" value={settings.accent || '#f98025'} onChange={(event) => setColor('accent', event.target.value)} /></label>
        <div className="appearance-swatches">
          {PRESETS.map((color, index) => <button key={color} type="button" style={{ backgroundColor: color }} aria-label={t(`appearance.preset${index}`)} aria-pressed={settings.accent === color} onClick={() => setColor('accent', color)} />)}
        </div>
        <label>{t('appearance.text')}<input type="color" value={settings[textKey] || (theme === 'light' ? '#211b16' : '#e8e0d5')} onChange={(event) => setColor(textKey, event.target.value)} /></label>
        <p>{t('appearance.hint')}</p>
        <button type="button" className="appearance-reset" onClick={() => { try { localStorage.setItem('watchtrack-appearance-preset', JSON.stringify(settings)); setNotice('appearance.saved') } catch { setNotice('appearance.storageError') } }}>{t('appearance.savePreset')}</button>
        <button type="button" className="appearance-reset" onClick={() => {
          try {
            const preset = JSON.parse(localStorage.getItem('watchtrack-appearance-preset'))
            if (preset) { localStorage.setItem(STORAGE, JSON.stringify(preset)); setSettings(readSettings()); setNotice('appearance.loaded') }
            else setNotice('appearance.noPreset')
          } catch { setNotice('appearance.storageError') }
        }}>{t('appearance.loadPreset')}</button>
        {notice && <p role="status">{t(notice)}</p>}
        <button type="button" className="appearance-reset" onClick={() => setSettings({})}>{t('appearance.reset')}</button>
      </div>
    </details>
  )
}
