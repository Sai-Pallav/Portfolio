import { useCallback, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { PROJECTS_SCROLL_REFRESH_DEBOUNCE_MS } from '../projectsConfig.js'

gsap.registerPlugin(ScrollTrigger)

export function useProjectsScrollRefresh({ activeCategory, isMobile, layoutObserver }) {
  const previousLayout = useRef({ activeCategory, isMobile })
  const timerRef = useRef(0)
  const isNearViewportRef = useRef(false)
  const pendingOffscreenRefreshRef = useRef(false)

  const refresh = useCallback(() => {
    timerRef.current = 0
    pendingOffscreenRefreshRef.current = false
    ScrollTrigger.refresh()
  }, [])

  const scheduleRefresh = useCallback(() => {
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(refresh, PROJECTS_SCROLL_REFRESH_DEBOUNCE_MS)
  }, [refresh])

  const onApproachChange = useCallback((isNear) => {
    isNearViewportRef.current = isNear
    // An already scheduled category or breakpoint refresh covers the pending height too.
    if (isNear && pendingOffscreenRefreshRef.current && !timerRef.current) refresh()
  }, [refresh])

  useEffect(() => {
    const previous = previousLayout.current
    if (previous.activeCategory === activeCategory && previous.isMobile === isMobile) return

    previousLayout.current = { activeCategory, isMobile }
    scheduleRefresh()
  }, [activeCategory, isMobile, scheduleRefresh])

  useEffect(() => {
    const unsubscribeLayout = layoutObserver.subscribeLayoutChange((_, heightChanged) => {
      if (!heightChanged) return
      if (isNearViewportRef.current) scheduleRefresh()
      else pendingOffscreenRefreshRef.current = true
    })

    return () => {
      unsubscribeLayout()
      window.clearTimeout(timerRef.current)
      timerRef.current = 0
      isNearViewportRef.current = false
      pendingOffscreenRefreshRef.current = false
    }
  }, [layoutObserver, scheduleRefresh])

  return onApproachChange
}
