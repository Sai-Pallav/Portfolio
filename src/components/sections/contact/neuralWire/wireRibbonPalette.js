import * as THREE from 'three'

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
