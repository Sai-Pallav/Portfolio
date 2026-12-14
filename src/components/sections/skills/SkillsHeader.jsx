import { memo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  SKILLS_BADGE_VARIANTS,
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
      {/* Badge */}
      <motion.div
        variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_BADGE_VARIANTS}
        className="inline-flex items-center gap-2 mb-[clamp(1rem,2vw,1.5rem)] px-4 py-1.5 rounded-full border border-white/[0.08] bg-white/[0.02] shadow-[inset_0_1px_1px_rgba(255,255,255,0.05),0_8px_30px_rgb(0,0,0,0.2)]"
      >
        <span className="text-[10px] md:text-xs font-mono font-semibold text-[var(--text-secondary)] tracking-[0.25em] uppercase">
          Expertise
        </span>
      </motion.div>

      {/* Heading */}
      <motion.h2
        id="skills-heading"
        variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_HEADING_VARIANTS}
        className="text-[clamp(2rem,5vw,3.75rem)] leading-[1.08] text-balance font-extrabold text-center mb-[clamp(0.75rem,2vw,1.5rem)] text-[var(--text-heading)] tracking-tighter"
      >
        Tools of the{' '}
        <span className="text-transparent bg-clip-text bg-gradient-to-br from-[var(--accent)] via-[var(--accent-hover)] to-white/50">
          Trade
        </span>
      </motion.h2>

      {/* Subtitle */}
      <motion.p
        variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_SUBTITLE_VARIANTS}
        className="text-[var(--text-secondary)] text-center text-balance max-w-2xl mx-auto mb-[clamp(1.5rem,3vw,2.5rem)] text-[clamp(1rem,2vw,1.25rem)] leading-relaxed font-light"
      >
        A comprehensive ecosystem of technologies I leverage to build
        robust, scalable, and exceptional digital experiences.
      </motion.p>
    </>
  )
})

export default SkillsHeader
