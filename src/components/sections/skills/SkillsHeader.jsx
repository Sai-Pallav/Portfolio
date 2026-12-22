import { memo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  SKILLS_HEADING_VARIANTS,
  SKILLS_SUBTITLE_VARIANTS,
} from './skillsConfig'

const REDUCED_STATIC_VARIANTS = {
  hidden: { opacity: 1, scale: 1, y: 0 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0 } },
}

const SkillsHeader = memo(function SkillsHeader() {
  const prefersReducedMotion = Boolean(useReducedMotion())

  return (
    <>
      {/* Heading */}
      <motion.h2
        id="skills-heading"
        variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_HEADING_VARIANTS}
        className="font-heading text-5xl md:text-6xl lg:text-7xl font-bold text-center mb-5 md:mb-6 tracking-tight leading-[1.08]"
      >
        <span className="inline-block bg-gradient-to-r from-primary via-accent to-accent-hover bg-clip-text text-transparent">
          Tools of the
        </span>
        <br />
        <span className="inline-block bg-gradient-to-r from-accent-hover via-accent to-primary bg-clip-text text-transparent">
          Trade
        </span>
      </motion.h2>

      {/* Subtitle */}
      <motion.p
        variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_SUBTITLE_VARIANTS}
        className="text-secondary text-center text-balance max-w-2xl mx-auto mb-[clamp(1.5rem,3vw,2.5rem)] text-base md:text-lg lg:text-xl leading-relaxed opacity-85"
      >
        A comprehensive ecosystem of technologies I leverage to build
        robust, scalable, and exceptional digital experiences.
      </motion.p>
    </>
  )
})

export default SkillsHeader
