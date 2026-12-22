// Static animation variants, springs, and geometry configuration hoisted to module scope

/**
 * Shared cubic-bezier easing curve used across Skills entrance and reveal transitions.
 * @type {readonly [number, number, number, number]}
 */
export const SKILLS_EASE_OUT = [0.16, 1, 0.3, 1]

/**
 * Viewport intersection configuration for the Skills section entrance (`Skills.jsx`).
 * @type {{ once: boolean, margin: string }}
 */
export const SKILLS_SECTION_VIEWPORT = {
  once: true,
  margin: '-60px 0px',
}

/**
 * Parent container stagger variants for the Skills section (`Skills.jsx`).
 */
export const SKILLS_CONTAINER_VARIANTS = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.12 },
  },
}

/**
 * Badge entrance variants (`Skills.jsx`).
 */
export const SKILLS_BADGE_VARIANTS = {
  hidden: { opacity: 0, scale: 0.94, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.6, ease: SKILLS_EASE_OUT },
  },
}

/**
 * Section heading entrance variants (`Skills.jsx`).
 */
export const SKILLS_HEADING_VARIANTS = {
  hidden: { opacity: 0, y: 25 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: SKILLS_EASE_OUT },
  },
}

/**
 * Section subtitle entrance variants (`Skills.jsx`).
 */
export const SKILLS_SUBTITLE_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: SKILLS_EASE_OUT },
  },
}

/**
 * View-switcher pill bar entrance variants (`Skills.jsx`).
 */
export const SKILLS_TOGGLE_VARIANTS = {
  hidden: { opacity: 0, scale: 0.96, y: 15 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.6, ease: SKILLS_EASE_OUT },
  },
}

/**
 * Main display wrapper entrance variants (`Skills.jsx`).
 */
export const SKILLS_DISPLAY_VARIANTS = {
  hidden: { opacity: 0, scale: 0.96, y: 30 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 1.2, ease: SKILLS_EASE_OUT },
  },
}

/**
 * Grid container stagger variants (`SkillsGrid.jsx`).
 */
export const GRID_CONTAINER_VARIANTS = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
}

/**
 * Grid category card entrance variants (`SkillsGrid.jsx`).
 */
export const GRID_CATEGORY_CARD_VARIANTS = {
  hidden: { opacity: 0, y: 30, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.6, ease: SKILLS_EASE_OUT },
  },
}

/**
 * Marquee scroll speed, geometry, and timing constants (`3d-marquee.jsx`).
 * Unused `HOVER_DURATION` from the legacy file is intentionally omitted.
 */
export const MARQUEE_SCROLL_CONFIG = {
  SPEED_PX_PER_S: 40,
  TILE_SIZE: 160,
  TILE_GAP: 60,
}

/**
 * Default alternating vertical scroll direction multipliers for the 5 marquee columns.
 * @type {readonly number[]}
 */
export const DEFAULT_DIRECTION_PATTERN = [-1, 1, -1, 1, -1]

/**
 * Vertical `top` offsets (in px) for the 5 floating column header pills (`-360 + i * 114`).
 * @type {readonly number[]}
 */
export const MARQUEE_HEADER_OFFSETS = Array.from(
  { length: 5 },
  (_, i) => -360 + i * 114,
)

/**
 * Spring configuration shared by the marquee cursor-following tooltip (`3d-marquee.jsx`).
 */
export const MARQUEE_TOOLTIP_SPRING = {
  type: 'spring',
  mass: 0.8,
  stiffness: 250,
  damping: 22,
}

/**
 * Viewport intersection configuration for marquee scroll trigger (`3d-marquee.jsx`).
 * @type {{ margin: string }}
 */
export const MARQUEE_VIEWPORT_CONFIG = {
  margin: '100px 0px',
}

/**
 * One-time viewport approach intersection configuration for eager icon loading (`3d-marquee.jsx`).
 * @type {{ once: boolean, margin: string }}
 */
export const MARQUEE_PRELOAD_VIEWPORT = {
  once: true,
  margin: '400px 0px',
}

/**
 * Tooltip viewport bounds: horizontal clamping, card height, and the top zone
 * reserved for the floating nav (`3d-marquee.jsx`).
 */
export const MARQUEE_TOOLTIP_BOUNDS = {
  HALF_WIDTH: 140,
  EDGE_PADDING: 10,
  HEIGHT: 116,
  TOP_SAFE_AREA: 76,
  TILE_GAP: 16,
}

/**
 * Floating tooltip animate/transition configuration (`3d-marquee.jsx`).
 */
export const MARQUEE_TOOLTIP_VARIANTS = {
  hidden: { opacity: 0, scale: 0.94 },
  visible: { opacity: 1, scale: 1 },
}

export const MARQUEE_TOOLTIP_TRANSITION = {
  duration: 0.2,
  ease: SKILLS_EASE_OUT,
}
