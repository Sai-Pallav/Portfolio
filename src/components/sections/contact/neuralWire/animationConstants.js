import * as THREE from 'three'

export const SIGNAL_CYCLE_SECONDS = 24
export const SIGNAL_FLASH_ATTACK_SECONDS = 0.12
export const SIGNAL_RIPPLE_OFFSET = 32
export const SIGNAL_FEATURE_FLASH_OFFSET = 64
export const DEPTH_NORM_EPS = 0.015

export const ANIMATION_CONTRACT_VERSION = '5.0.0'

export const SIDE_ANIMATION_CONFIG = {
  left: {
    waveSpeed: 0.55,       // rad/s (approx 11.4s period)
    waveFreq: 11.62,       // k (approx 1.85 cycles along formation)
    rotIntensity: 1.0,     // amplitude multiplier
    sidePhase: 0.0,        // starting phase
    seed: 104729,          // deterministic PRNG seed for topology
  },
  right: {
    waveSpeed: 0.48,       // slightly slower, organic difference
    waveFreq: 12.25,       // slightly higher cycle density
    rotIntensity: 1.0,
    sidePhase: 0.65,       // phase offset for organic asymmetry
    seed: 1299709,         // distinct PRNG seed
  },
}

/**
 * Pure JavaScript equivalent of computeNeuralDeformation for testing and verification.
 */
export function computeNeuralDeformationJS(
  basePos,
  u,
  weight,
  layer = 0.0,
  time = 0.0,
  waveSpeed = 0.55,
  waveFreq = 11.62,
  rotIntensity = 1.0,
  sidePhase = 0.0
) {
  if (weight <= 0.0001) {
    return { pos: basePos.clone(), depthCue: 1.0 }
  }

  // Outward traveling wave phase: angle = k * u - omega * time + sidePhase
  const angle = waveFreq * u - waveSpeed * time + sidePhase

  // Progressive envelope: strictly 0 near globe
  const innerEnv = THREE.MathUtils.smoothstep(u, 0.06, 0.32)
  const outerRamp = THREE.MathUtils.lerp(0.40, 1.0, THREE.MathUtils.smoothstep(u, 0.32, 0.95))
  const amp = innerEnv * outerRamp * weight * rotIntensity

  const yCenter = 0.3164 * u * u
  const deltaY = basePos.y - yCenter
  const deltaZ = basePos.z

  // 3D Corkscrew deformation
  const sinA = Math.sin(angle)
  const cosA = Math.cos(angle)
  const waveY = sinA * (0.020 * 1.13) * amp
  const waveZ = cosA * (0.120 * 1.13) * amp

  const rollY = (-deltaZ * sinA * 0.075 + deltaY * (cosA - 1.0) * 0.030) * amp
  const rollZ = (deltaZ * (cosA - 1.0) + deltaY * sinA * 0.120) * amp

  const deformedPos = new THREE.Vector3(
    basePos.x,
    basePos.y + waveY + rollY,
    basePos.z + waveZ + rollZ
  )

  const depthCue = Math.min(1.40, Math.max(0.65, 1.0 + (deformedPos.z + layer * 0.02) * 0.50))
  return { pos: deformedPos, depthCue }
}

// Scalar operations shared by the samplers. Preserve Three's evaluation order
// without importing the browser entry point into the geometry worker.
export const MathUtils = {
  clamp: (x, min, max) => Math.max(min, Math.min(max, x)),
  lerp: (x, y, t) => (1 - t) * x + t * y,
  euclideanModulo: (n, m) => ((n % m) + m) % m,
  smoothstep(x, min, max) {
    if (x <= min) return 0
    if (x >= max) return 1
    const t = (x - min) / (max - min)
    return t * t * (3 - 2 * t)
  },
  smootherstep(x, min, max) {
    if (x <= min) return 0
    if (x >= max) return 1
    const t = (x - min) / (max - min)
    return t * t * t * (t * (t * 6 - 15) + 10)
  },
}
