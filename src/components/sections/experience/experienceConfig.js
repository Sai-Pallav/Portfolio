// Orbit geometry and animation configuration hoisted to module scope to prevent per-render allocation

export const ORBIT_DURATION_SECONDS = 35
export const ORBIT_RADII = [280, 350, 430]
export const ORBIT_DURATIONS = [ORBIT_DURATION_SECONDS, ORBIT_DURATION_SECONDS, ORBIT_DURATION_SECONDS]
export const NODE_ANGLES = [0, 120, 240]
export const ACTIVE_NODE_SCALE = 1.15
export const BEAM_NODE_OFFSET = 16

// First-click warm-up: each stage draws its real effect once at an imperceptible opacity, in small
// steps so shader compilation is spread over many frames instead of one long freeze.
// Beam: 5 layers appear one per step, plus 2 steps for the last ones to reach their final state.
// Panel: surface and content, then top edge, bottom edge, background glow and the entrance scale.
// Ring: a single dashed ring. Node: one step per state below, never above the real active scale. The
// dimmed state is held twice, since one step is sometimes too short for it to be drawn. The last state
// repeats, because a glow that first appears at full size compiles one more shader.
export const WARMUP_NODE_STATES = [
  { isActive: true, scale: 1, glowOpacity: 0.4 },
  { isActive: true, scale: 1.12, glowOpacity: 0.4 },
  { isActive: true, scale: ACTIVE_NODE_SCALE, glowOpacity: 1 },
  { isActive: false, scale: 0.85, glowOpacity: 0 },
  { isActive: false, scale: 0.85, glowOpacity: 0 },
  { isActive: true, scale: ACTIVE_NODE_SCALE, glowOpacity: 1 },
]
export const WARMUP_STAGES = [
  { name: 'beam', steps: 7 },
  { name: 'panel', steps: 5 },
  { name: 'ring', steps: 1 },
  { name: 'node', steps: WARMUP_NODE_STATES.length },
]
// Opacity must stay above zero, because the browser skips drawing fully transparent layers.
export const WARMUP_OPACITY = 0.004
export const WARMUP_SETTLE_MS = 300
export const WARMUP_GAP_MS = 200
export const WARMUP_STEP_MS = 60
export const WARMUP_STEP_FRAMES = 3
export const WARMUP_HOLD_MS = 120

// Sample point on the node orbit at 30 degrees, as a fraction of the orbit box: the beam's end and the
// node's centre. Diagonal like almost every real beam, since axis-aligned lines can take a different
// GPU path.
export const WARMUP_ORBIT_POINT = { x: 0.879, y: 0.719 }

// Slightly rotated shapes compile different shaders from upright ones. The real ring is always turning,
// and the counter-rotation of the real nodes never cancels out exactly.
export const WARMUP_RING_ANGLE = -10
export const WARMUP_NODE_ANGLE = 0.7

export const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.2,
    },
  },
}

export const itemVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: [0.16, 1, 0.3, 1],
    },
  },
}

export const orbitSystemVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.2,
    },
  },
}

export const coreVariants = {
  hidden: { scale: 0, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: {
      duration: 0.8,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
}

export const ringVariants = {
  hidden: { scale: 0, opacity: 0 },
  visible: (i) => ({
    scale: 1,
    opacity: 1,
    transition: {
      duration: 0.8,
      delay: 0.3 + i * 0.15,
      ease: [0.16, 1, 0.3, 1],
    },
  }),
}
