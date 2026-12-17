import { useEffect, useRef, useState } from 'react'

// TMDB backdrop paths, grouped by the Discover tabs.
const artwork = {
  movie: ['xOMo8BRK7PfcJv9JCnx7s5hj0PX', '7RyHsO4yDXtBv1zUU3mTpHeQ0d5', 'kmEsQL2vOTA0jnM28fXS45Ky8kX', 'x2RS3uTcsJJ9IfjNPcgDmukoEcQ', 'b0PlSFdDwbyK0cf5RxwDpaOJQvQ'],
  tv: ['zZqpAXxVSBtxV9qPBcscfXBcL2w', 'tsRy63Mu5cu8etL1X7ZLyf7UP1M', '56v2KjBlU4XaOv9rVYEQypROD7P', 'lY2DhbA7Hy44fAKddr06UrXWWaQ', '3jDXL4Xvj3AzDOF6UH1xeyHW8MH'],
  anime: ['rBOnrVlck7BIlGeWVlzYiZeg4l2', 'v38qp4bySLTXYu3MF8r5GD51FN3', 'nTvM4mhqNlHIvUkI1gVnW6XP7GG', 'o0NsbcIvsllg6CJX0FBFY8wWbsn', 'bFKKyCI89Xq98Gul8cGox8K3sZa'],
}

export default function DiscoverBackdrop({ type, results }) {
  const [images, setImages] = useState([])
  const candidates = useRef([])

  useEffect(() => {
    candidates.current = results.filter(item => item.backdrop_url && (type === 'all' || type === item.media_type))
      .map(item => item.backdrop_url)
  }, [type, results])

  useEffect(() => {
    const paths = type === 'all' ? Object.values(artwork).flat() : artwork[type]
    const defaults = paths.map(path => 'https://image.tmdb.org/t/p/w1280/' + path + '.jpg')
    const failed = new Set()
    const shown = new Set()
    let last
    let pending
    function advance() {
      if (pending) return
      const pool = [...new Set([...defaults, ...candidates.current])].filter(src => src !== last && !failed.has(src))
      if (pool.every(src => shown.has(src))) shown.clear()
      const remaining = pool.filter(src => !shown.has(src))
      if (!remaining.length) return
      const src = remaining[Math.floor(Math.random() * remaining.length)]
      pending = new Image()
      pending.onload = () => {
        pending = null
        last = src
        shown.add(src)
        setImages(previous => [...previous.slice(-1), src])
      }
      pending.onerror = () => {
        pending = null
        failed.add(src)
        advance()
      }
      pending.src = src
    }
    advance()
    const timer = setInterval(advance, 4000)
    return () => {
      clearInterval(timer)
      if (pending) pending.onload = pending.onerror = null
    }
  }, [type])

  return <div className="discover-art" aria-hidden="true">
    {images.map(src => <img key={src} src={src} alt="" />)}
  </div>
}
