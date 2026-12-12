import { useRef, useState } from 'react'
import { useInView, useScroll } from 'framer-motion'
import { TIMELINE_ROW_SCROLL_OPTIONS, TIMELINE_ROW_VIEWPORT } from '../projectsConfig.js'
import { useTimelineReach } from './useTimelineReach.js'

export function useTimelineJunction({ variant, index, totalProjects, lineProgress, isLinked, timelineRef, layoutObserver, prefersReducedMotion }) {
  const rowRef = useRef(null)
  const orbRef = useRef(null)
  // Desktop measures and centers its full-width absolute wrapper. Mobile uses the card row itself.
  const desktopPositionRef = useRef(null)
  const scrollTargetRef = variant === 'desktop' ? desktopPositionRef : rowRef
  const isInView = useInView(scrollTargetRef, TIMELINE_ROW_VIEWPORT)
  const timelineReached = useTimelineReach({
    orbRef,
    rowRef: scrollTargetRef,
    timelineRef,
    layoutObserver,
    lineProgress,
    variant,
    index,
    totalProjects,
  })
  const { scrollYProgress } = useScroll({ target: scrollTargetRef, ...TIMELINE_ROW_SCROLL_OPTIONS })
  const [hasFocusAwakened, setHasFocusAwakened] = useState(false)
  const hasAwakened = isLinked || prefersReducedMotion || hasFocusAwakened || (isInView && timelineReached)

  function revealOnFocus() {
    // The card may still be in its entrance delay even after its orb has awakened.
    setHasFocusAwakened(true)
  }

  function scrollToRow() {
    scrollTargetRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' })
  }

  return { rowRef, orbRef, desktopPositionRef, hasAwakened, hasFocusAwakened, revealOnFocus, scrollYProgress, scrollToRow }
}
