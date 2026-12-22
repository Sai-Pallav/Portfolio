import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { SECTION_ID_SET } from '@/data/navigation'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import {
  getLenisInstance,
  isProjectDeepLinkHash,
  parseHashTargetId,
  registerLenis,
  resolveElementById,
  unregisterLenis,
} from '@/utils/navigation'

gsap.registerPlugin(ScrollTrigger)

/**
 * Smooth scroll wrapper using Lenis.
 *
 * - Single Lenis instance, exposed globally as `window.lenis`
 * - GSAP drives the RAF loop (autoRaf: false) so Lenis and
 *   ScrollTrigger stay perfectly synchronized on every frame.
 * - Lenis scroll events feed ScrollTrigger.update for accurate
 *   trigger position tracking.
 */
function SmoothScroll({ children }) {
  const prefersReducedMotion = useShellReducedMotion()
  const previousMotion = useRef(prefersReducedMotion)

  useEffect(() => {
    // useScrollTrigger refreshes after registration, including StrictMode replay.
    const motionChanged = previousMotion.current !== prefersReducedMotion
    previousMotion.current = prefersReducedMotion

    if (prefersReducedMotion) {
      window.addEventListener('scroll', ScrollTrigger.update, { passive: true })
      if (motionChanged) ScrollTrigger.refresh()
      return () => {
        window.removeEventListener('scroll', ScrollTrigger.update)
        ScrollTrigger.refresh()
      }
    }

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.1,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 2,
      infinite: false,
    })

    // Projects also uses the global instance for linked-card scroll and focus.
    window.lenis = lenis
    registerLenis(lenis)

    // Pipe every Lenis scroll frame into ScrollTrigger
    lenis.on('scroll', ScrollTrigger.update)
    if (motionChanged) ScrollTrigger.refresh()

    // Let GSAP's ticker drive Lenis instead of a separate rAF loop.
    // This guarantees both systems read the same timestamp.
    const tickerCallback = (time) => {
      lenis.raf(time * 1000)
    }

    gsap.ticker.add(tickerCallback)
    // SmoothScroll is the single owner of this application-wide GSAP ticker policy.
    gsap.ticker.lagSmoothing(0)

    return () => {
      gsap.ticker.remove(tickerCallback)
      if (window.lenis === lenis) window.lenis = null
      if (getLenisInstance() === lenis) unregisterLenis(lenis)
      lenis.destroy()
      ScrollTrigger.refresh()
    }
  }, [prefersReducedMotion])

  // Only on initial mount. Changing motion preferences must not replay an old hash.
  useEffect(() => {
    const initialHash = window.location.hash
    if (!initialHash || isProjectDeepLinkHash(initialHash)) return
    const id = parseHashTargetId(initialHash)
    if (!SECTION_ID_SET.has(id)) return

    let cancelled = false
    const timeoutId = setTimeout(() => {
      if (cancelled || window.location.hash !== initialHash) return
      const target = resolveElementById(id)
      if (!target) return
      const lenis = getLenisInstance()
      if (lenis) lenis.scrollTo(target, { immediate: true })
      else target.scrollIntoView({ block: 'start', behavior: 'instant' })
    }, 100)

    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
  }, [])

  return <>{children}</>
}

export default SmoothScroll
