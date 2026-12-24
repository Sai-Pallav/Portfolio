import { motion, useReducedMotion } from 'framer-motion'
import { memo, useId, useRef, useEffect } from 'react'
import { WARMUP_RING_ANGLE } from './experienceConfig'

/**
 * Orbit Ring - Circular path with subtle glow and rotation animation.
 * Creates the orbital trajectory for experience nodes.
 *
 * `isWarmup` draws only the dashed highlight ring, standing still at a slight angle. The caller
 * supplies the near-transparent wrapper.
 * 
 * @param {{
 *   radius: number,
 *   duration: number,
 *   isActive: boolean,
 *   hasActiveSelection?: boolean,
 *   isViewportActive?: boolean,
 *   isWarmup?: boolean
 * }} props
 */
const OrbitRing = memo(function OrbitRing({ 
  radius, 
  duration, 
  isActive, 
  hasActiveSelection = false,
  isViewportActive = true,
  isWarmup = false
}) {
  // SVG viewBox is 800x800, center at 400,400
  const center = 400
  const idSuffix = useId().replace(/:/g, '')
  const uid = `orbit-${radius}-${idSuffix}`
  const prefersReducedMotion = Boolean(useReducedMotion())
  const isMotionPaused = prefersReducedMotion || !isViewportActive || isWarmup
  const stillAngle = isWarmup && !prefersReducedMotion ? WARMUP_RING_ANGLE : 0
  
  // SVG path for a full circle orbit (used by animateMotion particles)
  const orbitPath = `M ${center - radius} ${center} a ${radius} ${radius} 0 1 0 ${2 * radius} 0 a ${radius} ${radius} 0 1 0 -${2 * radius} 0`
  
  const svgRef = useRef(null)
  
  // Pause SVG SMIL animations when a node is selected, off-screen, or reduced motion is requested
  useEffect(() => {
    if (svgRef.current) {
      if (hasActiveSelection || isMotionPaused) {
        svgRef.current.pauseAnimations()
      } else {
        svgRef.current.unpauseAnimations()
      }
    }
  }, [hasActiveSelection, isMotionPaused])
  
  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center pointer-events-none"
      style={{
        width: '100%',
        height: '100%',
      }}
      aria-hidden="true"
    >
      <svg
        ref={svgRef}
        viewBox="0 0 800 800"
        className="absolute"
        style={{
          width: '100%',
          height: '100%',
          maxWidth: '800px',
          maxHeight: '800px',
          overflow: 'visible'
        }}
      >
        <defs>
          {/* Gradient for orbit ring */}
          <linearGradient id={`orbitGradient-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4" />
            <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.1" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        
        {/* Main orbit path (persistent across selection changes to prevent pathLength remounts) */}
        {!isWarmup && <motion.circle
          cx={center}
          cy={center}
          r={radius}
          stroke={`url(#orbitGradient-${uid})`}
          strokeWidth={isActive ? "2" : "1"}
          fill="none"
          initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: isActive ? 0.7 : (hasActiveSelection ? 0.05 : 0.3) }}
          transition={prefersReducedMotion ? { duration: 0 } : {
            pathLength: { duration: 1.5, ease: [0.16, 1, 0.3, 1] },
            opacity: { duration: 0.4 }
          }}
        />}
        
        {/* Active highlight ring - layered bloom stroke + crisp dashed ring rotating anti-clockwise */}
        {(isActive || isWarmup) && (
          <g transform={`translate(${center}, ${center})`}>
            <motion.g
              style={{ transformOrigin: '0px 0px' }}
              initial={prefersReducedMotion || isWarmup ? false : { scale: 0.98, opacity: 0 }}
              animate={isMotionPaused ? { scale: 1, opacity: 1, rotate: stillAngle } : { 
                scale: 1, 
                opacity: 1,
                rotate: -360 
              }}
              transition={isMotionPaused ? { duration: 0 } : {
                scale: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
                opacity: { duration: 0.4 },
                rotate: { duration: duration || 35, repeat: Infinity, ease: "linear" }
              }}
            >
              <circle
                cx={0}
                cy={0}
                r={radius}
                stroke="var(--accent-hover)"
                strokeWidth="7"
                strokeOpacity="0.18"
                fill="none"
                strokeDasharray="20 10"
              />
              <circle
                cx={0}
                cy={0}
                r={radius}
                stroke="var(--accent)"
                strokeWidth="2"
                strokeOpacity="0.75"
                fill="none"
                strokeDasharray="20 10"
              />
            </motion.g>
          </g>
        )}
        
        {/* Ambient particles that actually travel along the orbit */}
        {!isWarmup && [0, 1, 2, 3].map((i) => {
          const isParticleVisible = !hasActiveSelection || isActive;
          return (
            <motion.circle
              key={i}
              fill="var(--accent)"
              r={isActive ? 2.2 : 1.6}
              animate={
                !isParticleVisible
                  ? { opacity: 0 }
                  : isMotionPaused
                    ? { opacity: isActive ? 0.45 : 0.5 }
                    : { opacity: isActive ? [0.2, 0.6, 0.2] : [0.2, 0.7, 0.2] }
              }
              transition={
                isMotionPaused
                  ? { duration: 0 }
                  : isParticleVisible
                    ? {
                        opacity: {
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut",
                          delay: i * 0.5
                        }
                      }
                    : { duration: 0.2 }
              }
            >
              <animateMotion
                dur={`${duration}s`}
                repeatCount="indefinite"
                begin={`-${(i / 4) * duration}s`}
                path={orbitPath}
              />
            </motion.circle>
          );
        })}
      </svg>
    </motion.div>
  )
})

export default OrbitRing
