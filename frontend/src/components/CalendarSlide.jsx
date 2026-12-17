import { useLayoutEffect, useRef, useState } from 'react'

export default function CalendarSlide({ period, children }) {
  const previous = useRef(null)
  const [slide, setSlide] = useState(null)

  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { period, children }
    if (!last || last.period === period) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setSlide(null)
      return
    }
    setSlide({ outgoing: last.children, direction: period > last.period ? 1 : -1 })
  }, [period, children])

  return <div className="calendar-viewport" style={{ '--direction': slide?.direction }}>
    <div key={period} className={slide ? 'calendar-enter' : undefined}
      onAnimationEnd={event => { if (event.target === event.currentTarget) setSlide(null) }}>
      {children}
    </div>
    {slide && <div key={'out-' + period} className="calendar-leave" inert aria-hidden="true">
      {slide.outgoing}
    </div>}
  </div>
}
