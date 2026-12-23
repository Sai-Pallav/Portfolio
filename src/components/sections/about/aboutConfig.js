import { DEFAULT_CHEVRON } from './cubeWall/chevronDefaults'

/** Only values that differ from the defaults are stored, so a changed default reaches every browser. */
const STORAGE_KEY = 'portfolio_about_scene_config_v7'
/** v6 stored every value on each visit. Its resting depth belonged to another camera and is dropped. */
const V6_STORAGE_KEY = 'portfolio_about_scene_config_v6'

export const DEFAULT_CUBE_STYLE = {
  /** Luminance of a cube fully behind copy, relative to a cube in the open. */
  behindCopyTone: 0.3,
  targetDesktop: 94,
  targetMobile: 74,
}

export const DEFAULT_IMAGE_CONFIG = {
  scale: 1.12,
  x: 55,
  y: -23,
  feather: 0.76,
}

export const DEFAULT_ABOUT_CONFIG = {
  previewSettled: false,
  editOverlay: false,
  style: { ...DEFAULT_CUBE_STYLE },
  chevron: { ...DEFAULT_CHEVRON },
  image: { ...DEFAULT_IMAGE_CONFIG },
}

/**
 * Slider and sanitizer limits of the shared chevron parameters.
 * @type {Record<keyof typeof DEFAULT_CHEVRON, { label: string, min: number, max: number, step: number, unit: string }>}
 */
export const CHEVRON_LIMITS = {
  originX: { label: 'Origin X', min: -4, max: 4, step: 0.01, unit: '×' },
  originY: { label: 'Origin Y', min: -4, max: 4, step: 0.01, unit: '×' },
  colPitch: { label: 'Column Pitch', min: 1.4, max: 3, step: 0.01, unit: '×' },
  rowPitch: { label: 'Row Pitch', min: 1.4, max: 3, step: 0.01, unit: '×' },
  chevronStepX: { label: 'Chevron Step', min: 0, max: 2, step: 0.01, unit: '×' },
  cubeScale: { label: 'Cube Scale', min: 0.5, max: 1.6, step: 0.01, unit: '×' },
  restZ: { label: 'Rest Depth', min: -2, max: -1.1, step: 0.01, unit: '×' },
  restRotX: { label: 'Rotation X', min: -65, max: 65, step: 1, unit: '°' },
  restRotY: { label: 'Rotation Y', min: -65, max: 65, step: 1, unit: '°' },
  restRotZ: { label: 'Rotation Z', min: -45, max: 45, step: 1, unit: '°' },
}

/** @param {number} n @param {number} min @param {number} max */
export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

/** @param {any} value @param {number} fallback @param {number} min @param {number} max */
function num(value, fallback, min, max) {
  const n = Number(value)
  return Number.isFinite(n) ? clamp(n, min, max) : fallback
}

/** @param {any} raw */
function sanitizeChevron(raw) {
  const chevron = { ...DEFAULT_CHEVRON }
  for (const key of /** @type {(keyof typeof DEFAULT_CHEVRON)[]} */ (Object.keys(chevron))) {
    chevron[key] = num(raw?.[key], DEFAULT_CHEVRON[key], CHEVRON_LIMITS[key].min, CHEVRON_LIMITS[key].max)
  }
  return chevron
}

/** @param {any} raw */
export function sanitizeAboutConfig(raw) {
  const style = raw?.style
  const image = raw?.image
  return {
    previewSettled: Boolean(raw?.previewSettled),
    editOverlay: Boolean(raw?.editOverlay),
    style: {
      behindCopyTone: num(style?.behindCopyTone, DEFAULT_CUBE_STYLE.behindCopyTone, 0.15, 1.0),
      targetDesktop: Math.round(num(style?.targetDesktop, DEFAULT_CUBE_STYLE.targetDesktop, 56, 150)),
      targetMobile: Math.round(num(style?.targetMobile, DEFAULT_CUBE_STYLE.targetMobile, 48, 120)),
    },
    chevron: sanitizeChevron(raw?.chevron),
    image: {
      scale: num(image?.scale, DEFAULT_IMAGE_CONFIG.scale, 0.4, 1.8),
      x: Math.round(num(image?.x, DEFAULT_IMAGE_CONFIG.x, -400, 400)),
      y: Math.round(num(image?.y, DEFAULT_IMAGE_CONFIG.y, -400, 400)),
      feather: num(image?.feather, DEFAULT_IMAGE_CONFIG.feather, 0.5, 1.0),
    },
  }
}

export function loadAboutConfig() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) return sanitizeAboutConfig(JSON.parse(raw))
    const v6 = JSON.parse(window.localStorage.getItem(V6_STORAGE_KEY) ?? 'null')
    return sanitizeAboutConfig(v6 && { ...v6, chevron: { ...v6.chevron, restZ: undefined } })
  } catch {
    return sanitizeAboutConfig(null)
  }
}

/**
 * The part of the config worth keeping: transient editor flags are left out so reloads stay clean.
 * @param {ReturnType<typeof sanitizeAboutConfig>} config
 */
export function persistableConfig({ style, chevron, image }) {
  return { style, chevron, image }
}

/**
 * @template {Record<string, number>} T
 * @param {T} values @param {T} defaults
 */
function overrides(values, defaults) {
  const changed = Object.entries(values).filter(([key, value]) => value !== defaults[key])
  return changed.length ? Object.fromEntries(changed) : undefined
}

/** @param {ReturnType<typeof sanitizeAboutConfig>} config @returns {boolean} whether storage accepted it */
export function saveAboutConfig(config) {
  const stored = JSON.stringify({
    style: overrides(config.style, DEFAULT_CUBE_STYLE),
    chevron: overrides(config.chevron, DEFAULT_CHEVRON),
    image: overrides(config.image, DEFAULT_IMAGE_CONFIG),
  })
  try {
    if (stored === '{}') window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, stored)
    window.localStorage.removeItem(V6_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
