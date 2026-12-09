/**
 * @file animationContract.js
 * Architecture Contract & Deformation Specification for side-wave GPU animation.
 * Version 5.0.0 — Parent-bound outward traveling waves.
 *
 * This contract establishes the mathematical, topological, and attribute guarantees baked into
 * the static BufferGeometries and canonical NeuralWireGraph, ensuring:
 * 1. The neural network lives exclusively in the negative-space gaps between the primary wave strands.
 * 2. Wave crests propagate outward while every vertex keeps its original world X coordinate.
 * 3. The globe stays static and a C2 envelope fixes the inner tip.
 * 4. Neural vertices interpolate their adjacent wave-boundary displacements.
 * 5. The baked rest geometry is exact at t=0 and every full period.
 * 6. Both wings advance from their own inner tips to their outer edges.
 * 7. 100% synchronized deformation between node points and connection edges.
 */

import * as THREE from 'three'
import { createContext } from 'react'

// Wave motion, signal travel, node wander and the ambient effects have separate clocks.
export const FlowTimeContext = createContext({ value: 0 })
export const FlowTrigContext = createContext({ value: new THREE.Vector2(1, 0) })
export const NeuralTimeContext = createContext({
  signal: { value: 0 },
  wander: { value: 0 },
  ambient: { value: 0 },
})
export const FLOW_SPEED = 0.857 // radians per second at 1× playback
export const FLOW_OMEGA = FLOW_SPEED
export const FLOW_PERIOD = 2 * Math.PI / FLOW_SPEED
export const NEURAL_TIME_SCALE = 0.97 // neural animation seconds per real second at 1× playback
export const NEURAL_PHASE_WINDOW_SECONDS = 240
// The signal cycle divides the shader precision window so both wrap together.
export const SIGNAL_CYCLE_SECONDS = 24
export const SIGNAL_FLASH_ATTACK_SECONDS = 0.12
export const SIGNAL_RIPPLE_OFFSET = 32
export const SIGNAL_FEATURE_FLASH_OFFSET = 64
export const DEPTH_DIM_MIN = 0.60
export const DEPTH_DIM_MAX = 1.04
export const DEPTH_NORM_EPS = 0.015

export let isWaveAnimationPaused = false
export let currentWaveAnimationTime = 0
export let isNeuralAnimationPaused = false
export let currentNeuralAnimationTime = 0

export function setCurrentWaveAnimationTime(time) {
  if (typeof time === 'number' && Number.isFinite(time)) {
    currentWaveAnimationTime = time
  }
}

export function setWaveAnimationPaused(paused) {
  isWaveAnimationPaused = Boolean(paused)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('wave-animation-pause-change', {
        detail: { paused: isWaveAnimationPaused, time: currentWaveAnimationTime },
      })
    )
  }
}

export function seekWaveAnimationTime(time) {
  setCurrentWaveAnimationTime(time)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('wave-animation-seek', { detail: { time } }))
  }
}

export function setCurrentNeuralAnimationTime(time) {
  if (typeof time === 'number' && Number.isFinite(time)) {
    currentNeuralAnimationTime = time
  }
}

export function getNeuralScrubberPhase(time) {
  if (time >= 0 && time <= SIGNAL_CYCLE_SECONDS) return time
  return THREE.MathUtils.euclideanModulo(time, SIGNAL_CYCLE_SECONDS)
}

export function setNeuralAnimationPaused(paused) {
  isNeuralAnimationPaused = Boolean(paused)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('neural-animation-pause-change', {
        detail: { paused: isNeuralAnimationPaused, time: currentNeuralAnimationTime },
      })
    )
  }
}

export function seekNeuralAnimationTime(time) {
  if (!Number.isFinite(time)) return
  setCurrentNeuralAnimationTime(time)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('neural-animation-seek', { detail: { time } }))
  }
}

// Motion vectors encode the parent's harmonic, never the companion offset.
// Transform these vectors without translation when baking a world-space mesh.
export const TRAVEL_DEFORMATION_GLSL = `
  attribute vec4 aRelativeCoord;
  attribute vec3 aFlowCos;
  attribute vec3 aFlowSin;
  attribute float aFlowInvRadiusZ;
  uniform float uTime;
  uniform vec2 uFlowTrig;

  const float FLOW_OMEGA = ${FLOW_OMEGA};

  vec3 flowLocalPosition(vec3 rest) {
    return rest + aFlowCos * (uFlowTrig.x - 1.0)
                + aFlowSin * uFlowTrig.y;
  }

  vec3 flowRibbonPosition(vec3 rest) {
    return (modelMatrix * vec4(flowLocalPosition(rest), 1.0)).xyz;
  }

  vec3 flowPosition(vec3 rest) {
    return flowRibbonPosition(rest);
  }

  vec4 flowClipPosition(vec3 rest) {
    return projectionMatrix * modelViewMatrix * vec4(flowLocalPosition(rest), 1.0);
  }

  vec4 flowViewPosition(vec3 rest) {
    return modelViewMatrix * vec4(flowLocalPosition(rest), 1.0);
  }

  float flowLocalDzNorm() {
    float dz = aFlowCos.z * uFlowTrig.x + aFlowSin.z * uFlowTrig.y;
    return clamp(dz * aFlowInvRadiusZ, -1.0, 1.0);
  }

  float flowLocalDzNorm(float eps) {
    return flowLocalDzNorm();
  }

  float flowDepthFactor(float minFactor, float maxFactor) {
    float dzNorm = flowLocalDzNorm();
    float t = smoothstep(0.0, 1.0, 0.5 + 0.5 * dzNorm);
    return mix(minFactor, maxFactor, t);
  }

  float flowDepthFactor(float minFactor, float maxFactor, float eps) {
    return flowDepthFactor(minFactor, maxFactor);
  }
`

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
 * GLSL Vertex Shader Deformation Function.
 * Evaluates the exact outward propagation corkscrew roll.
 */
export const NEURAL_DEFORMATION_GLSL = `
uniform float uTime;
uniform float uWaveSpeed;
uniform float uWaveFreq;
uniform float uRotIntensity;
uniform float uSidePhase;

vec3 computeNeuralDeformation(vec3 basePos, float u, float weight, float layer) {
  if (weight <= 0.0001) return basePos;

  // Outward traveling wave phase:
  // u = 0.0 (inner tip near globe) -> u = 1.0 (outer viewport edge)
  // Continuous travelling phase: angle = k * u - omega * time + sidePhase
  float angle = uWaveFreq * u - uWaveSpeed * uTime + uSidePhase;

  // Progressive rotational intensity envelope:
  // Strictly 0 near globe (u < 0.08), smoothly developing outward
  float innerEnv = smoothstep(0.06, 0.32, u);
  float outerRamp = mix(0.40, 1.0, smoothstep(0.32, 0.95, u));
  float amp = innerEnv * outerRamp * weight * uRotIntensity;

  // Formation center parabolic sweep
  float yCenter = 0.3164 * u * u;
  float deltaY = basePos.y - yCenter;
  float deltaZ = basePos.z;

  // 3D Corkscrew deformation:
  // 1. Helical wave displacement along local propagation
  float sinA = sin(angle);
  float cosA = cos(angle);
  float waveY = sinA * (0.020 * 1.13) * amp;
  float waveZ = cosA * (0.120 * 1.13) * amp;

  // 2. Coherent cross-sectional roll & layer depth exchange
  float rollY = (-deltaZ * sinA * 0.075 + deltaY * (cosA - 1.0) * 0.030) * amp;
  float rollZ = (deltaZ * (cosA - 1.0) + deltaY * sinA * 0.120) * amp;

  return vec3(
    basePos.x,
    basePos.y + waveY + rollY,
    basePos.z + waveZ + rollZ
  );
}
`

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
