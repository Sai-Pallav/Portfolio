import { motion, useReducedMotion } from 'framer-motion'
import { memo } from 'react'
import { ACTIVE_NODE_SCALE } from './experienceConfig'

/**
 * Experience Node - Orbiting capsule representing a career milestone.
 * Features glassmorphic design with magnetic hover effects.
 *
 * `isWarmup` holds the active or dimmed look still at the given scale and glow. The caller supplies
 * the inert, near-transparent wrapper.
 * 
 * @param {{
 *   exp: import('@/data/experience').ExperienceItem,
 *   index: number,
 *   isActive: boolean,
 *   isDimmed: boolean,
 *   onSelect?: (index: number) => void,
 *   nodeRef?: React.Ref,
 *   isWarmup?: boolean,
 *   warmupScale?: number,
 *   warmupGlowOpacity?: number
 * }} props
 */
const ExperienceNode = memo(function ExperienceNode({
  exp,
  index,
  isActive,
  isDimmed = false,
  onSelect,
  nodeRef,
  isWarmup = false,
  warmupScale = 1,
  warmupGlowOpacity = 1
}) {
  // A warm-up node takes the reduced-motion path, which already shows every state without animating
  const prefersReducedMotion = Boolean(useReducedMotion()) || isWarmup

  return (
    <motion.button
      ref={nodeRef}
      onClick={() => onSelect?.(index)}
      className={`w-48 md:w-56 group ${isDimmed ? 'opacity-15 pointer-events-none' : ''} ${isActive ? 'cursor-default' : 'cursor-pointer'}`}
      style={isActive && (isWarmup || !prefersReducedMotion) ? { willChange: 'transform, opacity' } : undefined}
      animate={{
        scale: isWarmup ? warmupScale : isDimmed ? 0.85 : (isActive ? ACTIVE_NODE_SCALE : 1),
        opacity: isDimmed ? 0.15 : (isActive ? 1 : 0.75)
      }}
      transition={prefersReducedMotion ? { duration: 0 } : {
        scale: {
          type: 'spring',
          stiffness: 280,
          damping: 24,
          mass: 0.8
        },
        opacity: {
          duration: 0.35,
          ease: 'easeInOut'
        }
      }}
      whileHover={
        isDimmed || prefersReducedMotion
          ? undefined
          : {
            scale: isActive ? ACTIVE_NODE_SCALE : 1.1,
            opacity: 1,
            transition: {
              type: 'spring',
              stiffness: 280,
              damping: 24,
              mass: 0.8
            }
          }
      }
      whileTap={
        isDimmed || prefersReducedMotion
          ? undefined
          : {
            scale: isActive ? ACTIVE_NODE_SCALE : 1.05,
            transition: {
              type: 'spring',
              stiffness: 350,
              damping: 25
            }
          }
      }
      aria-label={`View details for ${exp.role} at ${exp.company}`}
      aria-expanded={isActive}
      disabled={isDimmed}
    >
      {/* Node card */}
      <div
        className={`relative overflow-hidden rounded-2xl backdrop-blur-md border shadow-2xl transition-[border-color,background-color,box-shadow] duration-300 ease-out ${isActive
          ? 'bg-[color-mix(in_srgb,var(--bg-surface)_94%,transparent)] border-accent/60 shadow-[0_0_35px_var(--accent-dim)]'
          : `bg-[color-mix(in_srgb,var(--bg-surface)_86%,transparent)] border-white/20 ${isDimmed ? '' : 'group-hover:border-accent/60 group-hover:shadow-accent/30'}`
          }`}
      >

        {/* Glow effect when active */}
        {isActive && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: isWarmup ? warmupGlowOpacity : 1 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.4, ease: 'easeOut' }}
            className="absolute inset-0 rounded-2xl"
            style={{
              boxShadow: '0 0 40px var(--accent), inset 0 0 20px var(--accent)',
              opacity: 0.4,
              // The real glow has its own GPU layer only while it fades in
              ...(isWarmup && warmupGlowOpacity < 1 ? { willChange: 'opacity' } : {})
            }}
            aria-hidden="true"
          />
        )}

        {/* Content */}
        <div className="relative p-4 flex items-center gap-3">
          {/* Icon */}
          <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-accent/40 to-accent-hover/40 flex items-center justify-center flex-shrink-0 border border-accent/30 shadow-lg shadow-accent/20">
            <span className="text-2xl">{exp.icon || '💼'}</span>

            {/* Pulse ring on active */}
            {isActive && (
              <motion.div
                animate={prefersReducedMotion ? { scale: 1, opacity: 0.5 } : {
                  scale: [1, 1.3, 1],
                  opacity: [0.6, 0, 0.6]
                }}
                transition={prefersReducedMotion ? { duration: 0 } : {
                  duration: 2,
                  repeat: Infinity
                }}
                className="absolute inset-0 rounded-xl border-2 border-accent"
                aria-hidden="true"
              />
            )}
          </div>

          {/* Text content */}
          <div className="flex-1 min-w-0 text-left">
            <h3 className="font-bold text-sm text-[var(--text-heading)] truncate">
              {exp.role}
            </h3>
            <p className="text-xs text-secondary truncate mt-0.5">
              {exp.company}
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] text-secondary/80">
                {exp.duration}
              </span>
            </div>
          </div>
        </div>

        {/* Focus indicator */}
        <div className="absolute inset-0 rounded-2xl opacity-0 group-focus-visible:opacity-100 group-focus-visible:ring-2 group-focus-visible:ring-accent group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-bg transition-opacity pointer-events-none" />
      </div>
    </motion.button>
  )
})

export default ExperienceNode
