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

function TypewriterRole({ reducedMotion }) {
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [charCount, setCharCount] = useState(ROLE_PHRASES[0].length)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    if (reducedMotion) return undefined

    const current = ROLE_PHRASES[phraseIndex]
    let delay = isDeleting ? 32 : 58

    if (!isDeleting && charCount === current.length) {
      delay = 1900
    } else if (isDeleting && charCount === 0) {
      delay = 320
    }

    const timer = window.setTimeout(() => {
      if (!isDeleting && charCount < current.length) {
        setCharCount((c) => c + 1)
      } else if (!isDeleting && charCount === current.length) {
        setIsDeleting(true)
      } else if (isDeleting && charCount > 0) {
        setCharCount((c) => c - 1)
      } else {
        setIsDeleting(false)
        setPhraseIndex((i) => (i + 1) % ROLE_PHRASES.length)
      }
    }, delay)

    return () => window.clearTimeout(timer)
  }, [charCount, isDeleting, phraseIndex, reducedMotion])

  if (reducedMotion) {
    return (
      <span>
        Software Engineer · Full-Stack &amp;{' '}
        <span className="about-scene__role-accent">AI/ML</span>
      </span>
    )
  }

  const current = ROLE_PHRASES[phraseIndex]
  const visibleText = current.slice(0, charCount)
  const splitIndex = current.lastIndexOf(' ') + 1
  const prefixText = visibleText.slice(0, splitIndex)
  const endWordText = visibleText.slice(splitIndex)

  return (
    <>
      <span>
        {prefixText}
        {endWordText && (
          <span className="about-scene__role-accent">{endWordText}</span>
        )}
      </span>
      <span className="about-scene__cursor" aria-hidden="true" />
    </>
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
          <header data-about-line="headline">
            <h2 id="about-heading" tabIndex={-1} className="about-scene__name">
              <span className="about-scene__name-line about-scene__name-line--primary">
                About Me
              </span>
            </h2>
            <p className="about-scene__identity">Kota Sai Pallav</p>
            <p className="about-scene__role" aria-label="Software Engineer, Full-Stack Web Developer, AI and Machine Learning Enthusiast">
              <TypewriterRole reducedMotion={!motionAllowed} />
            </p>
          </header>
          <p data-about-line="bio" className="about-scene__bio">
            I build reliable full-stack web applications and AI-driven systems with a focus on performance and clean architecture—turning complex problems into scalable, user-ready software.
          </p>

          <div data-about-line="details" className="about-scene__facts">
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
