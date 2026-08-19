import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '../i18n'

export default function Poster({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false)
  const { t } = useI18n()
  if (!src || failed) {
    return <div className={`poster-fallback ${className}`} aria-label={t('poster.missing', { title: alt })}><ImageOff size={28} /><span>{alt}</span></div>
  }
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}
