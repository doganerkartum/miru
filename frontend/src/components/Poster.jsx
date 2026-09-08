import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '../i18n'

export default function Poster({ src, alt, className = '' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const { t } = useI18n()
  if (!src || failedSrc === src) {
    return <div className={`poster-fallback ${className}`} aria-label={t('poster.missing', { title: alt })}><ImageOff size={28} /><span>{alt}</span></div>
  }
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />
}
