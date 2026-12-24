import { useEffect, useState } from 'react'
import { parseHashTargetId, subscribeNavTarget } from '@/utils/navigation'

/** How far ahead of the section, in either direction, its scene starts to load. */
const ROOT_MARGIN = '400px 0px'
/** Milliseconds after the page has loaded before the scene starts to load in a quiet moment. */
const IDLE_DELAY = 1200

function targetsAbout() {
  return parseHashTargetId(window.location.hash) === 'about'
}

/**
 * Latches once the visitor approaches the section, or heads for it by link or URL, and otherwise in a
 * quiet moment after the page has loaded, so that starting the scene does not interrupt the scrolling.
 *
 * The hero fills the screen, so at the top of the page the section already lies within any root
 * margin. The observer is therefore created on the first scroll away from the top.
 *
 * @param {import('react').RefObject<HTMLElement | null>} sectionRef
 * @returns {boolean}
 */
export function useAboutApproach(sectionRef) {
  const [approached, setApproached] = useState(targetsAbout)

  useEffect(() => {
    const section = sectionRef.current
    if (approached || !section) return undefined

    let observer = /** @type {IntersectionObserver | null} */ (null)
    const arm = () => {
      if (observer || window.scrollY <= 0) return
      window.removeEventListener('scroll', arm)
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setApproached(true)
      }, { rootMargin: ROOT_MARGIN })
      observer.observe(section)
    }
    const onHashChange = () => {
      if (targetsAbout()) setApproached(true)
    }

    window.addEventListener('scroll', arm, { passive: true })
    window.addEventListener('hashchange', onHashChange)
    const unsubscribe = subscribeNavTarget((id) => {
      if (id === 'about') setApproached(true)
    })
    // The browser may have restored a scroll position already.
    arm()

    let timer = 0
    let idle = 0
    const start = () => setApproached(true)
    const onLoad = () => {
      timer = window.setTimeout(() => {
        if (window.requestIdleCallback) idle = window.requestIdleCallback(start)
        else start()
      }, IDLE_DELAY)
    }
    if (document.readyState === 'complete') onLoad()
    else window.addEventListener('load', onLoad, { once: true })

    return () => {
      observer?.disconnect()
      window.removeEventListener('load', onLoad)
      window.clearTimeout(timer)
      window.cancelIdleCallback?.(idle)
      window.removeEventListener('scroll', arm)
      window.removeEventListener('hashchange', onHashChange)
      unsubscribe()
    }
  }, [approached, sectionRef])

  return approached
}
