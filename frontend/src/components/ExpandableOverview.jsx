import { useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '../i18n'

export default function ExpandableOverview({ text }) {
  const { t } = useI18n()
  const id = useId()
  const paragraph = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => { setExpanded(false) }, [text])
  useEffect(() => {
    const element = paragraph.current
    const measure = () => {
      if (!expanded) setOverflowing(element.scrollHeight > element.clientHeight + 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [text, expanded])

  return (
    <div className="detail-overview">
      <p id={id} ref={paragraph} className={expanded ? undefined : 'overview-collapsed'}>{text}</p>
      {(overflowing || expanded) && (
        <button type="button" className="overview-toggle" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
          {t(expanded ? 'detail.readLess' : 'detail.readMore')}
        </button>
      )}
    </div>
  )
}
