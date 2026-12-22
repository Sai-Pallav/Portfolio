import { motion, useInView, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState, memo } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './skills/skills.css'
import {
  SKILLS_CONTAINER_VARIANTS,
  SKILLS_DISPLAY_VARIANTS,
  SKILLS_SECTION_VIEWPORT,
} from './skills/skillsConfig'
import SkillsBackground from './skills/SkillsBackground'
import SkillsHeader from './skills/SkillsHeader'
import SkillsViewToggle from './skills/SkillsViewToggle'
import SkillsMarquee from './skills/SkillsMarquee'
import SkillsGrid from './skills/SkillsGrid'

gsap.registerPlugin(ScrollTrigger)

const SECTION_STYLE = { contain: 'layout style' }
const REDUCED_CONTAINER_VARIANTS = {
  hidden: {},
  visible: { transition: { staggerChildren: 0 } },
}
const REDUCED_STATIC_VARIANTS = {
  hidden: { opacity: 1, scale: 1, y: 0 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0 } },
}

function Skills() {
  const ref = useRef(null)
  const isInView = useInView(ref, SKILLS_SECTION_VIEWPORT)
  const prefersReducedMotion = Boolean(useReducedMotion())
  const isRevealed = isInView || prefersReducedMotion
  const [view, setView] = useState('3d')
  const [hasMountedGrid, setHasMountedGrid] = useState(false)
  const [hasSwitchedView, setHasSwitchedView] = useState(false)
  const prevViewRef = useRef(view)

  const handleViewChange = useCallback((nextView) => {
    setHasSwitchedView(true)
    if (nextView === 'grid') {
      setHasMountedGrid(true)
    }
    setView((prev) => (prev === nextView ? prev : nextView))
  }, [])

  useEffect(() => {
    if (prevViewRef.current === view) {
      return undefined
    }
    prevViewRef.current = view
    const timerId = window.setTimeout(() => {
      ScrollTrigger.refresh()
    }, 400)
    return () => window.clearTimeout(timerId)
  }, [view])

  return (
    <section
      id="skills"
      aria-labelledby="skills-heading"
      className="py-[clamp(3.5rem,7vw,6rem)] relative overflow-hidden bg-[var(--bg)]"
      style={SECTION_STYLE}
    >
      <SkillsBackground />

      <div className="mx-auto px-[clamp(1rem,3.5vw,3rem)] relative z-10">
        <motion.div
          ref={ref}
          variants={prefersReducedMotion ? REDUCED_CONTAINER_VARIANTS : SKILLS_CONTAINER_VARIANTS}
          initial={prefersReducedMotion ? false : 'hidden'}
          animate={isRevealed ? 'visible' : 'hidden'}
          className="flex flex-col items-center w-full"
        >
          <SkillsHeader />

          <SkillsViewToggle view={view} onViewChange={handleViewChange} />

          {/* Display Container with transitions */}
          <motion.div
            variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_DISPLAY_VARIANTS}
            className="w-full max-w-[1200px] mx-auto relative rounded-3xl"
          >
            <div
              role="tabpanel"
              id="skills-panel-3d"
              aria-labelledby="skills-tab-3d"
              tabIndex={0}
              hidden={view !== '3d'}
              inert={view !== '3d'}
              aria-hidden={view !== '3d'}
              className={`w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-3xl ${
                view === '3d' && hasSwitchedView && !prefersReducedMotion ? 'skills-panel-enter' : ''
              }`}
            >
              <SkillsMarquee isActive={view === '3d'} />
            </div>

            {hasMountedGrid && (
              <div
                role="tabpanel"
                id="skills-panel-grid"
                aria-labelledby="skills-tab-grid"
                tabIndex={0}
                hidden={view !== 'grid'}
                inert={view !== 'grid'}
                aria-hidden={view !== 'grid'}
                className={`w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-3xl ${
                  view === 'grid' && !prefersReducedMotion ? 'skills-panel-enter' : ''
                }`}
              >
                <SkillsGrid />
              </div>
            )}
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

export default memo(Skills)
