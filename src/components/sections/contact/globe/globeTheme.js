import { useLayoutEffect, useMemo, useState } from 'react'
import * as THREE from 'three'

const DEFAULT_GLOBE_CALIBRATION = {
  glassTintColor: null,
  innerWireLiftColor: null,
  innerWireLiftWeight: 0,
  outerWireLiftColor: null,
  outerWireLiftWeight: 0,
  outerWireAlphaScale: null,
  pointsTintColor: '#ffffff',
  pointsTintWeight: 0.22,
  haloLiftColor: null,
  haloLiftWeight: 0,
  haloIntensityScale: null,
}

// --- Theme Palettes for all portfolio themes ---
const THEME_PALETTES = {
  'obsidian': {
    primary: '#2563eb',
    secondary: '#6366f1',
    hover: '#3b82f6',
  },
  'midnight-violet': {
    primary: '#a78bfa',
    secondary: '#9f7aea',
    hover: '#c4b5fd',
    innerWireLiftColor: '#a5b4fc',
    innerWireLiftWeight: 0.18,
    outerWireLiftColor: '#ddd6fe',
    outerWireLiftWeight: 0.28,
    outerWireAlphaScale: 1.15,
    pointsTintColor: '#eef2ff',
    pointsTintWeight: 0.38,
    haloLiftColor: '#c7d2fe',
    haloLiftWeight: 0.22,
    haloIntensityScale: 0.78,
  },
  'emerald-noir': {
    primary: '#10b981',
    secondary: '#14b8a6',
    hover: '#34d399',
  },
  'graphite': {
    primary: '#9ca3af',
    secondary: '#6b7280',
    hover: '#d1d5db',
  },
  'nordic-frost': {
    primary: '#3b82f6',
    secondary: '#6366f1',
    hover: '#60a5fa',
  },
  'electric-blue': {
    primary: '#00c8e2',
    secondary: '#0077ff',
    hover: '#38bdf8',
    glassTintColor: '#1c4a8c',
    haloIntensityScale: 0.78,
  },
  'professional': {
    primary: '#2563eb',
    secondary: '#6366f1',
    hover: '#3b82f6',
  },
}

// --- Universal Perceptual Luminance Normalization Helper ---
// Computes ITU-R BT.709 relative luminance and applies a continuous photometric
// power curve to achieve consistent perceived brightness across all hues without hardcoding.
const computeThemeLuminanceComp = (hex) => {
  try {
    const col = new THREE.Color(hex)
    const lum = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b
    return Math.pow(0.38 / Math.max(0.15, Math.min(0.85, lum)), 0.35)
  } catch {
    return 1.0
  }
}

// --- CPU-Precomputed Optical Glass Ring Uniforms ---
export const computeRingThemeUniforms = (primaryCol) => {
  const r = primaryCol.r
  const g = primaryCol.g
  const b = primaryCol.b

  // Standard Rec. 709 / CIE 1931 relative luminance (primaryCol is already linear-sRGB):
  const colorLum = r * 0.2126 + g * 0.7152 + b * 0.0722
  const clampedLum = Math.min(0.85, Math.max(0.15, colorLum))
  const lumComp = Math.pow(0.38 / clampedLum, 0.35)

  // Chromatic saturation of active theme color:
  const maxC = Math.max(r, g, b)
  const minC = Math.min(r, g, b)
  const colorSat = maxC > 0.001 ? Math.min(1.0, Math.max(0.0, (maxC - minC) / maxC)) : 0.0

  // Dielectric glass exhibits a neutral white specular core (matches GLSL vec3(0.98, 0.99, 1.00)):
  const wR = 0.98
  const wG = 0.99
  const wB = 1.00

  const sheenAccentWeight = 0.22 + (0.45 - 0.22) * colorSat
  const sheenR = wR + (r - wR) * sheenAccentWeight
  const sheenG = wG + (g - wG) * sheenAccentWeight
  const sheenB = wB + (b - wB) * sheenAccentWeight

  const uKeySpecColor = new THREE.Vector3(
    sheenR + (wR - sheenR) * 0.70,
    sheenG + (wG - sheenG) * 0.70,
    sheenB + (wB - sheenB) * 0.70
  )
  const uFillSpecColor = new THREE.Vector3(sheenR, sheenG, sheenB)

  const edgeAccentWeight = 0.25 + (0.50 - 0.25) * colorSat
  const uEdgeTint = new THREE.Vector3(
    wR + (r - wR) * edgeAccentWeight,
    wG + (g - wG) * edgeAccentWeight,
    wB + (b - wB) * edgeAccentWeight
  )

  const bodyWhiteWeight = 0.25 + (0.40 - 0.25) * colorSat
  const uGlassBodyTint = new THREE.Vector3(
    r + (wR - r) * bodyWhiteWeight,
    g + (wG - g) * bodyWhiteWeight,
    b + (wB - b) * bodyWhiteWeight
  )

  return {
    uKeySpecColor,
    uFillSpecColor,
    uEdgeTint,
    uGlassBodyTint,
    uLumComp: lumComp,
  }
}

export function applyRingThemeUniforms(mat, ringThemeUniforms) {
  mat.uniforms.uKeySpecColor.value.copy(ringThemeUniforms.uKeySpecColor)
  mat.uniforms.uFillSpecColor.value.copy(ringThemeUniforms.uFillSpecColor)
  mat.uniforms.uEdgeTint.value.copy(ringThemeUniforms.uEdgeTint)
  mat.uniforms.uGlassBodyTint.value.copy(ringThemeUniforms.uGlassBodyTint)
  mat.uniforms.uLumComp.value = ringThemeUniforms.uLumComp
}

// Each DOM wrapper owns its palette. The R3F scene can be replaced independently.
function createGlobeTheme(initialThemeKey, initialPalette) {
  const paletteState = {
    ...DEFAULT_GLOBE_CALIBRATION,
    ...initialPalette,
    key: initialThemeKey,
    lumComp: computeThemeLuminanceComp(initialPalette.primary),
    version: 0,
  }

  const themeListeners = new Set()

  function subscribe(listener) {
    themeListeners.add(listener)
    return () => themeListeners.delete(listener)
  }

  function notify() {
    themeListeners.forEach((listener) => listener())
  }

  function applyThemeColors(key, palette) {
    if (
      paletteState.key === key &&
      paletteState.primary === palette.primary &&
      paletteState.secondary === palette.secondary &&
      paletteState.hover === palette.hover &&
      Object.keys(DEFAULT_GLOBE_CALIBRATION).every(k => paletteState[k] === palette[k])
    ) return

    Object.assign(paletteState, DEFAULT_GLOBE_CALIBRATION, palette, {
      key,
      lumComp: computeThemeLuminanceComp(palette.primary),
      version: paletteState.version + 1,
    })
    notify()
  }

  return { palette: paletteState, applyThemeColors, subscribe }
}

export function useGlobeTheme(themeKey, wireTheme) {
  // Named palettes retain their own globe calibration. Only custom themes
  // use the same computed CSS sample as the wire scene.
  const palette = useMemo(() => ({
    ...DEFAULT_GLOBE_CALIBRATION,
    ...(Object.hasOwn(THEME_PALETTES, themeKey)
      ? THEME_PALETTES[themeKey]
      : { primary: wireTheme.primaryWire, secondary: wireTheme.secondaryWire, hover: wireTheme.connectionNode }),
  }), [themeKey, wireTheme])
  const [theme] = useState(() => createGlobeTheme(themeKey, palette))

  useLayoutEffect(() => {
    theme.applyThemeColors(themeKey, palette)
  }, [theme, themeKey, palette])

  return theme
}
