import { useCallback, useEffect, useMemo, useRef } from 'react'

/** @typedef {(timelineRect: DOMRectReadOnly, heightChanged: boolean) => void} LayoutSubscriber */

/** @param {import('react').RefObject<HTMLElement | null>} timelineRef */
export function useTimelineLayoutObserver(timelineRef) {
  const subscribers = useRef(/** @type {Set<LayoutSubscriber>} */ (new Set()))
  const rows = useRef(/** @type {Set<Element>} */ (new Set()))
  const observerRef = useRef(/** @type {ResizeObserver | null} */ (null))

  const subscribeLayoutChange = useCallback((/** @type {LayoutSubscriber} */ callback) => {
    subscribers.current.add(callback)
    return () => { subscribers.current.delete(callback) }
  }, [])

  const observeElement = useCallback((/** @type {Element | null} */ element) => {
    if (!element) return
    rows.current.add(element)
    observerRef.current?.observe(element)
    return () => {
      rows.current.delete(element)
      observerRef.current?.unobserve(element)
    }
  }, [])

  useEffect(() => {
    const timeline = timelineRef.current
    if (!timeline) return

    let timelineHeight = timeline.getBoundingClientRect().height
    let frame = 0
    function scheduleLayout() {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const timelineRect = timeline.getBoundingClientRect()
        const heightChanged = timelineRect.height !== timelineHeight
        timelineHeight = timelineRect.height
        // A row resize can shift every row below it, even if the timeline's height stays the same.
        for (const callback of subscribers.current) callback(timelineRect, heightChanged)
      })
    }

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(scheduleLayout)
      observerRef.current = observer
      observer.observe(timeline)
      for (const row of rows.current) observer.observe(row)
    }
    window.addEventListener('resize', scheduleLayout, { passive: true })

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', scheduleLayout)
      observerRef.current?.disconnect()
      observerRef.current = null
    }
  }, [timelineRef])

  return useMemo(() => ({ subscribeLayoutChange, observeElement }), [subscribeLayoutChange, observeElement])
}
