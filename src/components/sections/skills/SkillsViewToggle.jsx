import { memo, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { SKILLS_TOGGLE_VARIANTS } from './skillsConfig'

const VIEW_OPTIONS = [
  { id: '3d', label: '3D Canvas' },
  { id: 'grid', label: 'Grid View' },
]

const REDUCED_STATIC_VARIANTS = {
  hidden: { opacity: 1, scale: 1, y: 0 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0 } },
}

/**
 * View switcher pill bar between 3D Marquee and Grid views.
 *
 * @param {{ view: '3d' | 'grid', onViewChange: (view: '3d' | 'grid') => void }} props
 */
const SkillsViewToggle = memo(function SkillsViewToggle({ view, onViewChange }) {
  const prefersReducedMotion = Boolean(useReducedMotion())
  const tabRefs = useRef({})

  const handleKeyDown = (e, currentIndex) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const delta = e.key === 'ArrowRight' ? 1 : -1
    const nextIndex = (currentIndex + delta + VIEW_OPTIONS.length) % VIEW_OPTIONS.length
    const nextOption = VIEW_OPTIONS[nextIndex]
    onViewChange(nextOption.id)
    tabRefs.current[nextOption.id]?.focus()
  }

  const activeIndex = Math.max(
    0,
    VIEW_OPTIONS.findIndex((option) => option.id === view),
  )

  return (
    <motion.div
      role="tablist"
      aria-label="Skills display view"
      variants={prefersReducedMotion ? REDUCED_STATIC_VARIANTS : SKILLS_TOGGLE_VARIANTS}
      className="flex w-[clamp(11rem,22vw,12.5rem)] max-w-full items-center relative bg-[var(--bg-surface)]/60 border border-white/[0.06] p-1 rounded-full backdrop-blur-xl mb-[clamp(1.25rem,4vw,3.5rem)] shadow-[inset_0_1px_1px_rgba(255,255,255,0.02),0_12px_40px_rgba(0,0,0,0.5)]"
    >
      <div role="presentation" className="relative grid w-full grid-cols-2 items-center">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1/2 z-0 pointer-events-none transition-transform duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none will-change-transform"
          style={{
            transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            transitionDuration: prefersReducedMotion ? '0ms' : undefined,
          }}
        >
          <div className="absolute inset-0.5 rounded-full bg-[#FAFAFA] shadow-[0_4px_12px_rgba(0,0,0,0.25)]" />
        </div>
        {VIEW_OPTIONS.map(({ id, label }, index) => {
          const isActive = view === id
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el
              }}
              type="button"
              role="tab"
              id={`skills-tab-${id}`}
              aria-selected={isActive}
              aria-controls={`skills-panel-${id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onViewChange(id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className="relative z-10 min-h-10 [@media(pointer:coarse)]:min-h-11 py-2 text-[11px] font-bold uppercase tracking-wider text-center whitespace-nowrap transition-colors duration-[250ms] motion-reduce:transition-none rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                color: isActive ? 'var(--bg)' : 'var(--text-secondary)',
                transitionDuration: prefersReducedMotion ? '0ms' : undefined,
              }}
            >
              {label}
            </button>
          )
        })}
      </div>
    </motion.div>
  )
})

export default SkillsViewToggle
