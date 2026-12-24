import { forwardRef, memo, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { WARMUP_OPACITY } from './experienceConfig'

/**
 * Experience Details Panel - Pre-mounted glassmorphic drawer shell.
 * Driven purely by GPU-composited CSS keyframes for zero first-click stutter.
 *
 * `isWarmingPanel` draws the closed panel near-transparent, adding one part per `warmupStep`, because
 * a hidden panel is never rasterized and would compile its shaders on the first click. It stays
 * inert and plays no animation.
 *
 * @param {{
 *   exp: import('@/data/experience').ExperienceItem,
 *   position: 'left' | 'right',
 *   isOpen: boolean,
 *   isWarmingPanel?: boolean,
 *   warmupStep?: number
 * }} props
 */
const ExperienceDetails = memo(forwardRef(function ExperienceDetails({ exp, position, isOpen, isWarmingPanel = false, warmupStep = 0 }, ref) {
  const prefersReducedMotion = Boolean(useReducedMotion())
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen)
  const [animState, setAnimState] = useState(isOpen ? 'entering' : 'idle')

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen)
    if (prefersReducedMotion) {
      setAnimState(isOpen ? 'entering' : 'idle')
    } else if (isOpen) {
      setAnimState('entering')
    } else if (animState !== 'idle') {
      setAnimState('exiting')
    }
  }

  const handleAnimationEnd = (e) => {
    if (e.target !== e.currentTarget) return
    if (!isOpen && e.animationName === 'exp-details-exit') {
      setAnimState('idle')
    }
  }

  const isVisible = animState !== 'idle'
  const shouldShow = prefersReducedMotion ? isOpen : isVisible
  const animClass = prefersReducedMotion
    ? ''
    : animState === 'entering'
      ? 'exp-details-enter'
      : animState === 'exiting'
        ? 'exp-details-exit'
        : ''
  const hiddenUntilStep = (step) => isWarmingPanel && warmupStep < step ? 'invisible' : ''
  // The real entrance scales the panel while its content animates on separate GPU layers, which needs
  // two more shaders. A layered content box and a fixed scale reproduce that without animating.
  const isContentLayered = isWarmingPanel && warmupStep >= 3
  const isEntranceScaled = isWarmingPanel && warmupStep >= 5
  const staggerClass = !prefersReducedMotion && animState === 'entering' ? 'exp-details-stagger' : ''

  return (
    <div
      onAnimationEnd={handleAnimationEnd}
      aria-hidden={!isOpen}
      inert={!isOpen}
      data-experience-warmup={isWarmingPanel ? 'panel' : undefined}
      className={`absolute top-[0%] md:top-[1%] lg:top-[2%] w-full max-w-[390px] md:max-w-[420px] lg:max-w-[440px] ${animClass} ${
        isOpen ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        left: position === 'right' ? 'auto' : '0%',
        right: position === 'right' ? '0%' : 'auto',
        zIndex: 60,
        contain: 'layout style',
        visibility: shouldShow || isWarmingPanel ? 'visible' : 'hidden',
        opacity: isWarmingPanel
          ? WARMUP_OPACITY
          : prefersReducedMotion ? (isOpen ? 1 : 0) : (animState === 'idle' ? 0 : undefined),
        transform: isEntranceScaled ? 'scale(0.98)' : undefined,
        willChange: !prefersReducedMotion && (animState !== 'idle' || isWarmingPanel) ? 'transform, opacity' : 'auto',
        '--slide-enter-x': position === 'right' ? '30px' : '-30px',
        '--slide-exit-x': position === 'right' ? '15px' : '-15px',
      }}
    >
      {/* Main panel */}
      <div
        ref={ref}
        tabIndex={-1}
        className="relative overflow-x-hidden overflow-y-auto rounded-3xl exp-details-surface backdrop-blur-md border border-[color-mix(in_srgb,var(--accent)_22%,rgba(255,255,255,0.12))] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),0_0_40px_var(--accent-dim)] outline-none focus-visible:ring-2 focus-visible:ring-accent/50 transition-[box-shadow,border-color] duration-200 max-h-[88vh]"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(255, 255, 255, 0.15) transparent'
        }}
      >
        {/* Top edge highlight */}
        <div
          className={`absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-35 pointer-events-none ${hiddenUntilStep(2)}`}
          aria-hidden="true"
        />

        {/* Ambient background lighting */}
        <div
          className={`absolute inset-0 pointer-events-none ${hiddenUntilStep(4)}`}
          style={{
            background: `
              radial-gradient(ellipse 90% 60% at 0% 0%, color-mix(in srgb, var(--accent) 15%, transparent) 0%, transparent 60%),
              radial-gradient(ellipse 70% 50% at 100% 100%, color-mix(in srgb, var(--accent-secondary, var(--accent)) 10%, transparent) 0%, transparent 50%)
            `
          }}
        />

        {/* Content Container */}
        <div
          className="relative p-6 sm:p-7 space-y-5"
          style={isContentLayered ? { willChange: 'transform' } : undefined}
        >
          {/* Header Section */}
          <div
            className={`space-y-2 ${staggerClass}`}
            style={staggerClass ? { animationDelay: '0.05s' } : undefined}
          >
            <div className="flex items-center gap-2.5">
              <span className="text-2xl flex-shrink-0">
                {exp.icon || '💼'}
              </span>
            </div>

            <h3 className="font-heading text-xl sm:text-2xl font-bold text-[var(--text-heading)] leading-snug tracking-tight">
              {exp.role}
            </h3>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
              <span className="text-[var(--accent)] font-semibold">
                {exp.company}
              </span>
              <span className="text-white/30">·</span>
              <span className="text-[var(--text-secondary)] font-mono text-xs">
                {exp.duration}
              </span>
            </div>
          </div>

          {/* Divider */}
          <div
            className="h-[1px] w-full"
            style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.1) 15%, rgba(255, 255, 255, 0.1) 85%, transparent 100%)' }}
            aria-hidden="true"
          />

          {/* Key Achievements */}
          {exp.bullets && exp.bullets.length > 0 && (
            <div
              className={`space-y-2.5 ${staggerClass}`}
              style={staggerClass ? { animationDelay: '0.09s' } : undefined}
            >
              <h4 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Key Contributions & Impact
              </h4>
              <ul className="space-y-2.5">
                {exp.bullets.map((bullet, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-[13px] sm:text-[13.5px] leading-relaxed text-white/80"
                  >
                    <span className="text-[var(--accent)] font-bold text-sm mt-0.5 flex-shrink-0 leading-none">▸</span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Project Impact Cards Grid */}
          {exp.projects && exp.projects.length > 0 && (
            <div
              className={`space-y-2 ${staggerClass}`}
              style={staggerClass ? { animationDelay: '0.13s' } : undefined}
            >
              <h4 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Key Highlights
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {exp.projects.map((project) => (
                  <div
                    key={project.name}
                    className="flex flex-col justify-center p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/[0.12] transition-colors"
                  >
                    <span className="text-xs font-medium text-white/90 truncate">
                      {project.name}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--accent)] font-semibold mt-0.5">
                      {project.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tech Stack */}
          {exp.tech && exp.tech.length > 0 && (
            <div
              className={`space-y-2 pt-1 ${staggerClass}`}
              style={staggerClass ? { animationDelay: '0.17s' } : undefined}
            >
              <h4 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Technologies
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {exp.tech.map((tech) => (
                  <span
                    key={tech}
                    className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] text-white/75 hover:border-[var(--accent)]/40 hover:text-[var(--accent)] transition-colors cursor-default"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom edge glow */}
        <div
          className={`absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-40 ${hiddenUntilStep(3)}`}
          aria-hidden="true"
        />
      </div>
    </div>
  )
}))

export default ExperienceDetails
