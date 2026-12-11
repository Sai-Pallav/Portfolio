import { motion, useReducedMotion } from 'framer-motion'
import { memo, useId, useRef, useEffect } from 'react'

/**
 * Energy Beam - Animated laser connection from core to the experience node.
 * Uses layered translucent SVG strokes and radial gradients (zero feGaussianBlur).
 * 
 * @param {{
 *   startX: number,
 *   startY: number,
 *   endX: number,
 *   endY: number,
 *   width: number,
 *   height: number,
 *   isViewportActive?: boolean
 * }} props
 */
const EnergyBeam = memo(function EnergyBeam({ startX, startY, endX, endY, width, height, isViewportActive = true }) {
  const idSuffix = useId().replace(/:/g, '')
  const uid = `energy-beam-${idSuffix}`
  const prefersReducedMotion = Boolean(useReducedMotion())
  const isMotionPaused = prefersReducedMotion || !isViewportActive
  const svgRef = useRef(null)

  useEffect(() => {
    if (!svgRef.current) return
    if (isMotionPaused) {
      svgRef.current.pauseAnimations()
    } else {
      svgRef.current.unpauseAnimations()
    }
  }, [isMotionPaused])

  const centerX = startX
  const centerY = startY
  const targetX = endX
  const targetY = endY

  // Straight path: starts at center, ends at the node
  const beamPath = `M ${centerX} ${centerY} L ${targetX} ${targetY}`

  return (
    <motion.svg
      ref={svgRef}
      className="absolute inset-0 pointer-events-none"
      viewBox={`0 0 ${width} ${height}`}
      style={{
        width: '100%',
        height: '100%',
        zIndex: 35,
        overflow: 'visible'
      }}
      aria-hidden="true"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
    >
      <defs>
        {/* Beam gradient - stronger at core, fading at node */}
        <linearGradient
          id={`beamGradient-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={centerX}
          y1={centerY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="1" />
          <stop offset="40%" stopColor="var(--accent)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.3" />
        </linearGradient>

        {/* Wide bloom gradient - soft outer aura without SVG blur filters */}
        <linearGradient
          id={`beamBloom-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={centerX}
          y1={centerY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0.32" />
          <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--accent-dim)" stopOpacity="0.06" />
        </linearGradient>

        {/* Pulse radial gradient */}
        <radialGradient id={`pulseGradient-${uid}`}>
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="35%" stopColor="var(--accent-hover)" stopOpacity="0.85" />
          <stop offset="70%" stopColor="var(--accent)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>

        {/* Secondary pulse radial gradient */}
        <radialGradient id={`pulseSecondaryGradient-${uid}`}>
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0.95" />
          <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>

        {/* Soft halo around emitter / target dots */}
        <radialGradient id={`dotGlow-${uid}`}>
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0.7" />
          <stop offset="45%" stopColor="var(--accent)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer diffuse bloom layer */}
      <motion.path
        d={beamPath}
        stroke={`url(#beamBloom-${uid})`}
        strokeWidth="12"
        fill="none"
        strokeLinecap="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, ease: "easeOut" }}
      />

      {/* Mid soft halo layer */}
      <motion.path
        d={beamPath}
        stroke="var(--accent)"
        strokeWidth="7"
        strokeOpacity="0.18"
        fill="none"
        strokeLinecap="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, ease: "easeOut" }}
      />

      {/* Mid glow layer (ambient laser color) */}
      <motion.path
        d={beamPath}
        stroke={`url(#beamGradient-${uid})`}
        strokeWidth="3.5"
        strokeOpacity="0.7"
        fill="none"
        strokeLinecap="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.36, ease: "easeOut", delay: 0.02 }}
      />

      {/* Inner hot core (high intensity laser center) */}
      <motion.path
        d={beamPath}
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeOpacity="0.95"
        fill="none"
        strokeLinecap="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.32, ease: "easeOut", delay: 0.04 }}
      />

      {/* Energy pulse 1 traveling along beam */}
      <motion.circle
        r="7"
        fill={`url(#pulseGradient-${uid})`}
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={isMotionPaused ? { opacity: 0 } : { opacity: [0, 1, 1, 0] }}
        transition={isMotionPaused ? { duration: 0 } : {
          duration: 1.8,
          repeat: Infinity,
          ease: "linear"
        }}
      >
        <animateMotion
          dur="1.8s"
          repeatCount="indefinite"
          path={beamPath}
        />
      </motion.circle>

      {/* Energy pulse 2 (staggered delay) */}
      <motion.circle
        r="5.5"
        fill={`url(#pulseSecondaryGradient-${uid})`}
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={isMotionPaused ? { opacity: 0 } : { opacity: [0, 0.85, 0.85, 0] }}
        transition={isMotionPaused ? { duration: 0 } : {
          duration: 1.8,
          repeat: Infinity,
          ease: "linear"
        }}
      >
        <animateMotion
          dur="1.8s"
          begin="0.9s"
          repeatCount="indefinite"
          path={beamPath}
        />
      </motion.circle>

      {/* Node endpoint - reticle group centered at targetX, targetY */}
      <g transform={`translate(${targetX}, ${targetY})`}>
        {/* Soft radial glow under endpoint dot */}
        <circle cx={0} cy={0} r="8" fill={`url(#dotGlow-${uid})`} />

        {/* Rotating tech reticle */}
        <motion.circle
          cx={0}
          cy={0}
          r="9"
          stroke="var(--accent)"
          strokeWidth="1"
          strokeDasharray="4 2"
          strokeOpacity="0.8"
          fill="none"
          initial={prefersReducedMotion ? false : { scale: 0, opacity: 0 }}
          animate={isMotionPaused ? { scale: 1, opacity: 1, rotate: 0 } : { scale: 1, opacity: 1, rotate: 360 }}
          transition={isMotionPaused ? { duration: 0 } : {
            scale: { duration: 0.3 },
            opacity: { duration: 0.3 },
            rotate: { duration: 8, repeat: Infinity, ease: "linear" }
          }}
        />

        {/* Counter-rotating inner circular reticle (anti-clockwise) */}
        <motion.circle
          cx={0}
          cy={0}
          r="5.5"
          stroke="var(--accent-hover)"
          strokeWidth="0.8"
          strokeDasharray="3 2"
          strokeOpacity="0.75"
          fill="none"
          initial={prefersReducedMotion ? false : { scale: 0, opacity: 0 }}
          animate={isMotionPaused ? { scale: 1, opacity: 0.75, rotate: 0 } : { scale: 1, opacity: [0.4, 0.85, 0.4], rotate: -360 }}
          transition={isMotionPaused ? { duration: 0 } : {
            scale: { duration: 0.3 },
            opacity: { duration: 2.5, repeat: Infinity, ease: "easeInOut" },
            rotate: { duration: 6, repeat: Infinity, ease: "linear" }
          }}
        />

        {/* Center micro target dot */}
        <motion.circle
          cx={0}
          cy={0}
          r="3"
          fill="#ffffff"
          stroke="var(--accent)"
          strokeWidth="1.2"
          initial={prefersReducedMotion ? false : { scale: 0 }}
          animate={isMotionPaused ? { scale: 1 } : { scale: [1, 1.25, 1] }}
          transition={isMotionPaused ? { duration: 0 } : {
            scale: { duration: 2, repeat: Infinity, ease: "easeInOut" }
          }}
        />
      </g>

      {/* Core emission group centered at centerX, centerY */}
      <g transform={`translate(${centerX}, ${centerY})`}>
        {/* Soft radial glow under core emission dot */}
        <circle cx={0} cy={0} r="11" fill={`url(#dotGlow-${uid})`} />

        {/* Outer energy ring */}
        <motion.circle
          cx={0}
          cy={0}
          r="12"
          stroke="var(--accent)"
          strokeWidth="1"
          strokeOpacity="0.4"
          fill="none"
          animate={isMotionPaused ? { scale: 1, opacity: 0.35 } : {
            scale: [1, 1.35, 1],
            opacity: [0.1, 0.5, 0.1]
          }}
          transition={isMotionPaused ? { duration: 0 } : {
            duration: 2.2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />

        {/* Center pulsing dot */}
        <motion.circle
          cx={0}
          cy={0}
          r="5"
          fill="#ffffff"
          stroke="var(--accent)"
          strokeWidth="1.8"
          animate={isMotionPaused ? { scale: 1 } : {
            scale: [1, 1.2, 1]
          }}
          transition={isMotionPaused ? { duration: 0 } : {
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      </g>
    </motion.svg>
  )
})

export default EnergyBeam
