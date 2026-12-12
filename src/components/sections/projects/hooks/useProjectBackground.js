import { useEffect, useRef, useState } from 'react'
import { motionValue, useMotionValue } from 'framer-motion'
import {
  PROJECT_BACKGROUND,
  PROJECT_BG_APPROACH_MARGIN,
  PROJECT_BG_PROMOTION_IDLE_MS,
  PROJECT_BG_SETTLE_DELAY_MS,
  TIMELINE_GEOMETRY,
  TIMELINE_OBSERVER_ROOT_MARGIN,
} from '../projectsConfig.js'
import { computeCardFocusWeight } from '../projectUtils.js'

const EMPTY_MEASUREMENTS = { itemPositions: [], focusValues: [], timelineBounds: null }

function measureTimelineBounds(timelineEl, sectionRect, timelineRect) {
  const paddingLeft = parseFloat(window.getComputedStyle(timelineEl).paddingLeft) || 0
  return {
    top: timelineRect.top - sectionRect.top,
    height: timelineRect.height,
    mobileSpineX: timelineRect.left - sectionRect.left + paddingLeft + TIMELINE_GEOMETRY.MOBILE_SPINE_CENTER_X,
  }
}

export function useProjectBackground({ activeCategory, isMobile, sectionRef, timelineRef, layoutObserver, prefersReducedMotion }) {
  const [measurements, setMeasurements] = useState(null)
  const measuredRef = useRef(null)
  const focusPoolRef = useRef([])
  const invalidateLayoutRef = useRef(null)
  const requestProximityRef = useRef(null)
  const energyGlowY = useMotionValue(PROJECT_BACKGROUND.glowInitialY)

  useEffect(() => {
    const section = sectionRef?.current ?? document.getElementById('projects')
    const timelineEl = timelineRef?.current ?? document.getElementById('projects-timeline')
    if (!section || !timelineEl) return

    let isNearViewport = false
    let needsMeasurement = true
    let settleTimer = 0

    function updatePositions(timelineRect) {
      const sectionRect = section.getBoundingClientRect()
      const next = measureTimelineBounds(timelineEl, sectionRect, timelineRect ?? timelineEl.getBoundingClientRect())
      const previous = measuredRef.current?.timelineBounds
      const timelineBounds = previous && Math.abs(previous.top - next.top) < 0.5 &&
        Math.abs(previous.height - next.height) < 0.5 &&
        Math.abs(previous.mobileSpineX - next.mobileSpineX) < 0.5 ? previous : next

      // Skills uses the same group marker. Only measure descendants of this timeline.
      const itemPositions = Array.from(timelineEl.querySelectorAll('.group\\/item'), (card) => {
        const rect = card.getBoundingClientRect()
        return {
          centerY: rect.top - sectionRect.top + rect.height / 2,
          centerX: rect.left - sectionRect.left + rect.width / 2,
        }
      })

      const focusValues = focusPoolRef.current.slice(0, itemPositions.length)
      while (focusValues.length < itemPositions.length) {
        focusValues.push(motionValue(0))
      }
      focusPoolRef.current = focusValues
      needsMeasurement = false
      measuredRef.current = { itemPositions, focusValues, timelineBounds }
      setMeasurements(measuredRef.current)
      requestProximityRef.current?.()
    }

    function invalidateLayout(timelineRect) {
      needsMeasurement = true
      if (isNearViewport) updatePositions(timelineRect)
    }

    function scheduleSettle() {
      window.clearTimeout(settleTimer)
      settleTimer = window.setTimeout(() => updatePositions(), PROJECT_BG_SETTLE_DELAY_MS)
    }

    function setNearViewport(isNear) {
      if (isNear === isNearViewport) return
      isNearViewport = isNear
      layoutObserver.onApproachChange(isNear)
      if (isNear) {
        if (needsMeasurement) updatePositions()
        scheduleSettle()
      } else {
        window.clearTimeout(settleTimer)
        needsMeasurement = true
        measuredRef.current = null
        setMeasurements(null)
      }
    }

    invalidateLayoutRef.current = () => {
      invalidateLayout()
      if (isNearViewport) scheduleSettle()
    }
    const unsubscribeLayout = layoutObserver.subscribeLayoutChange(invalidateLayout)
    const approachObserver = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => setNearViewport(Boolean(entry?.isIntersecting)), { rootMargin: PROJECT_BG_APPROACH_MARGIN })
      : null
    if (approachObserver) approachObserver.observe(section)
    else setNearViewport(true)

    return () => {
      unsubscribeLayout()
      approachObserver?.disconnect()
      window.clearTimeout(settleTimer)
      invalidateLayoutRef.current = null
    }
  }, [layoutObserver, sectionRef, timelineRef])

  useEffect(() => {
    invalidateLayoutRef.current?.()
  }, [activeCategory, isMobile])

  useEffect(() => {
    if (prefersReducedMotion) return
    const section = sectionRef?.current ?? document.getElementById('projects')
    if (!section) return

    let ticking = false
    let rafId = 0
    let releasePromotionTimer = 0
    let isListenersAttached = false
    let isIntersecting = false

    function checkProximity() {
      ticking = false
      rafId = 0
      if (!isIntersecting) return

      const measured = measuredRef.current
      if (!measured) return

      const { itemPositions, focusValues } = measured
      const centerY = window.innerHeight / 2
      if (itemPositions.length > 0) {
        const currentSectionRelativeTop = section.getBoundingClientRect().top
        itemPositions.forEach((pos, index) => {
          const focusVal = focusValues[index]
          if (!focusVal) return
          const cardCenter = currentSectionRelativeTop + pos.centerY
          focusVal.set(computeCardFocusWeight(cardCenter, centerY, window.innerHeight))
        })
      }

      const timelineEl = timelineRef?.current ?? document.getElementById('projects-timeline')
      if (timelineEl) {
        const rect = timelineEl.getBoundingClientRect()
        const startY = PROJECT_BACKGROUND.glowStartY
        const endY = Math.max(startY, rect.height - PROJECT_BACKGROUND.glowEndInset)
        const viewportCenterInTimeline = centerY - rect.top
        const clampedCenterY = Math.min(endY, Math.max(startY, viewportCenterInTimeline))
        energyGlowY.set(clampedCenterY - PROJECT_BACKGROUND.glowCenterOffsetY)
      }
    }

    function scheduleProximityCheck() {
      if (!isIntersecting || ticking) return
      ticking = true
      rafId = window.requestAnimationFrame(checkProximity)
    }

    function releasePromotion() {
      window.clearTimeout(releasePromotionTimer)
      releasePromotionTimer = 0
      section.classList.remove('projects-lights-moving')
    }

    function onScroll() {
      if (!measuredRef.current) return
      if (!releasePromotionTimer) section.classList.add('projects-lights-moving')
      window.clearTimeout(releasePromotionTimer)
      releasePromotionTimer = window.setTimeout(releasePromotion, PROJECT_BG_PROMOTION_IDLE_MS)
      scheduleProximityCheck()
    }

    function attachListeners() {
      if (isListenersAttached) return
      window.addEventListener('scroll', onScroll, { passive: true })
      isListenersAttached = true
    }

    function detachListeners() {
      if (!isListenersAttached) return
      window.removeEventListener('scroll', onScroll)
      isListenersAttached = false
      releasePromotion()
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      ticking = false
    }

    requestProximityRef.current = scheduleProximityCheck
    if (typeof IntersectionObserver === 'undefined') {
      isIntersecting = true
      attachListeners()
      checkProximity()
      return () => {
        requestProximityRef.current = null
        detachListeners()
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      const nextIntersecting = Boolean(entry?.isIntersecting)
      if (nextIntersecting === isIntersecting) return
      isIntersecting = nextIntersecting
      if (isIntersecting) {
        attachListeners()
        checkProximity()
      } else {
        detachListeners()
      }
    }, { rootMargin: TIMELINE_OBSERVER_ROOT_MARGIN })

    observer.observe(section)
    return () => {
      requestProximityRef.current = null
      observer.disconnect()
      detachListeners()
    }
  }, [energyGlowY, sectionRef, timelineRef, prefersReducedMotion])

  return { ...(measurements ?? EMPTY_MEASUREMENTS), hasMeasured: measurements !== null, energyGlowY }
}
