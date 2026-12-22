import dbmsIconUrl from '../../../assets/icons/dbms.svg'
import networkingIconUrl from '../../../assets/icons/networking.svg'
import flaskIconUrl from '../../../assets/icons/flask.svg'
import scikitlearnIconUrl from '../../../assets/icons/scikitlearn.svg'
import pandasIconUrl from '../../../assets/icons/pandas.svg'
import xgboostIconUrl from '../../../assets/icons/xgboost.svg'
import ragFaissIconUrl from '../../../assets/icons/rag-faiss.svg'
import restApisIconUrl from '../../../assets/icons/rest-apis.svg'

/**
 * Base URL for Devicon v2.17.0 SVG assets on jsDelivr.
 */
const DEVICON_CDN_BASE = 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons'

/**
 * Local SVG icon overrides for conceptual/non-Devicon skills and dark-surface contrast fixes.
 * @type {Readonly<Record<string, string>>}
 */
const LOCAL_SKILL_ICONS = Object.freeze({
  dbms: dbmsIconUrl,
  networking: networkingIconUrl,
  flask: flaskIconUrl,
  scikitlearn: scikitlearnIconUrl,
  pandas: pandasIconUrl,
  xgboost: xgboostIconUrl,
  'rag-faiss': ragFaissIconUrl,
  'rest-apis': restApisIconUrl,
})

/**
 * Icon slugs requiring CSS `invert(1)` on dark glass surfaces.
 * @type {readonly string[]}
 */
export const DARK_SKILL_ICONS = Object.freeze(['express', 'github'])

/**
 * Optical size corrections for marquee icons: solid shapes shrink and thin
 * shapes grow so every logo carries a similar visual weight.
 * @type {Readonly<Record<string, number>>}
 */
const SKILL_ICON_SCALE = Object.freeze({
  cplusplus: 0.9,
  azure: 0.88,
  pandas: 0.94,
  numpy: 0.92,
  javascript: 0.74,
  html5: 0.88,
  css3: 0.88,
  nodejs: 0.88,
  flask: 1.08,
  mongodb: 1.06,
  mysql: 1.1,
  git: 0.88,
  github: 0.9,
  postman: 0.86,
})

/**
 * @param {string | null | undefined} icon
 * @returns {number}
 */
export function getSkillIconScale(icon) {
  return SKILL_ICON_SCALE[icon] ?? 1
}

/**
 * Build the icon URL (local SVG override or Devicon SVG) for a given skill icon slug.
 *
 * @param {string} icon
 * @returns {string}
 */
export function getDeviconUrl(icon) {
  if (!icon || typeof icon !== 'string') return ''
  if (LOCAL_SKILL_ICONS[icon]) {
    return LOCAL_SKILL_ICONS[icon]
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
