import { memo, useLayoutEffect, useRef } from 'react'
import { motion, useAnimationControls, useInView } from 'framer-motion'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'

const DECORATIVE_TEXT = "I specialize in backend engineering—API development, database design, and system architecture. Right now I'm looking for 2027 software engineering roles and impactful internship opportunities at scale. Whether you have a technical question, a project idea, or an open role, reach out. I'll get back to you within a day."

const resting = { opacity: 1, y: 0 }

function useHeroEntry(reducedMotion, delay) {
  const ref = useRef(null)
  const visible = useInView(ref, { once: true, margin: '-100px' })
  const controls = useAnimationControls()

  useLayoutEffect(() => {
    if (reducedMotion) {
      // Changing the duration alone leaves an in-flight entrance running.
      controls.stop()
      controls.set(resting)
    } else if (visible) {
      controls.start(resting)
    }
  }, [controls, reducedMotion, visible])

  return {
    ref,
    initial: reducedMotion ? resting : { opacity: 0, y: 25 },
    animate: controls,
    transition: reducedMotion
      ? { duration: 0 }
      : { duration: 0.6, ease: [0.16, 1, 0.3, 1], delay },
  }
}

export default memo(function ContactHero() {
  const reducedMotion = useShellReducedMotion()
  const heading = useHeroEntry(reducedMotion, 0.1)
  const paragraph = useHeroEntry(reducedMotion, 0.25)

  return (
    <div className="contact-hero w-full relative z-20 flex flex-col items-center">
      <div className="flex flex-col items-start max-w-full text-left">
        <motion.h2
          id="contact-heading"
          tabIndex={-1}
          {...heading}
          className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold leading-[1.1] tracking-tight mb-6 focus:outline-none"
        >
          <span className="bg-gradient-to-r from-primary via-accent to-accent-hover bg-clip-text text-transparent filter drop-shadow-[0_0_25px_var(--accent-dim)]">
            Engineering Scalable Systems{' '}
          </span>
          <span className="bg-gradient-to-r from-accent-hover via-accent to-primary bg-clip-text text-transparent filter drop-shadow-[0_0_25px_var(--accent-dim)]">
            into Reality
          </span>
        </motion.h2>

        <motion.p
          {...paragraph}
          className="text-[15px] md:text-[16px] leading-relaxed text-[color-mix(in_srgb,var(--text-primary)_75%,transparent)] font-normal w-full text-left max-w-3xl"
        >
          {DECORATIVE_TEXT}
        </motion.p>
      </div>
    </div>
  )
})
