import { ImageOff } from 'lucide-react'
import { useState } from 'react'

export default function Poster({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return <div className={`poster-fallback ${className}`} aria-label={`${alt} posteri yok`}><ImageOff size={28} /><span>{alt}</span></div>
  }
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}

