import { motion, useReducedMotion } from 'framer-motion'
import { memo, useId, useRef, useEffect } from 'react'

/**
 * Energy Beam - Animated laser connection from core to the experience node.
 * Uses userSpaceOnUse feathered Gaussian blur glow filters, smooth origin/socket
 * alpha tapers, and unclipped radial traveling pulses.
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

  // Straight path: starts at center, ends at the node socket
  const beamPath = `M ${centerX} ${centerY} L ${targetX} ${targetY}`

  // Generous userSpaceOnUse filter bounds so diagonal/vertical/horizontal strokes
  // and Gaussian blur tails never clip against a tight bounding box.
  const filterPad = 80
  const filterX = -filterPad
  const filterY = -filterPad
  const filterW = Math.max(width, 1) + filterPad * 2
  const filterH = Math.max(height, 1) + filterPad * 2

  return (
    <motion.svg
      ref={svgRef}
      className="absolute inset-0 pointer-events-none"
      viewBox={`0 0 ${width} ${height}`}
      style={{
        width: '100%',
        height: '100%',
        zIndex: 20,
        overflow: 'visible'
      }}
      aria-hidden="true"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
    >
      <defs>
        {/* Wide feathered glow filter (eliminates hard parallel ribbon edges) */}
        <filter
          id={`beamGlowWide-${uid}`}
          filterUnits="userSpaceOnUse"
          x={filterX}
          y={filterY}
          width={filterW}
          height={filterH}
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" />
        </filter>

        {/* Mid soft plasma sheath filter */}
        <filter
          id={`beamGlowMid-${uid}`}
          filterUnits="userSpaceOnUse"
          x={filterX}
          y={filterY}
          width={filterW}
          height={filterH}
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" />
        </filter>

        {/* Beam core sheath gradient - fades smoothly out of the orb's outer rim & into socket */}
        <linearGradient
          id={`beamGradient-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={centerX}
          y1={centerY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="28%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="44%" stopColor="var(--accent)" stopOpacity="0.88" />
          <stop offset="80%" stopColor="var(--accent)" stopOpacity="0.78" />
          <stop offset="94%" stopColor="var(--accent)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>

        {/* Inner hot laser core gradient - zero seam inside the translucent core orb rim */}
        <linearGradient
          id={`beamHotCore-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={centerX}
          y1={centerY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="32%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="46%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="84%" stopColor="#ffffff" stopOpacity="0.86" />
          <stop offset="95%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        {/* Wide bloom gradient - soft feathered aura tapering cleanly at origin & socket */}
        <linearGradient
          id={`beamBloom-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={centerX}
          y1={centerY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0" />
          <stop offset="26%" stopColor="var(--accent-hover)" stopOpacity="0" />
          <stop offset="44%" stopColor="var(--accent-hover)" stopOpacity="0.32" />
          <stop offset="66%" stopColor="var(--accent)" stopOpacity="0.22" />
          <stop offset="90%" stopColor="var(--accent)" stopOpacity="0.08" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>

        {/* Pulse radial gradient - smooth uninterrupted circular aura to 0% alpha */}
        <radialGradient id={`pulseGradient-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="22%" stopColor="var(--accent-hover)" stopOpacity="0.85" />
          <stop offset="52%" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="80%" stopColor="var(--accent)" stopOpacity="0.08" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>

        {/* Secondary pulse radial gradient */}
        <radialGradient id={`pulseSecondaryGradient-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0.9" />
          <stop offset="36%" stopColor="var(--accent)" stopOpacity="0.42" />
          <stop offset="72%" stopColor="var(--accent)" stopOpacity="0.1" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>

        {/* Soft halo around target socket */}
        <radialGradient id={`dotGlow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent-hover)" stopOpacity="0.72" />
          <stop offset="45%" stopColor="var(--accent)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Wide feathered outer bloom (softly dissipates to 0% opacity, no hard ribbon edges) */}
      <motion.path
        d={beamPath}
        stroke={`url(#beamBloom-${uid})`}
        strokeWidth="8"
        fill="none"
        strokeLinecap="round"
        filter={`url(#beamGlowWide-${uid})`}
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, ease: "easeOut" }}
      />

      {/* Mid soft atmospheric glow */}
      <motion.path
        d={beamPath}
        stroke={`url(#beamGradient-${uid})`}
        strokeWidth="3.2"
        strokeOpacity="0.65"
        fill="none"
        strokeLinecap="round"
        filter={`url(#beamGlowMid-${uid})`}
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.36, ease: "easeOut", delay: 0.02 }}
      />

      {/* Inner hot core (crisp laser center, softly masked inside orb) */}
      <motion.path
        d={beamPath}
        stroke={`url(#beamHotCore-${uid})`}
        strokeWidth="1.25"
        fill="none"
        strokeLinecap="round"
        initial={prefersReducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.32, ease: "easeOut", delay: 0.04 }}
      />

      {/* Energy pulse 1 traveling along beam (unclipped smooth circular aura) */}
      <motion.circle
        r="11"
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
        r="8.5"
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
    </motion.svg>
  )
})

export default EnergyBeam
