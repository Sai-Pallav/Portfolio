import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { personal } from '@/data/personal'
import { configOverrides, loadAboutOverrides, sanitizeAboutConfig } from './aboutConfig'
import { controllerLoader, wallLoader } from './aboutSceneLoader'
import { STATIC_SCENE_MEDIA, hasWebGL2, isLowPower } from './cubeWall/support'
import { useAboutApproach } from './hooks/useAboutApproach'
import { useAboutLayout } from './hooks/useAboutLayout'
import { useDeferredComponent } from './hooks/useDeferredComponent'
import { useLandedBeforeWall } from './hooks/useLandedBeforeWall'
import { useMediaQuery } from './hooks/useMediaQuery'
import PhotoCard from './PhotoCard'
import './about-scene.css'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const profileDetails = [
  ['Based in', personal.location],
  ['Focus', 'Full-stack web & applied AI systems'],
  ['Approach', 'Scalable architecture & clean performance'],
]

const ROLE_PHRASES = [
  'Software Engineer',
  'Full-Stack Web Developer',
  'AI & Machine Learning Enthusiast',
]

const LONGEST_ROLE = ROLE_PHRASES.reduce((a, b) => (b.length > a.length ? b : a))

/** @param {{ index: number, length: number, deleting: boolean }} state */
function nextTyped({ index, length, deleting }) {
  const full = ROLE_PHRASES[index].length
  if (!deleting) return length < full ? { index, length: length + 1, deleting } : { index, length, deleting: true }
  if (length > 0) return { index, length: length - 1, deleting }
  return { index: (index + 1) % ROLE_PHRASES.length, length: 0, deleting: false }
}

/** Milliseconds the caret stays on, then off. */
const CARET_BLINK = 450

/** Milliseconds until the next step. @param {{ index: number, length: number, deleting: boolean }} state */
function typingPause({ index, length, deleting }) {
  if (deleting) return length === 0 ? 320 : 32
  return length === ROLE_PHRASES[index].length ? 1900 : 58
}

const accentStart = (/** @type {string} */ phrase) => phrase.lastIndexOf(' ') + 1

/**
 * Types and deletes the role phrases while it is on screen in a visible tab. Screen readers get the
 * full list instead. The letters are written straight to the DOM, so typing never renders React.
 */
function TypewriterRole() {
  const rootRef = useRef(/** @type {HTMLSpanElement | null} */(null))
  const headRef = useRef(/** @type {HTMLSpanElement | null} */(null))
  const accentRef = useRef(/** @type {HTMLSpanElement | null} */(null))
  const caretRef = useRef(/** @type {HTMLSpanElement | null} */(null))

  // Before paint, so the first phrase is there from the first frame.
  useLayoutEffect(() => {
    const root = rootRef.current
    const head = headRef.current
    const accent = accentRef.current
    const caret = caretRef.current
    if (!root || !head || !accent || !caret) return undefined

    let typed = { index: 0, length: ROLE_PHRASES[0].length, deleting: false }
    let onScreen = false
    let timer = 0
    let blinkTimer = 0
    const write = () => {
      const phrase = ROLE_PHRASES[typed.index]
      const split = accentStart(phrase)
      const headText = phrase.slice(0, Math.min(typed.length, split))
      const accentText = phrase.slice(split, Math.max(typed.length, split))
      if (head.textContent !== headText) head.textContent = headText
      if (accent.textContent !== accentText) accent.textContent = accentText
    }
    const step = () => {
      typed = nextTyped(typed)
      write()
      timer = window.setTimeout(step, typingPause(typed))
    }
    // A timer, because a CSS animation restyles the caret on every frame between two blinks.
    const blink = () => { caret.style.opacity = caret.style.opacity ? '' : '0' }
    const sync = () => {
      const running = onScreen && !document.hidden
      window.clearTimeout(timer)
      window.clearInterval(blinkTimer)
      caret.style.opacity = ''
      if (!running) return
      timer = window.setTimeout(step, typingPause(typed))
      blinkTimer = window.setInterval(blink, CARET_BLINK)
    }
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting
      sync()
    })
    write()
    observer.observe(root)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.clearTimeout(timer)
      window.clearInterval(blinkTimer)
    }
  }, [])

  // The invisible longest phrase sets the size, so typing never changes it.
  return (
    <span ref={rootRef} className="about-scene__typewriter" aria-hidden="true">
      <span className="about-scene__role-sizer">
        {LONGEST_ROLE.slice(0, accentStart(LONGEST_ROLE))}
        <span className="about-scene__role-accent">{LONGEST_ROLE.slice(accentStart(LONGEST_ROLE))}</span>
        <span className="about-scene__cursor" />
      </span>
      <span className="about-scene__role-text">
        <span ref={headRef} />
        <span ref={accentRef} className="about-scene__role-accent" />
        <span ref={caretRef} className="about-scene__cursor" />
      </span>
    </span>
  )
}

/** Memoised: the page shell renders again whenever the active section changes. */
export default memo(function About() {
  const sectionRef = useRef(/** @type {HTMLElement | null} */(null))
  const contentRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const introRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const portraitRef = useRef(/** @type {HTMLElement | null} */(null))
  const [portrait, setPortrait] = useState(/** @type {import('./PhotoCard').PortraitAsset | null} */(null))
  // The cube wall is drawn with WebGL. Without WebGL, with reduced motion, and on phones and slow
  // devices, the portrait and copy are simply shown settled from the start.
  const motionAllowed = !useMediaQuery('(prefers-reduced-motion: reduce)')
  const staticScreen = useMediaQuery(STATIC_SCENE_MEDIA)
  const [glFailed, setGlFailed] = useState(() => !hasWebGL2() || isLowPower())
  const wallAllowed = motionAllowed && !staticScreen && !glFailed
  const approached = useAboutApproach(sectionRef)
  const { Component: TileWall, failed: wallFailed } = useDeferredComponent(wallLoader, approached && wallAllowed)
  const { Component: Controller } = useDeferredComponent(controllerLoader, approached && !staticScreen)
  const scrubEnabled = wallAllowed && !wallFailed
  // Only what differs from the defaults is kept, see configOverrides.
  const [overrides, setOverrides] = useState(() => loadAboutOverrides())
  const config = useMemo(() => sanitizeAboutConfig(overrides), [overrides])
  const setConfig = useCallback((/** @type {any} */ next) => {
    setOverrides((prev) => configOverrides(typeof next === 'function' ? next(sanitizeAboutConfig(prev)) : next))
  }, [])
  const [wallSnapshot, setWallSnapshot] = useState(/** @type {any} */(null))
  const markUnsupported = useCallback(() => setGlFailed(true), [])
  const { layout, triggerRef, resizeProgressRef } = useAboutLayout({
    sectionRef, contentRef, introRef, portraitRef, scrubEnabled, config,
  })
  const landedEarly = useLandedBeforeWall(sectionRef, scrubEnabled && approached && !TileWall, Boolean(layout?.desktop))

  // The section already has its final height, so this only syncs the new trigger with the others.
  // The safe form waits for scrolling to stop and never interrupts a jump that is under way.
  useEffect(() => {
    if (TileWall) ScrollTrigger.refresh(true)
  }, [TileWall])

  return (
    <section
      ref={sectionRef}
      id="about"
      aria-labelledby="about-heading"
      className="about-scene"
      data-revealed={!scrubEnabled || landedEarly}
      data-scrubbed={scrubEnabled}
      data-landed-early={landedEarly}
    >
      <div className="about-scene__environment" aria-hidden="true" />
      <div ref={contentRef} id="about-content" className="about-scene__content">
        <div ref={introRef} className="about-scene__intro">
          <header>
            <h2 id="about-heading" tabIndex={-1} className="about-scene__name">
              <span className="about-scene__name-line about-scene__name-line--primary">
                About Me
              </span>
            </h2>
            <p className="about-scene__identity">Kota Sai Pallav</p>
            <p className="about-scene__role">
              {motionAllowed ? (
                <>
                  <span className="sr-only">{ROLE_PHRASES.join(', ')}</span>
                  <TypewriterRole />
                </>
              ) : (
                <>
                  Software Engineer · Full-Stack &amp;{' '}
                  <span className="about-scene__role-accent">AI/ML</span>
                </>
              )}
            </p>
          </header>
          <p className="about-scene__bio">
            I build reliable full-stack web applications and AI-driven systems with a focus on performance and clean architecture—turning complex problems into scalable, user-ready software.
          </p>

          <div className="about-scene__facts">
            <dl className="about-scene__details">
              <div className="about-scene__impact">
                <dt>Education</dt>
                <dd>
                  <strong>B.Tech ’27</strong>
                  <span>
                    CSE (Data Science) · Malla Reddy Deemed University
                  </span>
                </dd>
              </div>
              {profileDetails.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="about-scene__portrait">
          <PhotoCard portraitRef={portraitRef} onReady={setPortrait} imageConfig={config.image} />
        </div>
      </div>

      {TileWall && (
        <TileWall
          sectionRef={sectionRef}
          introRef={introRef}
          portraitRef={portraitRef}
          layout={layout}
          triggerRef={triggerRef}
          resizeProgressRef={resizeProgressRef}
          portrait={portrait}
          scrubEnabled={scrubEnabled}
          config={config}
          onWallSnapshot={setWallSnapshot}
          onUnsupported={markUnsupported}
        />
      )}

      {Controller && !staticScreen && (
        <Controller
          sectionRef={sectionRef}
          config={config}
          setConfig={setConfig}
          snapshot={wallSnapshot}
        />
      )}
    </section>
  )
})
