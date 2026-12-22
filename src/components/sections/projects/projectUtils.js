import { projects } from '../../../data/projects.js'
import { PROJECT_BACKGROUND, TIMELINE_GEOMETRY } from './projectsConfig.js'

/** @typedef {import('../../../data/projects.js').ProjectItem} ProjectItem */
/** @typedef {import('../../../data/projects.js').ProjectFilterKey} ProjectFilterKey */
/** @typedef {import('../../../data/projects.js').ProjectMetric} ProjectMetric */
/** @typedef {{ top: number, height: number }} TimelineRect */

/**
 * @param {string} hash The location hash or an anchor without its leading `#`.
 * @param {ProjectItem[]} [projectList=projects]
 * @returns {ProjectItem | null}
 */
export function resolveLinkedProjectFromHash(hash, projectList = projects) {
  const anchor = hash.startsWith('#') ? hash.slice(1) : hash
  return projectList.find((project) => project.anchor === anchor) ?? null
}

/**
 * @param {ProjectItem[]} projectList
 * @param {ProjectFilterKey} category
 * @returns {ProjectItem[]}
 */
export function filterProjectsByCategory(projectList, category) {
  if (category === 'all') return projectList
  return projectList.filter((project) => project.category === category)
}

/**
 * @param {number} index Zero-based index in the displayed list.
 * @returns {string}
 */
export function formatProjectNumber(index) {
  return String(index + 1).padStart(2, '0')
}

/**
 * @param {string[]} highlights
 * @returns {ProjectMetric[]}
 */
export function parseProjectMetrics(highlights) {
  const metrics = []
  for (const highlight of highlights.slice(1, 3)) {
    const match = highlight.match(/^([\d<>+]+)\s*(.+)$/)
    if (match) {
      const [, value, label] = match
      metrics.push({ value, label })
    }
  }
  return metrics
}

/**
 * @param {string} title
 * @returns {string} Display text for the mobile card's URL bar.
 */
export function formatProjectMockUrl(title) {
  return `saipallav.dev/projects/${title.toLowerCase().replace(/\s+/g, '-')}`
}

/**
 * @param {string} image The original project screenshot path.
 * @returns {string | undefined} Responsive sources for local project WebPs.
 */
export function getProjectImageSrcSet(image) {
  const base = image.match(/^(\/images\/projects\/[\w-]+)\.webp$/)?.[1]
  if (!base) return undefined
  return `${base}-600.webp 600w, ${image} 1024w`
}

/**
 * @param {number} count
 * @returns {number} Desktop timeline height in pixels.
 */
export function getTimelineHeight(count) {
  if (count <= 0) return 0
  const { HEADER_SPACING, ITEM_GAP, DESKTOP_BOTTOM_BUFFER } = TIMELINE_GEOMETRY
  return HEADER_SPACING + (count - 1) * ITEM_GAP + DESKTOP_BOTTOM_BUFFER
}

/**
 * @param {number} index Zero-based row index.
 * @param {number} totalProjects
 * @returns {number} Fallback progress at the desktop branch junction.
 */
export function getDesktopJunctionProgress(index, totalProjects) {
  const { HEADER_SPACING, ITEM_GAP, FALLBACK_CARD_CENTER_Y } = TIMELINE_GEOMETRY
  const timelineHeight = getTimelineHeight(totalProjects)
  if (timelineHeight <= 0) return 1
  const junctionY = HEADER_SPACING + index * ITEM_GAP + FALLBACK_CARD_CENTER_Y
  return junctionY / timelineHeight
}

/**
 * @param {number} index Zero-based row index.
 * @param {number} totalProjects
 * @returns {number} Fallback progress at the estimated mobile card center.
 */
export function getMobileJunctionProgress(index, totalProjects) {
  if (totalProjects <= 0) return 1
  const {
    MOBILE_FALLBACK_CARD_HEIGHT: cardHeight,
    MOBILE_FALLBACK_GAP: gap,
    MOBILE_FALLBACK_PADDING: padding,
  } = TIMELINE_GEOMETRY
  const totalHeight = padding * 2 + totalProjects * cardHeight + (totalProjects - 1) * gap
  const junctionY = padding + index * (cardHeight + gap) + cardHeight / 2
  return junctionY / totalHeight
}

/**
 * @param {TimelineRect | null | undefined} targetRect
 * @param {TimelineRect | null | undefined} timelineRect
 * @returns {number | null} Clamped progress, or null when measurement is unavailable.
 */
export function computeJunctionProgressFromRects(targetRect, timelineRect) {
  if (!targetRect || !timelineRect || timelineRect.height <= 0) return null
  const centerY = targetRect.top + targetRect.height / 2 - timelineRect.top
  return Math.min(1, Math.max(0, centerY / timelineRect.height))
}

/**
 * @param {number} cardCenterY
 * @param {number} viewportCenterY
 * @param {number} viewportHeight
 * @returns {number} Scroll-linked weight for the card's background light.
 */
export function computeCardFocusWeight(cardCenterY, viewportCenterY, viewportHeight) {
  const { focusFalloff, focusExponent } = PROJECT_BACKGROUND
  const distance = Math.abs(cardCenterY - viewportCenterY)
  const focusFactor = Math.max(0, 1 - distance / (focusFalloff * viewportHeight))
  return Math.pow(focusFactor, focusExponent)
}
