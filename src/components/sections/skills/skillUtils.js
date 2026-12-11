import linuxIconUrl from '../../../assets/icons/linux.webp'

/**
 * Base URL for Devicon v2.17.0 SVG assets on jsDelivr.
 */
const DEVICON_CDN_BASE = 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons'

/**
 * Icon slugs requiring CSS `invert(1)` on dark glass surfaces.
 * @type {readonly string[]}
 */
export const DARK_SKILL_ICONS = Object.freeze(['express', 'nextjs'])

/**
 * Build the Devicon SVG URL for a given skill icon slug.
 *
 * @param {string} icon
 * @returns {string}
 */
export function getDeviconUrl(icon) {
  if (!icon || typeof icon !== 'string') return ''
  if (icon === 'linux') {
    return linuxIconUrl
  }
  if (icon === 'framer') {
    return `${DEVICON_CDN_BASE}/framermotion/framermotion-original.svg`
  }
  return `${DEVICON_CDN_BASE}/${icon}/${icon}-original.svg`
}

/**
 * Determine whether an icon slug requires color inversion on dark surfaces.
 *
 * @param {string | null | undefined} icon
 * @returns {boolean}
 */
export function isDarkSkillIcon(icon) {
  return Boolean(icon && DARK_SKILL_ICONS.includes(icon))
}

/**
 * Extract the trimmed first comma-separated tag from a skill's tag string.
 *
 * @param {string | null | undefined} tag
 * @returns {string}
 */
export function getPrimaryTag(tag) {
  if (typeof tag !== 'string') return ''
  return tag.split(',')[0].trim()
}

/**
 * Compute normalized [0, 1] proficiency bar ratio on a 5-year scale.
 *
 * @param {number} years
 * @returns {number}
 */
export function getSkillProgressRatio(years) {
  if (typeof years !== 'number' || !Number.isFinite(years) || years <= 0) {
    return 0
  }
  const percent = Math.min((years / 5) * 100, 100)
  return Math.max(0, Math.min(percent / 100, 1))
}

/**
 * Map marquee column configurations into entry arrays for ThreeDMarquee.
 *
 * @param {import('@/data/skills').MarqueeColumnConfig[]} [columns=[]]
 * @returns {import('@/data/skills').MarqueeSkillEntry[][]}
 */
export function buildMarqueeColumnEntries(columns = []) {
  if (!Array.isArray(columns)) return []
  return columns.map((column) =>
    (column?.items || []).map((item) => ({
      url: getDeviconUrl(item.icon),
      skill: { ...item },
    })),
  )
}
