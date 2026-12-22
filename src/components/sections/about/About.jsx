import { useCallback, useEffect, useRef, useState } from 'react'
import { personal } from '@/data/personal'
import AboutTileWall from './AboutTileWall'
import AboutController from './AboutController'
import { loadAboutConfig } from './aboutConfig'
import { supportsWebGL } from './cubeWall/support'
import PhotoCard from './PhotoCard'
import './about-scene.css'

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

/** @param {{ text: string, phrase: string }} props `text` is the typed part of `phrase` */
function RoleText({ text, phrase }) {
  const split = phrase.lastIndexOf(' ') + 1
  return (
    <span className="about-scene__role-text">
      {text.slice(0, split)}
      <span className="about-scene__role-accent">{text.slice(split)}</span>
      <span className="about-scene__cursor" />
    </span>
  )
}

/** @param {{ index: number, length: number, deleting: boolean }} state */
function nextTyped({ index, length, deleting }) {
  const full = ROLE_PHRASES[index].length
  if (!deleting) return length < full ? { index, length: length + 1, deleting } : { index, length, deleting: true }
  if (length > 0) return { index, length: length - 1, deleting }
  return { index: (index + 1) % ROLE_PHRASES.length, length: 0, deleting: false }
}

/** Types and deletes the role phrases while on screen. Screen readers get the full list instead. */
function TypewriterRole() {
  const ref = useRef(/** @type {HTMLSpanElement | null} */(null))
  const [onScreen, setOnScreen] = useState(false)
  const [typed, setTyped] = useState({ index: 0, length: ROLE_PHRASES[0].length, deleting: false })
  const phrase = ROLE_PHRASES[typed.index]

  useEffect(() => {
    const node = ref.current
    if (!node) return undefined
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!onScreen) return undefined
    const pause = typed.deleting
      ? (typed.length === 0 ? 320 : 32)
      : (typed.length === phrase.length ? 1900 : 58)
    const timer = window.setTimeout(() => setTyped(nextTyped), pause)
    return () => window.clearTimeout(timer)
  }, [onScreen, phrase, typed])

  // The invisible longest phrase shares the grid cell, so typing never changes the height.
  return (
    <span ref={ref} className="about-scene__typewriter" data-paused={!onScreen} aria-hidden="true">
      <span className="about-scene__role-sizer"><RoleText text={LONGEST_ROLE} phrase={LONGEST_ROLE} /></span>
      <RoleText text={phrase.slice(0, typed.length)} phrase={phrase} />
    </span>
  )
}

export default function About() {
  const sectionRef = useRef(/** @type {HTMLElement | null} */(null))
  const contentRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const introRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const portraitRef = useRef(/** @type {HTMLElement | null} */(null))
  const [portrait, setPortrait] = useState(/** @type {import('./PhotoCard').PortraitAsset | null} */(null))
  // The cube wall is drawn with WebGL. Without WebGL, or with reduced motion, the portrait and
  // copy are simply shown settled from the start.
  const [motionAllowed, setMotionAllowed] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [glFailed, setGlFailed] = useState(() => !supportsWebGL())
  const scrubEnabled = motionAllowed && !glFailed
  const [settled, setSettled] = useState(false)
  const [config, setConfig] = useState(() => loadAboutConfig())
  const [wallSnapshot, setWallSnapshot] = useState(/** @type {any} */(null))
  const markUnsupported = useCallback(() => setGlFailed(true), [])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setMotionAllowed(!media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  return (
    <section
      ref={sectionRef}
      id="about"
      aria-labelledby="about-heading"
      className="about-scene"
      data-revealed={!scrubEnabled || settled}
      data-scrubbed={scrubEnabled}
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

      <AboutTileWall
        sectionRef={sectionRef}
        contentRef={contentRef}
        introRef={introRef}
        portraitRef={portraitRef}
        portrait={portrait}
        scrubEnabled={scrubEnabled}
        config={config}
        onWallSnapshot={setWallSnapshot}
        onSettled={setSettled}
        onUnsupported={markUnsupported}
      />

      <AboutController
        sectionRef={sectionRef}
        config={config}
        setConfig={setConfig}
        snapshot={wallSnapshot}
      />
    </section>
  )
}
