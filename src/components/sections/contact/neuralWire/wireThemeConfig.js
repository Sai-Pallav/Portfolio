import * as THREE from 'three'

/**
 * Centralized theme-aware visual configuration for the 3D Neural Wire Structures.
 * Fully harmonized with the portfolio's themes (themes.js, themes.css, and Contact3DObject.jsx)
 * without dissonant, clashing color contaminations.
 */

export const WIRE_THEME_PALETTES = {
  // 1. Obsidian Terminal: Calibrated for linear-output custom shaders to match true #2563eb / #6366f1 / #3b82f6 royal cobalt
  'obsidian': {
    primaryWire: '#6096f9',
    secondaryWire: '#7e78f6',
    connectionNode: '#82b5fd',
    highlightNode: '#f1f5ff',
    particle: '#97c6fe',
    wireOpacity: 0.85,
    glowIntensity: 0.80,
    ribbonAuraScale: 0.68,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#1d366d',
    neuralBaseColor: '#173478',
    neuralMidColor: '#4074cc',
    neuralHotColor: '#f4f8ff',
    neuralHazeScale: 0.28,
    neuralHazeAlphaCap: 0.012,
    neuralLineScale: 0.86,
    neuralPointScale: 0.87,
  },
  // 2. Electric Blue: Calibrated for linear-output custom shaders to match true #00e5ff / #0077ff / #38bdf8 electric cyan-blue
  'electric-blue': {
    primaryWire: '#14baf2',
    secondaryWire: '#1d88f8',
    connectionNode: '#3ec2fa',
    highlightNode: '#dcf2ff',
    particle: '#6ccafa',
    wireOpacity: 0.80,
    glowIntensity: 0.74,
    ribbonAuraScale: 0.64,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#143a68',
    neuralBaseColor: '#103563',
    neuralMidColor: '#2976b8',
    neuralHotColor: '#edf8ff',
    neuralHazeScale: 0.33,
    neuralHazeAlphaCap: 0.012,
    neuralLineScale: 0.99,
    neuralPointScale: 0.93,
  },
  // 3. Nordic Frost: Calibrated for linear-output custom shaders to match true #3b82f6 / #6366f1 / #60a5fa crisp frost-blue
  'nordic-frost': {
    primaryWire: '#60a2f8',
    secondaryWire: '#7e84f4',
    connectionNode: '#82bffa',
    highlightNode: '#f4f9ff',
    particle: '#a0cefb',
    wireOpacity: 0.81,
    glowIntensity: 0.75,
    ribbonAuraScale: 0.65,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#203a6c',
    neuralBaseColor: '#19356b',
    neuralMidColor: '#4879c4',
    neuralHotColor: '#f5f9ff',
    neuralHazeScale: 0.326,
    neuralHazeAlphaCap: 0.012,
    neuralLineScale: 0.88,
    neuralPointScale: 0.88,
  },
  // 4. Midnight Violet: Calibrated for linear-output custom shaders to match true #a78bfa / #9f7aea royal violet
  'midnight-violet': {
    primaryWire: '#bc95f1',
    secondaryWire: '#b181e7',
    connectionNode: '#ceb8fa',
    highlightNode: '#f8f5ff',
    particle: '#d1b8f9',
    wireOpacity: 0.78,
    glowIntensity: 0.72,
    ribbonAuraScale: 0.64,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#50396e',
    neuralBaseColor: '#46256d',
    neuralMidColor: '#8c66c4',
    neuralHotColor: '#f7f3ff',
    neuralHazeScale: 0.34,
    neuralHazeAlphaCap: 0.014,
    neuralLineScale: 0.92,
    neuralPointScale: 0.96,
    neuralNodeFrontTint: [0.92, 0.86, 1.0],
    neuralHubWhite: [0.99, 0.98, 1.0],
    neuralNearStarTint: [0.98, 0.96, 1.0],
  },
  // 5. Emerald Noir: Calibrated for linear-output custom shaders with BT.709 green luminance restraint matching midnight-violet
  'emerald-noir': {
    primaryWire: '#14ba82',
    secondaryWire: '#16b8a6',
    connectionNode: '#34d399',
    highlightNode: '#e6fff5',
    particle: '#66e2b4',
    wireOpacity: 0.785,
    glowIntensity: 0.73,
    ribbonAuraScale: 0.62,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#134332',
    neuralBaseColor: '#1c7b57',
    neuralMidColor: '#298a65',
    neuralHotColor: '#eefcf6',
    neuralHazeScale: 0.263,
    neuralHazeAlphaCap: 0.011,
    neuralLineScale: 0.65,
    neuralPointScale: 0.81,
  },
  // 6. Graphite: Calibrated for linear-output custom shaders with cool silver-slate contrast matching midnight-violet
  'graphite': {
    primaryWire: '#9ca3af',
    secondaryWire: '#777e8b',
    connectionNode: '#c5ccd6',
    highlightNode: '#f4f7fb',
    particle: '#c7cdd6',
    wireOpacity: 0.82,
    glowIntensity: 0.70,
    ribbonAuraScale: 0.62,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#46494e',
    neuralBaseColor: '#555b67',
    neuralMidColor: '#7a818d',
    neuralHotColor: '#f6f8fb',
    neuralHazeScale: 0.246,
    neuralHazeAlphaCap: 0.010,
    neuralLineScale: 0.695,
    neuralPointScale: 0.865,
  },
  // 7. Professional: Alias of Obsidian Terminal (--accent #2563eb, --accent-secondary #6366f1, --accent-hover #3b82f6)
  'professional': {
    primaryWire: '#6096f9',
    secondaryWire: '#7e78f6',
    connectionNode: '#82b5fd',
    highlightNode: '#f1f5ff',
    particle: '#97c6fe',
    wireOpacity: 0.85,
    glowIntensity: 0.80,
    ribbonAuraScale: 0.68,
    ribbonMaxAlpha: 0.72,
    neuralHazeColor: '#1d366d',
    neuralBaseColor: '#173478',
    neuralMidColor: '#4074cc',
    neuralHotColor: '#f4f8ff',
    neuralHazeScale: 0.28,
    neuralHazeAlphaCap: 0.012,
    neuralLineScale: 0.86,
    neuralPointScale: 0.87,
  },
}

/**
 * Retrieves the theme configuration, with fallback to DOM CSS custom properties.
 * @param {string} themeKey
 * @returns {typeof WIRE_THEME_PALETTES['obsidian']}
 */
export function getWireThemeConfig(themeKey) {
  if (Object.hasOwn(WIRE_THEME_PALETTES, themeKey)) {
    return WIRE_THEME_PALETTES[themeKey]
  }

  // Fallback to DOM CSS variables for unknown or custom themes
  if (typeof document !== 'undefined') {
    try {
      const styles = getComputedStyle(document.documentElement)
      const accent = styles.getPropertyValue('--accent').trim() || '#00d2ff'
      const hover = styles.getPropertyValue('--accent-hover').trim() || accent
      const secondary = styles.getPropertyValue('--accent-secondary').trim() || hover
      return {
        primaryWire: accent,
        secondaryWire: secondary,
        connectionNode: hover,
        highlightNode: '#ffffff',
        particle: hover,
        wireOpacity: 0.78,
        glowIntensity: 0.72,
        ribbonAuraScale: 0.64,
        ribbonMaxAlpha: 0.72,
        neuralHazeScale: 0.34,
        neuralHazeAlphaCap: 0.014,
        neuralLineScale: 0.92,
        neuralPointScale: 0.96,
      }
    } catch {
      // Ignore styles access errors on SSR
    }
  }

  return WIRE_THEME_PALETTES['obsidian']
}

/**
 * Computes the 7 ribbon color slots + aura scale for WirePaths shader uniforms:
 * [0: silk secondary, 1: silk bright, 2: silk primary, 3: primary aura,
 *  4: secondary aura, 5: secondary core, 6: primary core].
 */
export function computeWireRibbonPalette(theme = {}) {
  const primaryColor = new THREE.Color(theme.primaryWire || '#0048ff')
  const secondaryColor = new THREE.Color(theme.secondaryWire || theme.primaryWire || '#6366f1')
  const connectionColor = new THREE.Color(theme.connectionNode || theme.primaryWire || '#30d5ff')
  const highlightColor = new THREE.Color(theme.highlightNode || '#e0ffff')
  const auraScale = theme.ribbonAuraScale ?? 0.64

  const silkPrimary = primaryColor.clone().multiplyScalar(0.82)
  const secondaryMix = secondaryColor.clone().lerp(primaryColor, 0.25)

  return {
    auraScale,
    colors: [
      secondaryColor.clone().multiplyScalar(0.84),
      connectionColor.clone().multiplyScalar(0.88),
      silkPrimary,
      primaryColor.clone().multiplyScalar(0.55),
      secondaryMix.clone().multiplyScalar(0.55),
      highlightColor.clone().lerp(secondaryMix, 0.35),
      highlightColor.clone().lerp(primaryColor, 0.35),
    ],
  }
}
