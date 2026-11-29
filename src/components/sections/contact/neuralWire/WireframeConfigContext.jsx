import { createContext, useContext, useState, useEffect, useCallback, useMemo, startTransition } from 'react'

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_SIDE_CONFIG = {
  // ── Dimensions ──
  lengthMultiplier: 1,       // Total wireframe length multiplier
  breadthMultiplier: 1.7,    // Vertical ribbon breadth / height multiplier
  depthMultiplier: 0.3,      // Depth thickness multiplier
  strandSpread: 1.8,         // Companion silk strands width/spread multiplier (refined balance)
  stringCount: 14,           // Number of strings/strands per hero wave
  stringWidth: 0.95,         // Width and thickness of individual strings

  // ── Independent End Lengths & Outer Flexibility ──
  innerExtension: 0.8,       // Lengthens inner end inward towards globe (positive = closer / into globe)
  outerExtension: -2,        // Lengthens outer end outward past screen edge
  outerFlexibility: 0,       // Wave flexibility & harmonic whip at outer ends (0.0 = rigid, 1.0 = natural silk)
  outerFlare: 0,             // Vertical fan-out & separation of ribbon streams at outer tips
  outerFade: 0.13,           // Soft feather fade distance at outer tips

  // ── Waves & Amplitude ──
  amplitude: 1.7,            // Wave oscillation amplitude multiplier
  frequency: 0.85,           // Wave frequency / cycles multiplier
  zAmplitude: 1.5,           // Z-depth wave oscillation multiplier
  wingSweep: 0,              // Wing sweep curvature (outer parabolic lift)

  // ── 4 Hero Waves (Individual Ribbon Controls - Mirrored Symmetrically) ──
  ribbon1Amp: 1.05,          // Ribbon 1 (Upper Almond Arch, Cyan-White Core)
  ribbon2Amp: 1.05,          // Ribbon 2 (Lower Almond Arch, Cyan-White Core)
  ribbon3Amp: 1.05,          // Ribbon 3 (Violet/Magenta Accent Wave #b83dff)
  ribbon4Amp: 1.05,          // Ribbon 4 (Counter-Braid, Electric Blue-Cyan)

  ribbon1YOffset: 0.0,       // Vertical shift for Ribbon 1
  ribbon2YOffset: 0.0,       // Vertical shift for Ribbon 2
  ribbon3YOffset: 0.0,       // Vertical shift for Ribbon 3
  ribbon4YOffset: 0.0,       // Vertical shift for Ribbon 4

  ribbon1Freq: 1,            // Frequency/cycle density for Ribbon 1
  ribbon2Freq: 1,            // Frequency/cycle density for Ribbon 2
  ribbon3Freq: 1,            // Frequency/cycle density for Ribbon 3
  ribbon4Freq: 1,            // Frequency/cycle density for Ribbon 4

  // ── Inter-Ribbon Spacing & Distances (Pairwise & Outer/Inner Taper) ──
  distRibbon01: 0,           // Distance offset between Ribbon 0 (Upper Arch) and Ribbon 1 (Lower Arch)
  distRibbon12: 0,           // Distance offset between Ribbon 1 (Lower Arch) and Ribbon 2 (Violet Accent)
  distRibbon23: 0,           // Distance offset between Ribbon 2 (Violet Accent) and Ribbon 3 (Counter-Braid)
  ribbonSpacingOuter: 1,     // Distance multiplier between all ribbons at outer wingtips (fanning out)
  ribbonSpacingInner: 1,     // Distance multiplier between all ribbons at inner globe connection (converging)

  // ── Two Ends Placement ──
  innerGap: -0.42,           // Fine inner gap offset from globe center
  innerYOffset: 0,           // Inner end height offset
  innerFade: 0.25,           // Inner tip feather distance (crisp luminous entry matching reference video)
  outerXOffset: -0.4,        // Fine outer X offset
  outerYOffset: 0,           // Outer end lift/drop
  outerZOffset: -0.3,        // Outer end depth offset

  // ── Overall Placement & Tilt ──
  yOffset: 0,                // Global Y offset
  xOffset: 0.5,              // Global X offset
  zOffset: 0.15,             // Global Z depth offset
  tiltZ: 0,                  // 2D tilt angle (degrees)
  pitchX: 0,                 // 3D pitch tilt (degrees)
  yawY: 16,                  // 3D yaw tilt (degrees)

  // ── Styling & Appearance ──
  wireOpacity: 1,            // Wire opacity multiplier
  glowIntensity: 1.25,       // Halo glow intensity multiplier
  nodeScale: 1,              // Nodes & flares scale multiplier
}

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_ANIMATION_SPEEDS = {
  waveSpeed: 1,
  neuralSpeed: 1,
}

// eslint-disable-next-line react-refresh/only-export-components
export const PRESETS = {
  default: {
    name: 'Default Balanced',
    description: 'Original calibrated baseline with smooth almond curves',
    config: { ...DEFAULT_SIDE_CONFIG },
  },
  extendedWings: {
    name: 'Extended Wings (Long)',
    description: 'Longer ribbons extending gracefully across the wide screen',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      lengthMultiplier: 1.25,
      innerExtension: 0.45,
      outerExtension: 1.6,
      outerYOffset: 0.45,
      wingSweep: 0.38,
      amplitude: 1.15,
      breadthMultiplier: 1.1,
    },
  },
  highAmplitude: {
    name: 'High Amplitude Drama',
    description: 'Pronounced wave crests, wider vertical oscillation and rich depth',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      amplitude: 1.65,
      breadthMultiplier: 1.35,
      zAmplitude: 1.5,
      strandSpread: 1.3,
      wingSweep: 0.34,
      glowIntensity: 1.25,
    },
  },
  thickRibbonBand: {
    name: 'Thick Ribbon Band',
    description: 'Dense, luminous silk volume forming prominent energy bands',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      breadthMultiplier: 1.75,
      strandSpread: 1.6,
      depthMultiplier: 1.3,
      wireOpacity: 1.15,
      glowIntensity: 1.2,
      amplitude: 0.95,
    },
  },
  closeGlobeHugger: {
    name: 'Close Globe Connection',
    description: 'Wires start close to the central globe with extended inner length',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      innerExtension: 1.1,
      innerGap: -0.2,
      innerFade: 0.12,
      lengthMultiplier: 1.15,
      amplitude: 1.1,
      glowIntensity: 1.15,
    },
  },
  sleekStreamline: {
    name: 'Sleek Streamline',
    description: 'Minimal, flatter trajectory with subtle refined motion',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      amplitude: 0.65,
      breadthMultiplier: 0.75,
      wingSweep: 0.18,
      strandSpread: 0.75,
      wireOpacity: 0.85,
    },
  },
}

const STORAGE_KEY = 'portfolio_wireframe_ribbon_config_v32'
const LEGACY_STORAGE_KEY = 'portfolio_wireframe_ribbon_config_v31'
const CONFIG_SCHEMA_VERSION = 32

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val)
}

function approxEqual(a, b, eps = 1e-4) {
  return typeof a === 'number' && Math.abs(a - b) <= eps
}

function sanitizeSideConfig(raw, { migrateLegacy = false } = {}) {
  const next = { ...DEFAULT_SIDE_CONFIG }
  if (!isPlainObject(raw)) return { config: next, matchedCount: 0 }
  let matchedCount = 0
  for (const key of Object.keys(DEFAULT_SIDE_CONFIG)) {
    if (!(key in raw)) continue
    const val = raw[key]
    if (val === null || val === '' || typeof val === 'boolean') continue
    const num = Number(val)
    if (Number.isFinite(num)) {
      next[key] = num
      matchedCount++
    }
  }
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
      next.ribbon3YOffset = DEFAULT_SIDE_CONFIG.ribbon3YOffset
    }
  }
  return { config: next, matchedCount }
}

function sanitizeAnimationSpeeds(raw) {
  const next = { ...DEFAULT_ANIMATION_SPEEDS }
  if (!isPlainObject(raw)) return { speeds: next, matchedCount: 0 }
  let matchedCount = 0
  for (const key of Object.keys(DEFAULT_ANIMATION_SPEEDS)) {
    if (!(key in raw)) continue
    const val = raw[key]
    if (val === null || val === '' || typeof val === 'boolean') continue
    const num = Number(val)
    if (Number.isFinite(num)) {
      next[key] = Math.max(0, Math.min(4, num))
      matchedCount++
    }
  }
  return { speeds: next, matchedCount }
}

function parseSidePayload(parsed, { migrateLegacy = false } = {}) {
  if (!isPlainObject(parsed)) return null
  const speedSource = isPlainObject(parsed.animationSpeeds) ? parsed.animationSpeeds : parsed
  const speedRes = sanitizeAnimationSpeeds(speedSource)

  if ('left' in parsed || 'right' in parsed) {
    if ('left' in parsed && !isPlainObject(parsed.left)) return null
    if ('right' in parsed && !isPlainObject(parsed.right)) return null
    const leftRes = sanitizeSideConfig(parsed.left, { migrateLegacy })
    const rightRes = sanitizeSideConfig(parsed.right, { migrateLegacy })
    if (leftRes.matchedCount === 0 && rightRes.matchedCount === 0 && speedRes.matchedCount === 0) {
      return null
    }
    const hasBoth = 'left' in parsed && 'right' in parsed
    const linkSides = typeof parsed.linkSides === 'boolean' ? parsed.linkSides : !hasBoth
    const left = leftRes.matchedCount > 0 ? leftRes.config : rightRes.config
    const right = linkSides ? { ...left } : (rightRes.matchedCount > 0 ? rightRes.config : { ...left })
    return {
      linkSides,
      activeSideTab: linkSides ? 'both' : 'left',
      left,
      right,
      animationSpeeds: speedRes.speeds,
      hasSideChanges: leftRes.matchedCount > 0 || rightRes.matchedCount > 0,
    }
  }
  const { config, matchedCount } = sanitizeSideConfig(parsed, { migrateLegacy })
  if (matchedCount === 0 && speedRes.matchedCount === 0) return null
  return {
    linkSides: true,
    activeSideTab: 'both',
    left: config,
    right: { ...config },
    animationSpeeds: speedRes.speeds,
    hasSideChanges: matchedCount > 0,
  }
}

function configsMatch(a, b) {
  for (const key of Object.keys(DEFAULT_SIDE_CONFIG)) {
    if (Math.abs((a[key] ?? DEFAULT_SIDE_CONFIG[key]) - (b[key] ?? DEFAULT_SIDE_CONFIG[key])) > 0.001) {
      return false
    }
  }
  return true
}

function loadInitialStoredState() {
  const fallback = {
    linkSides: true,
    activeSideTab: 'both',
    left: { ...DEFAULT_SIDE_CONFIG },
    right: { ...DEFAULT_SIDE_CONFIG },
    animationSpeeds: { ...DEFAULT_ANIMATION_SPEEDS },
  }
  if (typeof window === 'undefined') return fallback
  try {
    const savedV32 = localStorage.getItem(STORAGE_KEY)
    if (savedV32) {
      const parsed = JSON.parse(savedV32)
      const version = Number(parsed?._version ?? 0)
      const result = parseSidePayload(parsed, { migrateLegacy: version < CONFIG_SCHEMA_VERSION })
      if (result) return result
    }

    const legacyV31 = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacyV31) {
      const parsedLegacy = JSON.parse(legacyV31)
      const migrated = parseSidePayload(parsedLegacy, { migrateLegacy: true })
      if (migrated) {
        try {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              _version: CONFIG_SCHEMA_VERSION,
              linkSides: migrated.linkSides,
              left: migrated.left,
              right: migrated.right,
              animationSpeeds: migrated.animationSpeeds,
            })
          )
          localStorage.removeItem(LEGACY_STORAGE_KEY)
        } catch {
          // ignore storage quota errors during migration
        }
        return migrated
      }
    }
  } catch (err) {
    console.warn('Failed to load wireframe config from localStorage', err)
  }
  return fallback
}

const WireframeConfigContext = createContext(null)

export function WireframeConfigProvider({ children }) {
  const [initialState] = useState(() => loadInitialStoredState())
  const [linkSides, setLinkSides] = useState(initialState.linkSides)
  const [activeSideTab, setActiveSideTab] = useState(initialState.activeSideTab) // 'both' | 'left' | 'right'
  const [leftConfig, setLeftConfig] = useState(initialState.left)
  const [rightConfig, setRightConfig] = useState(initialState.right)
  const [animationSpeeds, setAnimationSpeeds] = useState(initialState.animationSpeeds)

  // ── Exactly 2 Ribbons (1 Left, 1 Right) directly derived from configs ──
  const leftRibbon = useMemo(
    () => ({ ...leftConfig, id: 0, label: 'Left Ribbon', side: 'left' }),
    [leftConfig]
  )
  const rightRibbon = useMemo(
    () => ({ ...rightConfig, id: 1, label: 'Right Ribbon', side: 'right' }),
    [rightConfig]
  )
  const ribbons = useMemo(() => [leftRibbon, rightRibbon], [leftRibbon, rightRibbon])

  // Global window reference for inspection & automated evaluation
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__WIREFRAME_CONFIG__ = {
        linkSides,
        left: leftConfig,
        right: rightConfig,
        ribbons,
        animationSpeeds,
      }
    }
  }, [linkSides, leftConfig, rightConfig, ribbons, animationSpeeds])

  /**
   * Switch cleanly between mirrored ('both') and independent ('left' | 'right') side editing.
   * When returning to 'both', mirrors the active side onto both wings so symmetry stays true.
   */
  const setSideMode = useCallback((mode) => {
    if (mode === 'both') {
      const source = activeSideTab === 'right' ? rightConfig : leftConfig
      setLinkSides(true)
      setActiveSideTab('both')
      startTransition(() => {
        setLeftConfig({ ...source })
        setRightConfig({ ...source })
      })
    } else if (mode === 'left' || mode === 'right') {
      setLinkSides(false)
      setActiveSideTab(mode)
    }
  }, [activeSideTab, leftConfig, rightConfig])

  /**
   * Update a parameter on both sides, or specifically left / right
   */
  const updateParam = useCallback((key, value, targetSide = null) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    const side = targetSide || (linkSides ? 'both' : (activeSideTab === 'right' ? 'right' : 'left'))

    startTransition(() => {
      if (side === 'both') {
        setLeftConfig((prev) => ({ ...prev, [key]: value }))
        setRightConfig((prev) => ({ ...prev, [key]: value }))
      } else if (side === 'left') {
        setLeftConfig((prev) => ({ ...prev, [key]: value }))
      } else if (side === 'right') {
        setRightConfig((prev) => ({ ...prev, [key]: value }))
      }
    })
  }, [linkSides, activeSideTab])

  /**
   * Update a parameter specifically for an individual ribbon (by side or id)
   */
  const updateRibbonParam = useCallback((sideOrId, key, value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    startTransition(() => {
      if (sideOrId === 'left' || sideOrId === 0) {
        setLeftConfig((prev) => ({ ...prev, [key]: value }))
      } else if (sideOrId === 'right' || sideOrId === 1) {
        setRightConfig((prev) => ({ ...prev, [key]: value }))
      }
    })
  }, [])

  /**
   * Reset a subset of parameter keys back to defaults for the active target side(s)
   */
  const resetParams = useCallback((keys) => {
    if (!Array.isArray(keys) || keys.length === 0) return
    const side = linkSides ? 'both' : (activeSideTab === 'right' ? 'right' : 'left')
    const patch = {}
    for (const k of keys) {
      if (k in DEFAULT_SIDE_CONFIG) {
        patch[k] = DEFAULT_SIDE_CONFIG[k]
      }
    }
    startTransition(() => {
      if (side === 'both' || side === 'left') {
        setLeftConfig((prev) => ({ ...prev, ...patch }))
      }
      if (side === 'both' || side === 'right') {
        setRightConfig((prev) => ({ ...prev, ...patch }))
      }
    })
  }, [linkSides, activeSideTab])

  const applyPreset = useCallback((presetKey) => {
    const preset = PRESETS[presetKey]
    if (!preset) return
    setLinkSides(true)
    setActiveSideTab('both')
    setLeftConfig({ ...preset.config })
    setRightConfig({ ...preset.config })
  }, [])

  const updateAnimationSpeed = useCallback((key, value) => {
    if (!(key in DEFAULT_ANIMATION_SPEEDS)) return
    const num = Number(value)
    if (!Number.isFinite(num)) return
    const clamped = Math.max(0, Math.min(4, num))
    setAnimationSpeeds((prev) => ({ ...prev, [key]: clamped }))
  }, [])

  const resetAnimationSpeeds = useCallback((keys = null) => {
    if (Array.isArray(keys) && keys.length > 0) {
      setAnimationSpeeds((prev) => {
        const next = { ...prev }
        for (const k of keys) {
          if (k in DEFAULT_ANIMATION_SPEEDS) {
            next[k] = DEFAULT_ANIMATION_SPEEDS[k]
          }
        }
        return next
      })
      return
    }
    setAnimationSpeeds({ ...DEFAULT_ANIMATION_SPEEDS })
  }, [])

  const resetToDefaults = useCallback(() => {
    setLinkSides(true)
    setActiveSideTab('both')
    setLeftConfig({ ...DEFAULT_SIDE_CONFIG })
    setRightConfig({ ...DEFAULT_SIDE_CONFIG })
    setAnimationSpeeds({ ...DEFAULT_ANIMATION_SPEEDS })
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY)
        localStorage.removeItem(LEGACY_STORAGE_KEY)
      } catch {
        // ignore
      }
    }
  }, [])

  const saveToLocalStorage = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            _version: CONFIG_SCHEMA_VERSION,
            linkSides,
            left: leftConfig,
            right: rightConfig,
            animationSpeeds,
          })
        )
        localStorage.removeItem(LEGACY_STORAGE_KEY)
        return true
      } catch (e) {
        console.error('Failed to save to localStorage', e)
        return false
      }
    }
    return false
  }, [linkSides, leftConfig, rightConfig, animationSpeeds])

  const copyConfigJson = useCallback(async () => {
    const payload = linkSides
      ? { _version: CONFIG_SCHEMA_VERSION, ...leftConfig, animationSpeeds }
      : { _version: CONFIG_SCHEMA_VERSION, left: leftConfig, right: rightConfig, animationSpeeds }
    const jsonStr = JSON.stringify(payload, null, 2)
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(jsonStr)
        return true
      } catch (err) {
        console.warn('Clipboard write failed, trying execCommand fallback', err)
      }
    }
    if (typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea')
        ta.value = jsonStr
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        ta.style.pointerEvents = 'none'
        document.body.appendChild(ta)
        ta.select()
        const copied = document.execCommand('copy')
        document.body.removeChild(ta)
        if (copied) return true
      } catch (err) {
        console.warn('execCommand fallback failed', err)
      }
    }
    return false
  }, [linkSides, leftConfig, rightConfig, animationSpeeds])

  const loadCustomJson = useCallback((jsonInput) => {
    try {
      const parsed = typeof jsonInput === 'string' ? JSON.parse(jsonInput) : jsonInput
      const version = Number(parsed?._version ?? 0)
      const result = parseSidePayload(parsed, { migrateLegacy: version < CONFIG_SCHEMA_VERSION })
      if (!result) return false
      if (result.hasSideChanges) {
        setLeftConfig(result.left)
        setRightConfig(result.right)
        setLinkSides(result.linkSides)
        setActiveSideTab(result.activeSideTab)
      }
      if (
        isPlainObject(parsed.animationSpeeds) ||
        'waveSpeed' in parsed ||
        'neuralSpeed' in parsed ||
        result.hasSideChanges
      ) {
        setAnimationSpeeds(result.animationSpeeds)
      }
      return true
    } catch (err) {
      console.error('Failed to parse JSON config', err)
      return false
    }
  }, [])

  const activePresetKey = useMemo(() => {
    if (!linkSides) return null
    for (const [key, item] of Object.entries(PRESETS)) {
      if (configsMatch(leftConfig, item.config)) return key
    }
    return null
  }, [linkSides, leftConfig])

  const value = useMemo(() => ({
    ribbons,
    leftConfig,
    rightConfig,
    animationSpeeds,
    setLeftConfig,
    setRightConfig,
    linkSides,
    setLinkSides,
    activeSideTab,
    setActiveSideTab,
    setSideMode,
    activePresetKey,
    updateParam,
    updateRibbonParam,
    updateAnimationSpeed,
    resetAnimationSpeeds,
    resetParams,
    applyPreset,
    resetToDefaults,
    saveToLocalStorage,
    copyConfigJson,
    loadCustomJson,
    DEFAULT_SIDE_CONFIG,
    DEFAULT_ANIMATION_SPEEDS,
    PRESETS,
  }), [
    ribbons,
    leftConfig,
    rightConfig,
    animationSpeeds,
    linkSides,
    activeSideTab,
    setSideMode,
    activePresetKey,
    updateParam,
    updateRibbonParam,
    updateAnimationSpeed,
    resetAnimationSpeeds,
    resetParams,
    applyPreset,
    resetToDefaults,
    saveToLocalStorage,
    copyConfigJson,
    loadCustomJson,
  ])

  return (
    <WireframeConfigContext.Provider value={value}>
      {children}
    </WireframeConfigContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWireframeConfig() {
  const ctx = useContext(WireframeConfigContext)
  if (!ctx) {
    return {
      ribbons: [
        { ...DEFAULT_SIDE_CONFIG, id: 0, label: 'Left Ribbon', side: 'left' },
        { ...DEFAULT_SIDE_CONFIG, id: 1, label: 'Right Ribbon', side: 'right' },
      ],
      leftConfig: DEFAULT_SIDE_CONFIG,
      rightConfig: DEFAULT_SIDE_CONFIG,
      animationSpeeds: DEFAULT_ANIMATION_SPEEDS,
      setLeftConfig: () => {},
      setRightConfig: () => {},
      linkSides: true,
      setLinkSides: () => {},
      activeSideTab: 'both',
      setActiveSideTab: () => {},
      setSideMode: () => {},
      activePresetKey: 'default',
      updateParam: () => {},
      updateRibbonParam: () => {},
      updateAnimationSpeed: () => {},
      resetAnimationSpeeds: () => {},
      resetParams: () => {},
      applyPreset: () => {},
      resetToDefaults: () => {},
      saveToLocalStorage: () => false,
      copyConfigJson: async () => false,
      loadCustomJson: () => false,
      DEFAULT_SIDE_CONFIG,
      DEFAULT_ANIMATION_SPEEDS,
      PRESETS,
    }
  }
  return ctx
}
