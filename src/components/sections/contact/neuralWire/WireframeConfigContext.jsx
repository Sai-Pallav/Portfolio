import { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { GeometryInputContext, useGeometryInputScheduler } from './controller/useGeometryInputScheduler'
import { setWaveAnimationPaused, setNeuralAnimationPaused } from './animationContract'
import { connectWireClock, createWireClockStore } from './wireClockStore'
import {
  clampParamValue,
  clearStoredWireConfig,
  commitWireMigration,
  exportWireConfig,
  getActiveWirePreset,
  parseWireConfig,
  readInitialStoredWireConfig,
  saveWireConfig,
} from './wireConfigStorage'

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
  amplitude: 1.8,            // Wave oscillation amplitude multiplier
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
export const PARAM_BOUNDS = {
  lengthMultiplier: { min: 0.2, max: 3.0 },
  breadthMultiplier: { min: 0.2, max: 3.5 },
  depthMultiplier: { min: 0.1, max: 3.0 },
  strandSpread: { min: 0.1, max: 3.0 },
  stringCount: { min: 2, max: 30, integer: true },
  stringWidth: { min: 0.2, max: 4.0 },
  innerExtension: { min: -2.0, max: 3.0 },
  outerExtension: { min: -2.0, max: 12.0 },
  outerFlexibility: { min: 0.0, max: 3.0 },
  outerFlare: { min: 0.0, max: 3.0 },
  outerFade: { min: 0.0, max: 0.45 },
  amplitude: { min: 0.0, max: 3.0 },
  frequency: { min: 0.2, max: 5.0 },
  zAmplitude: { min: 0.0, max: 3.0 },
  wingSweep: { min: -0.8, max: 1.5 },
  ribbon1Amp: { min: 0.0, max: 3.0 },
  ribbon2Amp: { min: 0.0, max: 3.0 },
  ribbon3Amp: { min: 0.0, max: 3.0 },
  ribbon4Amp: { min: 0.0, max: 3.0 },
  ribbon1YOffset: { min: -1.5, max: 1.5 },
  ribbon2YOffset: { min: -1.5, max: 1.5 },
  ribbon3YOffset: { min: -1.5, max: 1.5 },
  ribbon4YOffset: { min: -1.5, max: 1.5 },
  ribbon1Freq: { min: 0.2, max: 3.0 },
  ribbon2Freq: { min: 0.2, max: 3.0 },
  ribbon3Freq: { min: 0.2, max: 3.0 },
  ribbon4Freq: { min: 0.2, max: 3.0 },
  distRibbon01: { min: -0.8, max: 1.5 },
  distRibbon12: { min: -0.8, max: 1.5 },
  distRibbon23: { min: -0.8, max: 1.5 },
  ribbonSpacingOuter: { min: 0.0, max: 3.0 },
  ribbonSpacingInner: { min: 0.0, max: 2.0 },
  innerGap: { min: -1.0, max: 1.0 },
  innerYOffset: { min: -2.0, max: 2.0 },
  innerFade: { min: 0.01, max: 0.80 },
  outerXOffset: { min: -2.0, max: 2.0 },
  outerYOffset: { min: -4.0, max: 4.0 },
  outerZOffset: { min: -3.0, max: 3.0 },
  yOffset: { min: -2.5, max: 2.5 },
  xOffset: { min: -2.0, max: 2.0 },
  zOffset: { min: -3.0, max: 3.0 },
  tiltZ: { min: -60, max: 60 },
  pitchX: { min: -60, max: 60 },
  yawY: { min: -60, max: 60 },
  wireOpacity: { min: 0.0, max: 2.0 },
  glowIntensity: { min: 0.0, max: 3.0 },
  nodeScale: { min: 0.0, max: 3.0 },
}

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_ANIMATION_SPEEDS = {
  waveSpeed: 1,
  neuralSpeed: 1,
  nodeWanderSpeed: 1.5,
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
      lengthMultiplier: 1.35,
      innerExtension: 0.65,
      outerExtension: 1.6,
      outerYOffset: 0.35,
      wingSweep: 0.28,
      amplitude: 1.6,
      breadthMultiplier: 1.55,
    },
  },
  highAmplitude: {
    name: 'High Amplitude Drama',
    description: 'Pronounced wave crests, wider vertical oscillation and rich depth',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      amplitude: 2.35,
      breadthMultiplier: 2.15,
      zAmplitude: 2.1,
      strandSpread: 1.95,
      wingSweep: 0.22,
      glowIntensity: 1.45,
    },
  },
  thickRibbonBand: {
    name: 'Thick Ribbon Band',
    description: 'Dense, luminous silk volume forming prominent energy bands',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      breadthMultiplier: 2.1,
      strandSpread: 2.4,
      stringCount: 20,
      stringWidth: 1.35,
      depthMultiplier: 0.85,
      wireOpacity: 1.25,
      glowIntensity: 1.45,
      amplitude: 1.5,
    },
  },
  closeGlobeHugger: {
    name: 'Close Globe Connection',
    description: 'Wires start close to the central globe with extended inner length',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      innerExtension: 1.25,
      innerGap: -0.25,
      innerFade: 0.14,
      lengthMultiplier: 1.12,
      amplitude: 1.65,
      glowIntensity: 1.35,
    },
  },
  sleekStreamline: {
    name: 'Sleek Streamline',
    description: 'Minimal, flatter trajectory with subtle refined motion',
    config: {
      ...DEFAULT_SIDE_CONFIG,
      amplitude: 1.0,
      breadthMultiplier: 1.1,
      wingSweep: 0.15,
      strandSpread: 1.0,
      stringWidth: 0.75,
      wireOpacity: 0.85,
      glowIntensity: 1.0,
    },
  },
}

const schema = {
  defaultSideConfig: DEFAULT_SIDE_CONFIG,
  paramBounds: PARAM_BOUNDS,
  defaultAnimationSpeeds: DEFAULT_ANIMATION_SPEEDS,
  presets: PRESETS,
}

const WireframeConfigContext = createContext(null)

export function WireframeConfigProvider({ children }) {
  const [initialState] = useState(() => readInitialStoredWireConfig(schema))
  const [linkSides, setLinkSides] = useState(initialState.isLinked)
  const [activeSideTab, setActiveSideTab] = useState(initialState.isLinked ? 'both' : 'left')
  const [leftConfig, setLeftConfig] = useState(initialState.config.left)
  const [rightConfig, setRightConfig] = useState(initialState.config.right)
  const [animationSpeeds, setAnimationSpeeds] = useState(initialState.animationSpeeds)
  const [clockStore] = useState(createWireClockStore)
  const target = linkSides ? 'both' : activeSideTab

  const applyPatch = useCallback((patch, side = target) => {
    if (side === 'both' || side === 'left') setLeftConfig(prev => ({ ...prev, ...patch }))
    if (side === 'both' || side === 'right') setRightConfig(prev => ({ ...prev, ...patch }))
  }, [target])
  const scheduler = useGeometryInputScheduler(applyPatch, DEFAULT_SIDE_CONFIG)
  const { keys: geometryKeys, flush } = scheduler

  // Save, copy, import and relink can run in the same event as the flush.
  const readCurrentConfig = useCallback(() => {
    const patch = flush()
    return {
      linkSides,
      left: patch && target !== 'right' ? { ...leftConfig, ...patch } : leftConfig,
      right: patch && target !== 'left' ? { ...rightConfig, ...patch } : rightConfig,
      animationSpeeds,
    }
  }, [flush, linkSides, target, leftConfig, rightConfig, animationSpeeds])

  const migrationAttempted = useRef(false)

  useEffect(() => {
    if (!initialState.pendingMigration || migrationAttempted.current) return
    migrationAttempted.current = true
    commitWireMigration(initialState.pendingMigration)
  }, [initialState.pendingMigration])

  useEffect(() => connectWireClock(clockStore), [clockStore])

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
    if (typeof window === 'undefined') return
    const config = { linkSides, left: leftConfig, right: rightConfig, ribbons, animationSpeeds }
    window.__WIREFRAME_CONFIG__ = config
    return () => {
      if (window.__WIREFRAME_CONFIG__ === config) delete window.__WIREFRAME_CONFIG__
    }
  }, [linkSides, leftConfig, rightConfig, ribbons, animationSpeeds])

  /**
   * Switch cleanly between mirrored ('both') and independent ('left' | 'right') side editing.
   * When returning to 'both', mirrors the active side onto both wings synchronously so symmetry stays true.
   */
  const setSideMode = useCallback((mode) => {
    const { left, right } = readCurrentConfig()
    if (mode === 'both') {
      const source = activeSideTab === 'right' ? right : left
      const mirrored = { ...source }
      setLinkSides(true)
      setActiveSideTab('both')
      setLeftConfig(mirrored)
      setRightConfig(mirrored)
    } else if (mode === 'left' || mode === 'right') {
      setLinkSides(false)
      setActiveSideTab(mode)
    }
  }, [activeSideTab, readCurrentConfig])

  /**
   * Update a parameter on both sides, or specifically left / right
   */
  const updateParam = useCallback((key, value, targetSide = null) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    const clamped = clampParamValue(key, value, PARAM_BOUNDS)
    if (geometryKeys.has(key)) flush()
    applyPatch({ [key]: clamped }, targetSide || target)
  }, [applyPatch, flush, geometryKeys, target])

  const updateRibbonParam = useCallback((sideOrId, key, value) => {
    if (sideOrId === 'left' || sideOrId === 0) updateParam(key, value, 'left')
    if (sideOrId === 'right' || sideOrId === 1) updateParam(key, value, 'right')
  }, [updateParam])

  const resetParams = useCallback((keys) => {
    if (!Array.isArray(keys) || keys.length === 0) return
    flush()
    const patch = {}
    for (const k of keys) {
      if (k in DEFAULT_SIDE_CONFIG) patch[k] = DEFAULT_SIDE_CONFIG[k]
    }
    applyPatch(patch)
  }, [applyPatch, flush])

  const applyPreset = useCallback((presetKey) => {
    const preset = PRESETS[presetKey]
    if (!preset) return
    flush()
    setLinkSides(true)
    setActiveSideTab('both')
    setLeftConfig({ ...preset.config })
    setRightConfig({ ...preset.config })
  }, [flush])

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
    flush()
    setLinkSides(true)
    setActiveSideTab('both')
    setLeftConfig({ ...DEFAULT_SIDE_CONFIG })
    setRightConfig({ ...DEFAULT_SIDE_CONFIG })
    setAnimationSpeeds({ ...DEFAULT_ANIMATION_SPEEDS })
    setWaveAnimationPaused(false)
    setNeuralAnimationPaused(false)
    clearStoredWireConfig()
  }, [flush])

  const saveToLocalStorage = useCallback(() => {
    return saveWireConfig(readCurrentConfig())
  }, [readCurrentConfig])

  const copyConfigJson = useCallback(async () => {
    const jsonStr = exportWireConfig(readCurrentConfig())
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
  }, [readCurrentConfig])

  const loadCustomJson = useCallback((jsonInput) => {
    const result = parseWireConfig(jsonInput, schema, readCurrentConfig())
    if (!result) return false
    if (result.hasSideChanges) {
      setLeftConfig(result.left)
      setRightConfig(result.right)
      setLinkSides(result.linkSides)
      setActiveSideTab(result.linkSides ? 'both' : 'left')
    }
    setAnimationSpeeds(result.animationSpeeds)
    return true
  }, [readCurrentConfig])

  const activePresetKey = useMemo(
    () => getActiveWirePreset(leftConfig, linkSides, schema),
    [linkSides, leftConfig]
  )

  // The public setters can replace a side or change the editing target without
  // going through setSideMode. Apply any earlier draft before the replacement.
  const setters = useMemo(() => {
    const afterDraft = set => next => {
      flush()
      set(next)
    }
    return {
      setLeftConfig: afterDraft(setLeftConfig),
      setRightConfig: afterDraft(setRightConfig),
      setLinkSides: afterDraft(setLinkSides),
      setActiveSideTab: afterDraft(setActiveSideTab),
    }
  }, [flush])

  const value = useMemo(() => ({
    clockStore,
    ribbons,
    leftConfig,
    rightConfig,
    animationSpeeds,
    ...setters,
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
    DEFAULT_SIDE_CONFIG,
    DEFAULT_ANIMATION_SPEEDS,
    PARAM_BOUNDS,
    PRESETS,
  }), [
    setters,
    clockStore,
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

  const inputs = useMemo(() => ({ scheduler, config: value }), [scheduler, value])

  return (
    <WireframeConfigContext.Provider value={value}>
      <GeometryInputContext.Provider value={inputs}>
        {children}
      </GeometryInputContext.Provider>
    </WireframeConfigContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWireframeConfig() {
  const ctx = useContext(WireframeConfigContext)
  const clockStore = useMemo(() => ctx?.clockStore ?? createWireClockStore(), [ctx?.clockStore])
  if (!ctx) {
    return {
      clockStore,
      ribbons: [
        { ...DEFAULT_SIDE_CONFIG, id: 0, label: 'Left Ribbon', side: 'left' },
        { ...DEFAULT_SIDE_CONFIG, id: 1, label: 'Right Ribbon', side: 'right' },
      ],
      leftConfig: DEFAULT_SIDE_CONFIG,
      rightConfig: DEFAULT_SIDE_CONFIG,
      animationSpeeds: DEFAULT_ANIMATION_SPEEDS,
      setLeftConfig: () => { },
      setRightConfig: () => { },
      linkSides: true,
      setLinkSides: () => { },
      activeSideTab: 'both',
      setActiveSideTab: () => { },
      setSideMode: () => { },
      activePresetKey: 'default',
      updateParam: () => { },
      updateRibbonParam: () => { },
      updateAnimationSpeed: () => { },
      resetAnimationSpeeds: () => { },
      resetParams: () => { },
      applyPreset: () => { },
      resetToDefaults: () => { },
      saveToLocalStorage: () => false,
      copyConfigJson: async () => false,
      loadCustomJson: () => false,
      DEFAULT_SIDE_CONFIG,
      DEFAULT_ANIMATION_SPEEDS,
      PARAM_BOUNDS,
      PRESETS,
    }
  }
  return ctx
}
