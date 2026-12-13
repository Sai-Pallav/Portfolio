import * as THREE from 'three'

// Disable unused R3F 3D mesh raycasting/pointer listeners (interactive icons are DOM overlays)
export const NOOP_EVENTS = () => ({
  enabled: false,
  priority: 0,
  connect() { },
  disconnect() { },
  handlers: {},
})

// Scene constants
export const SCENE_CONFIG = {
  dpr: [1, 1.5],
  camera: { position: [0, 0, 8], fov: 45 },
  globe: {
    radius: 2.0,
    glassRadius: 1.96,
    haloRadius: 2.08,
    wireframeOpacity: 0.12,
    pointsOpacity: 0.50,
    glowIntensity: 0.75,
    glowPower: 4.8,
  },
  orbit: {
    radius: 2.45,
  },
  proximity: { maxDistance: 220, minDistance: 40, minFactor: 0.05 },
  particles: { seed: 42, count: 30, minRadius: 2.4, spread: 2.0 },
}

// Named constants for framerate-independent easing rates
export const LERP = {
  hoverDecel: 4.5,
  iconScale: 14.0,
  proximitySpeed: 3.5,
  hoverGlowIn: 8.0,
  hoverGlowOut: 4.8,
}

// Simple pure seed-based LCG PRNG helper to keep render-phase calculations pure
export const createPRNG = (seed) => {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

// Issue #5: Mathematically correct framerate-independent exponential decay
export const lerpFI = (current, target, factor, delta) =>
  current + (target - current) * (1.0 - Math.exp(-factor * delta))

// Toggle to enable/disable the orbiting social & contact icons on the rings
export const ENABLE_ORBITING_ICONS = true
// 3D ORBITAL RING GEOMETRY
// =============================================================================
// The 3 orbital rings around the globe are arranged with symmetric 60° relative separation:
//   - Ring 0 (equatorial anchor): 0° azimuth tilt
//   - Ring 1 (slanted left): -60° azimuth tilt (60° to Ring 0)
//   - Ring 2 (slanted right): +60° azimuth tilt (120° to Ring 1, 60° to Ring 0)
//
// In local ring space, the torus lies in the XY plane. Applying Rx(65°) inclination
// followed by Rz(deg) creates 3 symmetrically distributed orbital planes (0°, -60°, +60°)
// wrapping gracefully around the globe with consistent bilateral spacing.
// =============================================================================
const radTilt = 65 * (Math.PI / 180)
const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), radTilt)

// Precomputed static quaternions for the 3 orbital rings symmetrically centered at the top: 0°, -60°, +60°
export const ORBIT_RING_ANGLES = [0, -60, 60]
export const ORBIT_RING_QUATERNIONS = ORBIT_RING_ANGLES.map((deg) => {
  const qZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), deg * (Math.PI / 180))
  return qZ.multiply(qTilt).normalize()
})

export const DYNAMIC_RING_EDGE_GLIDE = 0.14

export const RINGS = [
  { ringSpeed: 0.0287, iconSpeed: 0.238, zOffset: 0.00 },
  { ringSpeed: -0.0223, iconSpeed: -0.198, zOffset: 0.00 },
  { ringSpeed: 0.0331, iconSpeed: 0.271, zOffset: 0.00 },
]

export const MOTION = {
  maxDelta: 0.05,
  timeWrap: 100000,
  camera: { xSin: 0.058, xCos: 0.143, yCos: 0.039, ySin: 0.106, primary: 0.035, secondary: 0.015 },
  outerWireY: 0.069,
  innerWireY: 0.0473,
  innerWireX: 0.0139,
  pointsY: 0.083,
  pointsX: 0.0188,
  pulse: { base: 0.025, speed: 0.76, amplitude: 0.005, min: 0.3, range: 0.7 },
  particlesY: 0.0128,
  particlesX: 0.0077,
  hoverSpeed: 0.08,
}

export const PROJECTION = {
  minScale: 0.94,
  scaleRange: 0.08,
  hoverScale: 0.04,
  hysteresis: 0.04,
  rearOpacity: 0.20,
  coreRadius: 2.05,
  outerRadius: 2.48,
  frontLimb: 0.55,
  backLimb: -0.05,
  iconHalfSize: 34.0,
  positionSteps: 10,
  scaleSteps: 500,
  glowSteps: 100,
  activeZ: 1010,
  normalZ: 10,
  rankStep: 10,
}

export function getGlobeScale(width) {
  if (width < 300) return 0.55
  if (width > 380) return 0.78
  return 0.55 + ((width - 300) / 80) * 0.23
}
