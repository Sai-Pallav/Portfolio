import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { useContactApproach } from './hooks/useContactApproach'
import { useContactClipboard } from './hooks/useContactClipboard'
import { useContactTheme } from './hooks/useContactTheme'
import { useContactVisibility } from './hooks/useContactVisibility'
import { getCachedContactSceneLayer, loadContactSceneLayer } from './contactSceneLoader'
import ContactActions from './ContactActions.jsx'
import ContactHero from './ContactHero'
import './contact.css'

// Keep the wire and globe slots identical on either side of the import boundary.
function SceneFrame({ wire, children, globeRef }) {
  return (
    <div className="contact-scene relative w-full mt-1 lg:mt-0">
      <div className="absolute -inset-y-24 md:-inset-y-32 lg:-inset-y-44 left-1/2 -translate-x-1/2 w-screen pointer-events-none z-10 overflow-hidden flex items-center justify-center">
        {wire}
      </div>

      <div className="w-full px-6 md:px-12 lg:px-0 relative z-10 flex items-center justify-center">
        <div id="contact-globe-inner" ref={globeRef}>
          <div aria-hidden="true" data-globe-backdrop className="pointer-events-none absolute inset-0 -z-10 select-none">
            <div className="contact-globe-shadow" />
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

export default memo(function ContactSection() {
  const sectionRef = useRef(null)
  const pendingFocus = useRef(null)
  const isInView = useInView(sectionRef, { margin: '0px' })
  const isDocumentVisible = useContactVisibility()
  const { key: themeKey, wireTheme } = useContactTheme()
  const reducedMotion = useShellReducedMotion()
  const clipboard = useContactClipboard()
  const [SceneLayer, setSceneLayer] = useState(getCachedContactSceneLayer)
  const [failed, setFailed] = useState(false)
  const retry = useCallback(() => setFailed(false), [])
  const { shouldLoad, triggerLoad } = useContactApproach(sectionRef, { isDocumentVisible, onRetry: retry })
  const status = SceneLayer ? 'ready' : failed ? 'error' : shouldLoad ? 'loading' : 'idle'

  useEffect(() => {
    if (status !== 'loading') return
    let current = true
    loadContactSceneLayer().then(
      Layer => { if (current) setSceneLayer(() => Layer) },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [status])

  // Only a new entry can reset a failure while the user stays on this page.
  const [wasInView, setWasInView] = useState(isInView)
  if (wasInView !== isInView) {
    setWasInView(isInView)
    if (isInView && failed) retry()
  }

  useEffect(() => {
    if (!failed) return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failed, retry])

  // React detaches this ref before removing the pending controls. Sample focus
  // here so tabbing away while a request is in flight cannot steal focus back.
  const pendingRef = useCallback(node => {
    return () => {
      const active = document.activeElement
      pendingFocus.current = node.contains(active) ? active.dataset.contactAction : null
    }
  }, [])

  useLayoutEffect(() => {
    if (!SceneLayer || !pendingFocus.current) return
    const key = pendingFocus.current
    pendingFocus.current = null
    sectionRef.current.querySelector(`[data-contact-action="${key}"]`)?.focus({ preventScroll: true })
  }, [SceneLayer])

  useLayoutEffect(() => {
    const section = sectionRef.current
    if (!section) return

    let frameId = 0
    const syncEquator = () => {
      const globe = section.querySelector('#contact-globe-inner')
      if (!globe) return
      const sRect = section.getBoundingClientRect()
      const gRect = globe.getBoundingClientRect()
      const y = Math.round((gRect.top - sRect.top) + gRect.height / 2)
      section.style.setProperty('--contact-equator-y', `${y}px`)
    }

    const scheduleSync = () => {
      syncEquator()
      cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(syncEquator)
    }

    scheduleSync()
    const resizeObserver = new ResizeObserver(scheduleSync)
    resizeObserver.observe(section)
    const hero = section.querySelector('.contact-hero')
    const scene = section.querySelector('.contact-scene')
    if (hero) resizeObserver.observe(hero)
    if (scene) resizeObserver.observe(scene)

    const mutationObserver = scene
      ? new MutationObserver(scheduleSync)
      : null
    if (mutationObserver && scene) {
      mutationObserver.observe(scene, { childList: true, subtree: true })
    }

    window.addEventListener('resize', scheduleSync, { passive: true })
    return () => {
      cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      mutationObserver?.disconnect()
      window.removeEventListener('resize', scheduleSync)
    }
  }, [status, reducedMotion])

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      ref={sectionRef}
      data-inview={isInView}
      data-scene={status}
      onFocusCapture={SceneLayer ? undefined : triggerLoad}
      onClickCapture={failed ? retry : undefined}
      className="relative isolate min-h-screen overflow-hidden px-6 lg:px-0 pt-24 pb-8 md:pt-[6.25rem] md:pb-10"
    >
      <div aria-hidden="true" className="contact-atmosphere">
        <div className="contact-foundation" />
        <div className="contact-wash" />
        <div className="contact-vignette" />
        <div className="contact-edge" />
        <div className="contact-edge-bottom" />
      </div>

      <div className="mx-auto max-w-7xl px-6 md:px-12 relative z-10">
        <ContactHero />
      </div>

      {SceneLayer ? (
        <SceneLayer
          SceneFrame={SceneFrame}
          isInView={isInView}
          isDocumentVisible={isDocumentVisible}
          reducedMotion={reducedMotion}
          themeKey={themeKey}
          wireTheme={wireTheme}
          clipboard={clipboard}
        />
      ) : (
        <SceneFrame globeRef={pendingRef}>
          <ContactActions mode="pending" {...clipboard} />
        </SceneFrame>
      )}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{clipboard.announcement}</span>
    </section>
  )
})

