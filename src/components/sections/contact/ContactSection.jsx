/* eslint-disable no-unused-vars */
import { useEffect, useRef, useState, memo, useCallback, useSyncExternalStore } from 'react'
import { useInView } from 'framer-motion'
import ContactHero from './ContactHero'
// import ContactForm from './ContactForm'
// import ContactCards from './ContactCards'
import Contact3DObject from './Contact3DObject'
// import LeftPCB from './LeftPCB'
// import RightPCB from './RightPCB'
import SideWireNetwork from './neuralWire/SideWireNetwork'
import { WireframeConfigProvider } from './neuralWire/WireframeConfigContext'
import WireframeController from './neuralWire/WireframeController'

function subscribeDocumentVisibility(callback) {
  if (typeof document === 'undefined') return () => { }
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getDocumentHidden() {
  return typeof document !== 'undefined' ? document.hidden : false
}

function subscribeReducedMotion(callback) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => { }
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function getReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

function getServerSnapshotFalse() {
  return false
}

export default memo(function ContactSection() {
  const [contactSystemState, setContactSystemState] = useState('dormant')
  const [transmissionFailed, setTransmissionFailed] = useState(false)
  const sectionRef = useRef(null)

  // Optimization: Tracks viewport intersection to toggle canvas & SVG animation state
  const isInViewRepeat = useInView(sectionRef, { margin: '200px 0px' })
  const isDocumentHidden = useSyncExternalStore(
    subscribeDocumentVisibility,
    getDocumentHidden,
    getServerSnapshotFalse
  )
  const shouldReduceMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getServerSnapshotFalse
  )
  const isAtmosphereActive = isInViewRepeat && !isDocumentHidden && !shouldReduceMotion

  // Master Orchestration Timeline
  // Sequence: idle (0-2s) -> Left PCB pulse (2.0s-4.4s) -> Form lights up 1st (4.4s) -> Middle PCB lights up 2nd (4.8s) -> Right End PCB lights up 3rd (5.2s)
  const [orchestrationStage, setOrchestrationStage] = useState('idle')

  useEffect(() => {
    if (!isInViewRepeat) {
      setOrchestrationStage('idle')
      return
    }

    if (shouldReduceMotion) {
      setOrchestrationStage('complete')
      return
    }

    const t1 = setTimeout(() => setOrchestrationStage('beam'), 2000)
    const t2 = setTimeout(() => setOrchestrationStage('form-active'), 4100)
    const t3 = setTimeout(() => setOrchestrationStage('middle-active'), 6500)
    const t4 = setTimeout(() => setOrchestrationStage('right-active'), 6500)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
      clearTimeout(t4)
    }
  }, [isInViewRepeat, shouldReduceMotion])

  const isBeamActive = orchestrationStage !== 'idle'
  const isFormActive = orchestrationStage === 'form-active' || orchestrationStage === 'middle-active' || orchestrationStage === 'right-active' || orchestrationStage === 'complete'
  const isMiddleActive = orchestrationStage === 'middle-active' || orchestrationStage === 'right-active' || orchestrationStage === 'complete'
  const isRightActive = orchestrationStage === 'right-active' || orchestrationStage === 'complete'

  const formContainerRef = useRef(null)
  const globeContainerRef = useRef(null)

  useEffect(() => {
    if (contactSystemState === 'transmit') {
      const timerDormant = setTimeout(() => {
        setContactSystemState('dormant')
      }, 1900) // 1100ms + 800ms settle = 1900ms

      return () => clearTimeout(timerDormant)
    }
  }, [contactSystemState])

  // Imperative event dispatch without triggering React re-renders on the master ContactSection
  const handleTypingChange = useCallback((typing) => {
    if (sectionRef.current) {
      sectionRef.current.setAttribute('data-typing', typing ? 'true' : 'false')
      sectionRef.current.dispatchEvent(new CustomEvent('contact-typing', { detail: { isTyping: typing } }))
    }
  }, [])

  const handleTransmit = useCallback(() => {
    setContactSystemState('transmit')
  }, [])

  return (
    <WireframeConfigProvider>
      <section
        id="contact"
        ref={sectionRef}
        data-inview={isInViewRepeat ? 'true' : 'false'}
        className="relative isolate min-h-screen overflow-hidden px-6 lg:px-0 pt-16 pb-12 md:pt-24 md:pb-16 group/section"
      >
        {/* ═══════════════════════════════════════════════════════════
           ULTRA-REFINED BACKGROUND ATMOSPHERE SYSTEM
           Quiet luxury aesthetic: 90% dark obsidian foundation,
           soft atmospheric room fill, and restrained ambient accent light.
           ═══════════════════════════════════════════════════════════ */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">

          {/* ── LAYER 1: DEEP OBSIDIAN FOUNDATION & GLOBAL FIELD ───────── */}
          <div
            className="absolute inset-0"
            style={{
              background: [
                // Deep obsidian base — subtle radial pooling toward middle-bottom
                'radial-gradient(ellipse 160% 120% at 50% 55%, #08080c 0%, #050508 50%, #030304 100%)',
                // Wide global ambient fill — ultra-subtle room illumination matching active theme accent
                'radial-gradient(ellipse 200% 160% at 50% 40%, color-mix(in srgb, var(--accent) 3.5%, transparent) 0%, color-mix(in srgb, var(--accent) 1.2%, transparent) 40%, transparent 85%)'
              ].join(', ')
            }}
          />

          {/* ── LAYER 2: REGIONAL & ENVIRONMENT LIGHT WASH ──────────────── */}
          <div
            className="absolute inset-0"
            style={{
              background: [
                // Zenith top illumination — illuminates system header row with theme glow
                'radial-gradient(ellipse 140% 50% at 50% 0%, color-mix(in srgb, var(--accent) 4.5%, transparent) 0%, color-mix(in srgb, var(--accent) 1.6%, transparent) 35%, transparent 70%)',
                // Globe focal region (Center) — soft ambient halo behind 3D object
                'radial-gradient(ellipse 80% 80% at 50% 50%, color-mix(in srgb, var(--accent) 4.2%, transparent) 0%, color-mix(in srgb, var(--accent-secondary) 1.5%, transparent) 45%, transparent 80%)'
              ].join(', ')
            }}
          />

          {/* ── LAYER 3: TOP SPECULAR CHAMFER & SPATIAL VIGNETTE ───────── */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: [
                // Top-zenith glass sheen bloom
                'radial-gradient(ellipse 120% 50% at 50% -2%, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0.008) 35%, transparent 70%)',
                // Perimeter vignette — frames the section smoothly
                'radial-gradient(ellipse 110% 85% at 50% 46%, transparent 35%, rgba(0,0,0,0.22) 60%, rgba(0,0,0,0.60) 85%, rgba(0,0,0,0.85) 100%)'
              ].join(', ')
            }}
          />

          {/* ── LAYER 4: SECTION BOUNDARY ACCENT LINES ─────────────────── */}
          <div
            className="absolute inset-x-0 top-0 h-px pointer-events-none"
            style={{
              background: 'linear-gradient(to right, transparent 8%, color-mix(in srgb, var(--accent) 14%, transparent) 30%, color-mix(in srgb, var(--accent) 26%, transparent) 50%, color-mix(in srgb, var(--accent) 14%, transparent) 70%, transparent 92%)'
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-px pointer-events-none bg-gradient-to-r from-transparent via-[var(--border)] to-transparent" />

        </div>

        {/* Zone 1: Hero */}
        <div className="mx-auto max-w-7xl px-6 md:px-12 relative z-10">
          <ContactHero />
        </div>

        {/* Zone 2: Interaction Area */}
        <div className="relative w-full mt-8 lg:mt-10">
          {/* Full-width 3D Neural Wire Structures extending horizontally on both sides of the globe */}
          <div className="absolute -inset-y-24 md:-inset-y-32 lg:-inset-y-44 left-1/2 -translate-x-1/2 w-screen pointer-events-none z-10 overflow-hidden flex items-center justify-center">
            <SideWireNetwork isInView={isInViewRepeat} />
          </div>

          {/* Full-width backdrop wrapper for Left and Right PCB (Disabled) */}
          {/*
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-screen pointer-events-none z-0 hidden lg:block">
          <LeftPCB isInView={isInViewRepeat} formRef={formContainerRef} globeRef={globeContainerRef} contactSystemState={contactSystemState} transmissionFailed={transmissionFailed} beamActive={isBeamActive} />
          <RightPCB isInView={isInViewRepeat} formRef={formContainerRef} globeRef={globeContainerRef} contactSystemState={contactSystemState} transmissionFailed={transmissionFailed} isMiddleActive={isMiddleActive} isRightActive={isRightActive} />
        </div>
        */}

          {/* Full-width flex container keeps the globe centered */}
          <div className="w-full px-6 md:px-12 lg:px-0 relative z-10 flex items-center justify-center">
            <div className="relative flex items-center justify-center w-full">
              {/* Form Container (Disabled) */}
              {/*
            <div
              id="contact-form-container"
              ref={formContainerRef}
              className="w-full max-w-[474px] relative z-20 flex flex-col items-start lg:items-center"
              style={{
                opacity: isFormActive ? 1 : 0.50,
                transform: 'translateY(0)',
                pointerEvents: 'auto',
                transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1), transform 500ms cubic-bezier(0.25, 1, 0.5, 1)'
              }}
            >
              <div className="w-full max-w-[474px]">
                <ContactForm
                  contactSystemState={contactSystemState}
                  onTransmit={handleTransmit}
                  setContactSystemState={setContactSystemState}
                  setTransmissionFailed={setTransmissionFailed}
                  onTypingChange={handleTypingChange}
                  isFormActive={isFormActive}
                />
              </div>
            </div>
            */}

              {/* Globe Container */}
              <div className="flex items-center justify-center relative z-20">
                <div id="contact-globe-inner" ref={globeContainerRef} className="relative w-[300px] h-[300px] md:w-[380px] md:h-[380px] lg:w-[460px] lg:h-[460px] overflow-visible flex items-center justify-center pointer-events-none z-10">
                  {/* Zone B: Globe Environment (Soft localized outer halo, softened edge & controlled spread) */}
                  <div
                    className="absolute w-[280px] h-[280px] md:w-[350px] md:h-[350px] lg:w-[410px] lg:h-[410px] rounded-full blur-[48px] pointer-events-none -z-10 transition-transform duration-700 ease-out"
                    style={{
                      background: 'radial-gradient(ellipse 60% 55% at 50% 50%, color-mix(in srgb, var(--accent) 10%, #060812) 0%, color-mix(in srgb, var(--accent) 2.5%, transparent) 40%, transparent 58%)',
                      animationName: shouldReduceMotion ? 'none' : 'globeAtmosphereBreathe',
                      animationDuration: '27.7s',
                      animationTimingFunction: 'ease-in-out',
                      animationIterationCount: 'infinite',
                      animationPlayState: isAtmosphereActive ? 'running' : 'paused',
                      opacity: contactSystemState === 'transmit' ? 'calc(var(--ambient-intensity, 1.0) * 0.28)' : 'calc(var(--ambient-intensity, 1.0) * 0.13)',
                      transform: contactSystemState === 'transmit' ? 'scale(1.15) translateZ(0)' : 'scale(1) translateZ(0)',
                      willChange: 'opacity, transform'
                    }}
                  />
                  {/* Zone A: Globe Core (Strong crisp localized core illumination) */}
                  <div
                    className="absolute w-[180px] h-[180px] md:w-[240px] md:h-[240px] lg:w-[295px] lg:h-[295px] rounded-full blur-[32px] pointer-events-none -z-10 transition-transform duration-700 ease-out"
                    style={{
                      background: 'radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--accent) 65%, transparent) 0%, color-mix(in srgb, var(--accent) 20%, transparent) 32%, transparent 56%)',
                      animationName: shouldReduceMotion ? 'none' : 'globeAtmosphereBreathe',
                      animationDuration: '18.3s',
                      animationTimingFunction: 'ease-in-out',
                      animationIterationCount: 'infinite',
                      animationDelay: '-9.15s',
                      animationPlayState: isAtmosphereActive ? 'running' : 'paused',
                      opacity: contactSystemState === 'transmit' ? 'calc(var(--ambient-intensity, 1.0) * 0.40)' : 'calc(var(--ambient-intensity, 1.0) * 0.20)',
                      transform: contactSystemState === 'transmit' ? 'scale(1.2) translateZ(0)' : 'scale(1) translateZ(0)',
                      willChange: 'opacity, transform'
                    }}
                  />
                  <Contact3DObject isInView={isInViewRepeat} contactSystemState={contactSystemState} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Zone 3: Cards (Disabled) */}
        {/*
      <div className="mx-auto max-w-7xl px-6 md:px-12 relative z-10 mt-8 lg:mt-10">
        <ContactCards />
      </div>
      */}

        {/* Interactive Floating Wireframe Controller Panel */}
        <WireframeController isInView={isInViewRepeat} />
      </section>
    </WireframeConfigProvider>
  )
})

