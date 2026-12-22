// Orbit geometry and animation configuration hoisted to module scope to prevent per-render allocation

export const ORBIT_DURATION_SECONDS = 35
export const ORBIT_RADII = [280, 350, 430]
export const ORBIT_DURATIONS = [ORBIT_DURATION_SECONDS, ORBIT_DURATION_SECONDS, ORBIT_DURATION_SECONDS]
export const NODE_ANGLES = [0, 120, 240]
export const ACTIVE_NODE_SCALE = 1.15
export const BEAM_NODE_OFFSET = 16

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
