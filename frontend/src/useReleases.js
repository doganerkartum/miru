import { useEffect, useState } from 'react'
import { api } from './api'

export function useReleases(start, days, enabled = true) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer
    setError('')
    setData(null)
    async function refresh() {
      try {
        const result = await api(`/upcoming?start=${start}&days=${days}&live=1`, { signal: controller.signal })
        if (controller.signal.aborted) return
        setData(result)
        if (result.refreshing) timer = setTimeout(refresh, 4000)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      }
    }
    refresh()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [start, days, enabled, attempt])
  return { data, error, retry: () => setAttempt(n => n + 1) }
}
