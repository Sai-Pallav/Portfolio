import { useCallback, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SECTION_IDS, SECTION_ID_SET } from '@/data/navigation'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import {
  announceNavTarget,
  getLenisInstance,
  isModifiedClick,
  parseHashTargetId,
  resolveElementById,
} from '@/utils/navigation'

gsap.registerPlugin(ScrollTrigger)

const ADJACENT_DURATION = 1.2
const EXIT_DURATION = 0.3
const ENTER_DURATION = 0.45
const SLIDE_OFFSET = 20
const BLUR_MAX = 12

const cubicInOut = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

/** Measure before applying the cinematic transforms. */
function getAbsoluteTop(el) {
  return el.getBoundingClientRect().top + window.scrollY
}

/** Where the browser would stop for this element: its top, adjusted by its scroll margin. */
function getScrollTarget(el) {
  return getAbsoluteTop(el) - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0)
}

function getCurrentSectionIndex(sectionIds) {
  const center = window.scrollY + window.innerHeight / 2
  let best = 0
  sectionIds.forEach((id, index) => {
    const el = resolveElementById(id)
    if (el && getAbsoluteTop(el) <= center) best = index
  })
  return best
}

function jumpTo(target, targetTop) {
  const lenis = getLenisInstance()
  if (lenis) lenis.scrollTo(targetTop ?? target, { immediate: true })
  else window.scrollTo({ top: targetTop ?? getScrollTarget(target), behavior: 'auto' })
}

/** @param {readonly import('@/data/navigation').SectionId[]} sectionIds */
export function useCinematicNav(sectionIds = SECTION_IDS) {
  const prefersReducedMotion = useShellReducedMotion()
  const isAnimatingRef = useRef(false)
  const transactionRef = useRef(null)
  const generationRef = useRef(0)

  const cleanupTransaction = useCallback((tx, { restoreLenis = true } = {}) => {
    if (!tx || tx.settled) return
    // Mark settled first because killing a tween can synchronously fire onInterrupt.
    tx.settled = true
    if (tx.rafId !== null) cancelAnimationFrame(tx.rafId)
    tx.tween?.kill()
    Object.assign(tx.mainEl.style, tx.prevStyles)

    if (restoreLenis && tx.didStopLenis && tx.lenis && getLenisInstance() === tx.lenis) {
      tx.lenis.start()
    }
    if (transactionRef.current === tx) {
      isAnimatingRef.current = false
      transactionRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => cleanupTransaction(transactionRef.current)
  }, [cleanupTransaction])

  useEffect(() => {
    const tx = transactionRef.current
    if (!prefersReducedMotion || !tx) return
    cleanupTransaction(tx, { restoreLenis: true })
    const target = resolveElementById(tx.targetId)
    // The browser can still report the outgoing transform during this style update.
    if (target) jumpTo(target, tx.targetScrollY)
  }, [prefersReducedMotion, cleanupTransaction])

  return useCallback((event, href) => {
    if (isModifiedClick(event)) return
    const targetId = parseHashTargetId(href)
    if (!SECTION_ID_SET.has(targetId)) return

    // In Contact preview the other section links have no mounted destination.
    event.preventDefault()
    if (isAnimatingRef.current) return
    const target = resolveElementById(targetId)
    const targetIndex = sectionIds.indexOf(targetId)
    if (!target || targetIndex === -1) return
    announceNavTarget(targetId)
    if (prefersReducedMotion) {
      jumpTo(target)
      return
    }

    const lenis = getLenisInstance()
    const distance = Math.abs(targetIndex - getCurrentSectionIndex(sectionIds))
    if (distance <= 1) {
      if (lenis) lenis.scrollTo(target, { duration: ADJACENT_DURATION, easing: cubicInOut })
      else target.scrollIntoView({ behavior: 'smooth' })
      return
    }

    const mainEl = resolveElementById('main-content')
    if (!mainEl) {
      jumpTo(target)
      return
    }

    const targetScrollY = getScrollTarget(target)
    const exitY = targetScrollY > window.scrollY ? -SLIDE_OFFSET : SLIDE_OFFSET
    const { opacity, filter, transform, willChange } = mainEl.style
    const tx = {
      id: ++generationRef.current,
      mainEl,
      lenis,
      didStopLenis: false,
      tween: null,
      rafId: null,
      prevStyles: { opacity, filter, transform, willChange },
      targetId,
      targetScrollY,
      settled: false,
    }
    transactionRef.current = tx
    isAnimatingRef.current = true
    if (lenis && !lenis.isStopped) {
      tx.didStopLenis = true
      lenis.stop()
    }

    function enter() {
      if (tx.settled || transactionRef.current !== tx) return
      tx.rafId = null
      tx.tween = gsap.to(mainEl, {
        y: 0,
        opacity: 1,
        duration: ENTER_DURATION,
        ease: 'power2.out',
        force3D: true,
        onUpdate() {
          if (tx.settled || transactionRef.current !== tx) return
          mainEl.style.filter = `blur(${BLUR_MAX * (1 - this.progress())}px)`
        },
        onInterrupt: () => cleanupTransaction(tx),
        onComplete() {
          if (tx.settled || transactionRef.current !== tx) return
          cleanupTransaction(tx)
          ScrollTrigger.refresh()
        },
      })
    }

    tx.tween = gsap.to(mainEl, {
      y: exitY,
      opacity: 0,
      duration: EXIT_DURATION,
      ease: 'power2.inOut',
      force3D: true,
      // Read the restored inline transform even after a previously interrupted tween.
      parseTransform: true,
      onUpdate() {
        if (tx.settled || transactionRef.current !== tx) return
        mainEl.style.filter = `blur(${this.progress() * BLUR_MAX}px)`
      },
      onInterrupt: () => cleanupTransaction(tx),
      onComplete() {
        if (tx.settled || transactionRef.current !== tx) return
        mainEl.style.transform = ''
        mainEl.style.filter = `blur(${BLUR_MAX}px)`
        window.scrollTo(0, targetScrollY)
        gsap.set(mainEl, { y: -exitY, opacity: 0, force3D: true, parseTransform: true })
        tx.rafId = requestAnimationFrame(enter)
      },
    })
  }, [sectionIds, prefersReducedMotion, cleanupTransaction])
}
