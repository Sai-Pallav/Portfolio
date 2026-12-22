/** @type {Record<import('../../../data/projects.js').ProjectFilterKey, string>} */
export const PROJECT_CATEGORY_LABELS = {
  all: 'All Work',
  fullstack: 'Full Stack',
  systems: 'Systems',
}

/** @type {import('../../../data/projects.js').ProjectCategoryFilter[]} */
export const PROJECT_CATEGORIES = [
  { id: 'all', label: PROJECT_CATEGORY_LABELS.all },
  { id: 'fullstack', label: PROJECT_CATEGORY_LABELS.fullstack },
  { id: 'systems', label: PROJECT_CATEGORY_LABELS.systems },
]

/** @type {Record<import('../../../data/projects.js').ProjectCategory | 'fallback', { label: string, icon: 'bolt' | 'gear' | null }>} */
export const MOBILE_CATEGORY_BADGES = {
  fullstack: { label: PROJECT_CATEGORY_LABELS.fullstack, icon: 'bolt' },
  systems: { label: PROJECT_CATEGORY_LABELS.systems, icon: 'gear' },
  fallback: { label: 'Project', icon: null },
}

export const MOBILE_TAG_LIMIT = 4
export const PROJECTS_MOBILE_BREAKPOINT = 768
export const PROJECTS_RESIZE_DEBOUNCE_MS = 150
export const PROJECTS_SCROLL_REFRESH_DEBOUNCE_MS = 600
export const PROJECT_BG_APPROACH_MARGIN = '300px 0px'
export const PROJECT_BG_SETTLE_DELAY_MS = 300
export const PROJECT_BG_PROMOTION_IDLE_MS = 200

export const BRANCH_WIDTH = 80

export const TIMELINE_GEOMETRY = {
  HEADER_SPACING: 90,
  ITEM_GAP: 1000,
  DESKTOP_BOTTOM_BUFFER: 800,
  FALLBACK_CARD_CENTER_Y: 315,
  MOBILE_FALLBACK_CARD_HEIGHT: 500,
  MOBILE_FALLBACK_GAP: 112,
  MOBILE_FALLBACK_PADDING: 24,
  OUTER_GUTTER: 'clamp(16px, calc(18vw - 122px), 90px)',
  DESKTOP_BRANCH_HEIGHT: 6,
  MOBILE_BRANCH_WIDTH: 29,
  MOBILE_BRANCH_HEIGHT: 4,
  MOBILE_SPINE_CENTER_X: 11,
}

/** @satisfies {import('framer-motion').UseInViewOptions} */
export const TIMELINE_VIEWPORT = { once: true, margin: '-60px 0px' }

/** @satisfies {import('framer-motion').UseInViewOptions} */
export const TIMELINE_ROW_VIEWPORT = { once: true, margin: '-100px 0px' }

/** @satisfies {import('framer-motion').UseScrollOptions} */
export const TIMELINE_ROW_SCROLL_OPTIONS = { offset: ['start end', 'end start'] }

export const TIMELINE_OBSERVER_ROOT_MARGIN = '100px 0px'

/** @satisfies {Record<import('../../../data/projects.js').ProjectCardVariant, import('framer-motion').Transition>} */
export const SPINE_DRAW_TRANSITIONS = {
  desktop: { duration: 1.5, delay: 0.25, ease: 'easeInOut' },
  mobile: { duration: 1.2, delay: 0.25, ease: 'easeInOut' },
}

/** @type {[number, number, number, number]} */
const branchEntranceEase = [0.22, 1, 0.36, 1]

export const BRANCH_ENTRANCE = {
  hidden: { scaleX: 0, opacity: 0 },
  visible: { scaleX: 1, opacity: 1 },
  transition: { duration: 0.4, delay: 0.5, ease: branchEntranceEase },
  resetTransition: { duration: 0, delay: 0, ease: branchEntranceEase },
}

/** @type {[number, number, number, number]} */
const cardEntranceEase = [0.16, 1, 0.3, 1]

export const CARD_ENTRANCE = {
  desktop: {
    hidden: { opacity: 0, y: 30, scale: 0.96 },
    visible: { opacity: 1, y: 0, scale: 1 },
    transition: { duration: 0.6, delay: 0.9, ease: cardEntranceEase },
  },
  mobile: {
    hidden: { opacity: 0, x: 20, scale: 0.96 },
    visible: { opacity: 1, x: 0, scale: 1 },
    transition: { duration: 0.5, delay: 0.9, ease: cardEntranceEase },
  },
  resetTransition: { duration: 0, delay: 0, ease: cardEntranceEase },
  linked: { initial: /** @type {const} */ (false), transition: { duration: 0 } },
}

export const TIMELINE_NODE_ANIMATION = {
  fallbackProgress: 0.5,
  focusInput: [0.15, 0.5, 0.85],
  focusOutput: [0.3, 1.0, 0.3],
  haloOpacityMultiplier: 0.15,
  haloScaleBase: 0.9,
  haloScaleMultiplier: 0.35,
  hidden: { opacity: 0, scale: 0.85 },
  visible: { opacity: 1, scale: 1 },
  awakeningTransition: { duration: 0.5, ease: /** @type {const} */ ('easeOut') },
  ringTransition: { duration: 0.4 },
  coreTransition: { duration: 0.3 },
  ripple: {
    size: 44,
    initial: { scale: 18 / 44, opacity: 0.8 },
    animate: { scale: 1, opacity: 0 },
    transition: { duration: 1.0, ease: /** @type {const} */ ('easeOut') },
  },
}

const glowStartY = 72
const glowCenterOffsetY = 192

export const PROJECT_BACKGROUND = {
  lightSize: { desktop: 520, mobile: 280 },
  corridorWidth: { desktop: 180, mobile: 96 },
  glowStartY,
  glowEndInset: 120,
  glowCenterOffsetY,
  glowInitialY: glowStartY - glowCenterOffsetY,
  focusFalloff: 0.55,
  focusExponent: 2.5,
  lightOpacityBase: 0.005,
  lightOpacityMultiplier: 0.015,
  lightScaleBase: 0.9,
  lightScaleMultiplier: 0.15,
}
