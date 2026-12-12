import { useEffect, useRef, useState } from 'react'
import {
  computeJunctionProgressFromRects,
  getDesktopJunctionProgress,
  getMobileJunctionProgress,
} from '../projectUtils.js'

export function useTimelineReach({ orbRef, rowRef, timelineRef, layoutObserver, lineProgress, variant, index, totalProjects }) {
  const fallbackProgress = variant === 'mobile'
    ? getMobileJunctionProgress(index, totalProjects)
    : getDesktopJunctionProgress(index, totalProjects)
  const [timelineReached, setTimelineReached] = useState(false)
  const junctionRef = useRef(fallbackProgress)

  useEffect(() => {
    junctionRef.current = fallbackProgress
    const timeline = timelineRef?.current ?? document.getElementById('projects-timeline')
    const row = rowRef.current

    const sync = (timelineRect) => {
      const target = orbRef.current || row
      const measured = computeJunctionProgressFromRects(
        target?.getBoundingClientRect(),
        timelineRect,
      )
      if (measured !== null) junctionRef.current = measured
      if (!lineProgress) {
        setTimelineReached(true)
        return
      }
      const reached = lineProgress.get() >= junctionRef.current
      setTimelineReached((prev) => (prev === reached ? prev : reached))
    }

    sync(timeline?.getBoundingClientRect())
    const unsubscribeLayout = layoutObserver.subscribeLayoutChange(sync)
    const unobserveRow = layoutObserver.observeElement(row)
    const unsubscribeLine = lineProgress?.on('change', (latest) => {
      const reached = latest >= junctionRef.current
      setTimelineReached((prev) => (prev === reached ? prev : reached))
    })

    return () => {
      unsubscribeLine?.()
      unsubscribeLayout()
      unobserveRow?.()
    }
  }, [orbRef, rowRef, timelineRef, layoutObserver, lineProgress, fallbackProgress])

  return timelineReached
}
