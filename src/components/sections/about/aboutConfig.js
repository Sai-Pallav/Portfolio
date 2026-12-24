import { DEFAULT_CHEVRON, DEFAULT_ROW_OFFSETS } from './cubeWall/chevronDefaults'

/** Only values that differ from the defaults are stored, so a changed default reaches every browser. */
const STORAGE_KEY = 'portfolio_about_scene_config_v9'
/**
 * Revision of the default arrangement that saved positions are relative to. Raise it whenever a default
 * pitch, step, origin or row offset changes: positions made for another revision would be added on top of the
 * new ones, so sanitizeAboutConfig drops them, wherever they come from (storage, pasted JSON, or the state
 * of a page that stayed open during a hot update).
 */
const ARRANGEMENT = 4
const ARRANGEMENT_KEYS = ['originX', 'originY', 'colPitch', 'rowPitch', 'chevronStepX']
/**
 * v7 could store a former default as if it had been chosen, after a hot update changed the defaults, and
 * v6 stored every value on each visit. Both would pin the old spacing, so their pitches are dropped, as is
 * the resting depth of v6, which belonged to another camera.
 */
const OLD_STORAGE = [
  { key: 'portfolio_about_scene_config_v8', drop: [] },
  { key: 'portfolio_about_scene_config_v7', drop: ['colPitch', 'rowPitch', 'chevronStepX'] },
  { key: 'portfolio_about_scene_config_v6', drop: ['colPitch', 'rowPitch', 'chevronStepX', 'restZ'] },
]

export const DEFAULT_CUBE_STYLE = {
  /** Luminance of the cubes in the tip row, the darkest one, relative to full light. */
  behindCopyTone: 0.2,
  targetDesktop: 94,
}

/**
 * Portrait size, before its scale, at which one unit of the image offset is one pixel. The offset grows and
 * shrinks with the portrait, so the composition is the same on every screen.
 */
export const PORTRAIT_REFERENCE = { width: 660, height: 756 }

export const DEFAULT_IMAGE_CONFIG = {
  scale: 0.97,
  x: 33,
  y: -49,
  feather: 0.76,
}

export const DEFAULT_ABOUT_CONFIG = {
  arrangement: ARRANGEMENT,
  previewSettled: false,
  editOverlay: false,
  style: { ...DEFAULT_CUBE_STYLE },
  chevron: { ...DEFAULT_CHEVRON },
  rows: { ...DEFAULT_ROW_OFFSETS },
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

export const STYLE_LIMITS = {
  targetDesktop: { min: 56, max: 150, step: 1, unit: 'px' },
  behindCopyTone: { min: 0.05, max: 1, step: 0.01 },
}

export const IMAGE_LIMITS = {
  scale: { min: 0.4, max: 1.8, step: 0.01, unit: 'x' },
  x: { min: -400, max: 400, step: 1 },
  y: { min: -400, max: 400, step: 1 },
  feather: { min: 0.5, max: 1, step: 0.01 },
}

/** Limits of every row offset, see DEFAULT_ROW_OFFSETS. */
export const ROW_OFFSET_LIMITS = { min: -4, max: 4, step: 0.01, unit: '×' }

/** @param {number} n @param {number} min @param {number} max */
export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

/** @param {any} value @param {number} fallback @param {number} min @param {number} max */
function num(value, fallback, min, max) {
  const n = Number(value)
  return Number.isFinite(n) ? clamp(n, min, max) : fallback
}

/** @param {any} raw @param {boolean} current whether it belongs to the current ARRANGEMENT */
function sanitizeChevron(raw, current) {
  const chevron = { ...DEFAULT_CHEVRON }
  for (const key of /** @type {(keyof typeof DEFAULT_CHEVRON)[]} */ (Object.keys(chevron))) {
    if (!current && ARRANGEMENT_KEYS.includes(key)) continue
    chevron[key] = num(raw?.[key], DEFAULT_CHEVRON[key], CHEVRON_LIMITS[key].min, CHEVRON_LIMITS[key].max)
  }
  return chevron
}

/** @param {any} raw @returns {Record<string, number>} */
function sanitizeRows(raw) {
  const { min, max } = ROW_OFFSET_LIMITS
  return Object.fromEntries(
    Object.entries(DEFAULT_ROW_OFFSETS).map(([key, fallback]) => [key, num(raw?.[key], fallback, min, max)]),
  )
}

/** Whether a pasted config holds cube positions that sanitizeAboutConfig leaves out. @param {any} raw */
export function hasOutdatedPositions(raw) {
  if (!raw || raw.arrangement === ARRANGEMENT) return false
  return Boolean(raw.rows) || ARRANGEMENT_KEYS.some((key) => raw.chevron?.[key] !== undefined)
}

/** @param {any} raw */
export function sanitizeAboutConfig(raw) {
  const style = raw?.style
  const image = raw?.image
  const current = raw?.arrangement === ARRANGEMENT
  return {
    arrangement: ARRANGEMENT,
    previewSettled: Boolean(raw?.previewSettled),
    editOverlay: Boolean(raw?.editOverlay),
    style: {
      behindCopyTone: num(style?.behindCopyTone, DEFAULT_CUBE_STYLE.behindCopyTone, STYLE_LIMITS.behindCopyTone.min, STYLE_LIMITS.behindCopyTone.max),
      targetDesktop: Math.round(num(style?.targetDesktop, DEFAULT_CUBE_STYLE.targetDesktop, STYLE_LIMITS.targetDesktop.min, STYLE_LIMITS.targetDesktop.max)),
    },
    chevron: sanitizeChevron(raw?.chevron, current),
    rows: sanitizeRows(current ? raw?.rows : null),
    image: {
      scale: num(image?.scale, DEFAULT_IMAGE_CONFIG.scale, IMAGE_LIMITS.scale.min, IMAGE_LIMITS.scale.max),
      x: Math.round(num(image?.x, DEFAULT_IMAGE_CONFIG.x, IMAGE_LIMITS.x.min, IMAGE_LIMITS.x.max)),
      y: Math.round(num(image?.y, DEFAULT_IMAGE_CONFIG.y, IMAGE_LIMITS.y.min, IMAGE_LIMITS.y.max)),
      feather: num(image?.feather, DEFAULT_IMAGE_CONFIG.feather, IMAGE_LIMITS.feather.min, IMAGE_LIMITS.feather.max),
    },
  }
}

/** @returns {ReturnType<typeof configOverrides>} what is stored, without anything that equals a default */
export function loadAboutOverrides() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) return configOverrides(sanitizeAboutConfig(JSON.parse(raw)))
    for (const { key, drop } of OLD_STORAGE) {
      const old = JSON.parse(window.localStorage.getItem(key) ?? 'null')
      if (!old) continue
      const chevron = Object.fromEntries(Object.entries(old.chevron ?? {}).filter(([name]) => !drop.includes(name)))
      return configOverrides(sanitizeAboutConfig({ ...old, chevron }))
    }
  } catch {
    // Unreadable or blocked storage: start from the defaults.
  }
  return configOverrides(sanitizeAboutConfig(null))
}

/**
 * The part of the config worth keeping: transient editor flags are left out so reloads stay clean.
 * @template {{ arrangement: number, style: any, chevron: any, rows: any, image: any }} T
 * @param {T} config
 */
export function persistableConfig({ arrangement, style, chevron, rows, image }) {
  return { arrangement, style, chevron, rows, image }
}

/**
 * @template {Record<string, number>} T
 * @param {T} values @param {T} defaults
 */
function overrides(values, defaults) {
  const changed = Object.entries(values).filter(([key, value]) => value !== defaults[key])
  return changed.length ? Object.fromEntries(changed) : undefined
}

/**
 * The part of a config that differs from the defaults. The page keeps this instead of full values, so a
 * default that changes under it, as in a hot update, takes effect and is never mistaken for a choice.
 * @param {ReturnType<typeof sanitizeAboutConfig>} config
 */
export function configOverrides({ arrangement, previewSettled, editOverlay, style, chevron, rows, image }) {
  return {
    arrangement,
    previewSettled,
    editOverlay,
    style: overrides(style, DEFAULT_CUBE_STYLE),
    chevron: overrides(chevron, DEFAULT_CHEVRON),
    rows: overrides(rows, DEFAULT_ROW_OFFSETS),
    image: overrides(image, DEFAULT_IMAGE_CONFIG),
  }
}

/** @param {ReturnType<typeof sanitizeAboutConfig>} config @returns {boolean} whether storage accepted it */
export function saveAboutConfig(config) {
  const { arrangement, ...changes } = persistableConfig(configOverrides(config))
  const changed = Object.values(changes).some(Boolean)
  try {
    if (changed) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ arrangement, ...changes }))
    else window.localStorage.removeItem(STORAGE_KEY)
    for (const { key } of OLD_STORAGE) window.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
