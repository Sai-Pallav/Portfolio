const STORAGE_KEY = 'portfolio_wireframe_ribbon_config_v32'
const LEGACY_STORAGE_KEY = 'portfolio_wireframe_ribbon_config_v31'
const CONFIG_SCHEMA_VERSION = 32

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val)
}

function approxEqual(a, b, eps = 1e-4) {
  return typeof a === 'number' && Math.abs(a - b) <= eps
}

/** Apply the same limits to stored data, imports and live edits. */
export function clampParamValue(key, num, paramBounds) {
  const bounds = paramBounds[key]
  if (!bounds) return num
  const clamped = Math.max(bounds.min, Math.min(bounds.max, num))
  return bounds.integer ? Math.round(clamped) : clamped
}

function readNumbers(raw, defaults, base, clamp) {
  const config = { ...base }
  let matchedCount = 0
  if (isPlainObject(raw)) {
    for (const key of Object.keys(defaults)) {
      const value = raw[key]
      if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) continue
      const number = Number(value)
      if (!Number.isFinite(number)) continue
      config[key] = clamp(key, number)
      matchedCount++
    }
  }
  return { config, matchedCount }
}

function sanitizeSideConfig(raw, schema, base, migrateLegacy) {
  const { defaultSideConfig, paramBounds } = schema
  const { config: next, matchedCount } = readNumbers(
    raw, defaultSideConfig, base, (key, value) => clampParamValue(key, value, paramBounds)
  )
  // Recover pre-controller configs whose dead placeholder frequencies (1, 1.05, 1.1, 0.9)
  // and legacy -0.1 vertical offset now drive active per-ribbon wave geometry.
  if (migrateLegacy) {
    if (
      approxEqual(next.ribbon1Freq, 1.0) &&
      approxEqual(next.ribbon2Freq, 1.05) &&
      approxEqual(next.ribbon3Freq, 1.1) &&
      approxEqual(next.ribbon4Freq, 0.9)
    ) {
      next.ribbon2Freq = 1
      next.ribbon3Freq = 1
      next.ribbon4Freq = 1
    }
    if (approxEqual(next.ribbon3YOffset, -0.1)) {
      next.ribbon3YOffset = defaultSideConfig.ribbon3YOffset
    }
  }
  return { config: next, matchedCount }
}

/**
 * Normalize a full v32 record, a flat linked export, or a partial JSON patch.
 * Partial edits inherit the current values. Storage reads always start from defaults.
 */
export function parseWireConfig(input, schema, current, legacy = false) {
  try {
    const parsed = typeof input === 'string' ? JSON.parse(input) : input
    if (!isPlainObject(parsed)) return null
    const { defaultSideConfig, defaultAnimationSpeeds } = schema
    const full = '_version' in parsed || Object.keys(parsed).length >= 20
    const base = full ? undefined : current
    const migrate = legacy || Number(parsed._version ?? 0) < CONFIG_SCHEMA_VERSION
    const speeds = readNumbers(
      isPlainObject(parsed.animationSpeeds) ? parsed.animationSpeeds : parsed,
      defaultAnimationSpeeds, base?.animationSpeeds ?? defaultAnimationSpeeds,
      (_, value) => Math.max(0, Math.min(4, value))
    )
    const paired = 'left' in parsed || 'right' in parsed
    if ('left' in parsed && !isPlainObject(parsed.left)) return null
    if ('right' in parsed && !isPlainObject(parsed.right)) return null
    const leftSide = sanitizeSideConfig(paired ? parsed.left : parsed, schema, base?.left ?? defaultSideConfig, migrate)
    const rightSide = sanitizeSideConfig(parsed.right, schema, base?.right ?? defaultSideConfig, migrate)
    const hasSideChanges = leftSide.matchedCount + rightSide.matchedCount > 0
    if (!hasSideChanges && !speeds.matchedCount) return null

    const both = 'left' in parsed && 'right' in parsed
    const linkSides = !paired || (typeof parsed.linkSides === 'boolean' ? parsed.linkSides : !both)
    const left = leftSide.matchedCount ? leftSide.config : rightSide.config
    const right = !linkSides && rightSide.matchedCount ? rightSide.config : { ...left }
    return { left, right, linkSides, animationSpeeds: speeds.config, hasSideChanges }
  } catch {
    return null
  }
}

/** Identify the linked preset with the controller's existing numeric tolerance. */
export function getActiveWirePreset(left, linkSides, { defaultSideConfig, presets }) {
  if (!linkSides) return null
  for (const [key, item] of Object.entries(presets ?? { default: { config: defaultSideConfig } })) {
    if (Object.keys(defaultSideConfig).every(name =>
      Math.abs((left[name] ?? defaultSideConfig[name]) - (item.config[name] ?? defaultSideConfig[name])) <= 0.001
    )) return key
  }
  return null
}

function storagePayload({ linkSides, left, right, animationSpeeds }) {
  return { _version: CONFIG_SCHEMA_VERSION, linkSides, left, right, animationSpeeds }
}

/** Keep clipboard exports flat when both sides are linked. */
export function exportWireConfig({ linkSides, left, right, animationSpeeds }) {
  const payload = linkSides
    ? { _version: CONFIG_SCHEMA_VERSION, ...left, animationSpeeds }
    : { _version: CONFIG_SCHEMA_VERSION, left, right, animationSpeeds }
  return JSON.stringify(payload, null, 2)
}

/**
 * Read-only initializer, safe for server rendering and StrictMode replays.
 * A legacy snapshot describes a possible write. Only the committed provider performs it.
 */
export function readInitialStoredWireConfig(schema) {
  const { defaultSideConfig, defaultAnimationSpeeds } = schema
  let saved = null
  let pendingMigration = null
  if (typeof window !== 'undefined') {
    try {
      const storage = window.localStorage
      const existing = storage.getItem(STORAGE_KEY)
      saved = parseWireConfig(existing, schema)
      if (!saved) {
        const legacy = storage.getItem(LEGACY_STORAGE_KEY)
        saved = parseWireConfig(legacy, schema, undefined, true)
        if (saved) {
          pendingMigration = { payload: storagePayload(saved), legacyKey: LEGACY_STORAGE_KEY, legacy, existing }
        }
      }
    } catch {
      // Storage may be disabled even when the window is available.
    }
  }
  const config = {
    left: saved?.left ?? { ...defaultSideConfig },
    right: saved?.right ?? { ...defaultSideConfig },
  }
  const isLinked = saved?.linkSides ?? true
  return {
    config,
    activePreset: getActiveWirePreset(config.left, isLinked, schema),
    isLinked,
    animationSpeeds: saved?.animationSpeeds ?? { ...defaultAnimationSpeeds },
    pendingMigration,
  }
}

/** Never overwrite a newer save or remove the only readable copy after a failed write. */
export function commitWireMigration(pending) {
  if (!pending || typeof window === 'undefined') return false
  try {
    const storage = window.localStorage
    if (storage.getItem(STORAGE_KEY) !== pending.existing ||
        storage.getItem(pending.legacyKey) !== pending.legacy) return false
    storage.setItem(STORAGE_KEY, JSON.stringify(pending.payload))
    storage.removeItem(pending.legacyKey)
    return true
  } catch {
    return false
  }
}

/** Report persistence failure without interrupting the in-memory editor. */
export function saveWireConfig(config) {
  if (typeof window === 'undefined') return false
  try {
    const storage = window.localStorage
    storage.setItem(STORAGE_KEY, JSON.stringify(storagePayload(config)))
    storage.removeItem(LEGACY_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/** Reset is still effective in memory if the browser refuses storage access. */
export function clearStoredWireConfig() {
  if (typeof window === 'undefined') return
  try {
    const storage = window.localStorage
    storage.removeItem(STORAGE_KEY)
    storage.removeItem(LEGACY_STORAGE_KEY)
  } catch {
    // No persistent data is required to edit a wire.
  }
}
