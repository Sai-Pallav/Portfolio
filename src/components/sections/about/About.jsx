import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { personal } from '@/data/personal'
import { CAMPUS_CONNECT_ANCHOR } from '@/data/projects'
import AboutTileWall from './AboutTileWall'
import PhotoCard from './PhotoCard'
import './about-scene.css'

const profileDetails = [
  ['Based in', personal.location],
  ['Focus', 'Backend engineering, performance, and applied AI'],
  ['Toolkit', 'React, TypeScript, Node.js, and Python'],
]

export default function About() {
  const sectionRef = useRef(/** @type {HTMLElement | null} */ (null))
  const introRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const portraitRef = useRef(/** @type {HTMLElement | null} */ (null))
  const [portrait, setPortrait] = useState(/** @type {import('./PhotoCard').PortraitAsset | null} */ (null))
  const [scrubEnabled, setScrubEnabled] = useState(() => (
    CSS.supports('perspective', '1200px') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ))
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    const media = gsap.matchMedia()
    media.add({ reduced: '(prefers-reduced-motion: reduce)', any: 'all' }, ({ conditions }) => {
      setScrubEnabled(CSS.supports('perspective', '1200px') && !conditions?.reduced)
    })
    return () => media.revert()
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
      <div id="about-content" className="about-scene__content">
        <div ref={introRef} className="about-scene__intro">
          <header data-about-line="headline">
            <p className="about-scene__eyebrow">About</p>
            <h2 id="about-heading" tabIndex={-1} className="about-scene__name">{personal.name}</h2>
            <p className="about-scene__role">{personal.role}</p>
          </header>
          <p data-about-line="lead" className="about-scene__lead">
            I build responsive web applications and the distributed systems behind them.
          </p>
          <p data-about-line="bio" className="about-scene__bio">
            I contribute to open-source projects while studying at {personal.university}.
          </p>

          <div data-about-line="details" className="about-scene__facts">
            <dl className="about-scene__details">
              <div className="about-scene__impact">
                <dt className="sr-only">Campus reach</dt>
                <dd>
                  <strong>300+</strong>
                  <span>
                    active campus users on{' '}
                    <a href={`#${CAMPUS_CONNECT_ANCHOR}`}>BITS Campus Connect</a>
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
          <PhotoCard portraitRef={portraitRef} onReady={setPortrait} />
        </div>
      </div>

      <AboutTileWall
        sectionRef={sectionRef}
        introRef={introRef}
        portraitRef={portraitRef}
        portrait={portrait}
        scrubEnabled={scrubEnabled}
        onSettled={setSettled}
      />
    </section>
  )
}
