import { useCallback, useEffect, useState } from 'react'
import { isContactPreviewMode, parseHashTargetId } from '@/utils/navigation'

const MARGIN = 900

function targetsContact() {
  return parseHashTargetId(window.location.hash) === 'contact'
}

/** Latch proximity once. Navigation can request the scene even before it intersects. */
export function useContactApproach(sectionRef, { isDocumentVisible, onRetry }) {
  const [requested, setRequested] = useState(() => typeof window !== 'undefined' &&
    (isContactPreviewMode(window.location.search) || targetsContact()))
  const [isApproaching, setApproaching] = useState(false)
  const shouldLoad = requested || isApproaching

  const triggerLoad = useCallback(() => {
    setRequested(true)
    onRetry?.()
  }, [onRetry])

  useEffect(() => {
    const onHashChange = () => {
      if (targetsContact()) triggerLoad()
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [triggerLoad])

  useEffect(() => {
    const section = sectionRef.current
    if (!section || shouldLoad || !isDocumentVisible) return

    if (typeof IntersectionObserver === 'undefined') {
      const check = () => {
        if (section.getBoundingClientRect().top <= window.innerHeight + MARGIN) setApproaching(true)
      }
      check()
      window.addEventListener('scroll', check, { passive: true })
      window.addEventListener('resize', check)
      return () => {
        window.removeEventListener('scroll', check)
        window.removeEventListener('resize', check)
      }
    }

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && document.visibilityState !== 'hidden') {
        observer.disconnect()
        setApproaching(true)
      }
    }, { rootMargin: `${MARGIN}px 0px ${MARGIN}px 0px`, threshold: 0 })
    observer.observe(section)
    return () => observer.disconnect()
  }, [sectionRef, shouldLoad, isDocumentVisible])

  return { shouldLoad, isApproaching, triggerLoad }
}
