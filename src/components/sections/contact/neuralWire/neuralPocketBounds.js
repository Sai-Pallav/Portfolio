/**
 * @file neuralPocketBounds.js
 * Mathematical Pocket Geometry & Shared Helper for the 3D Neural Wire Network.
 *
 * Implements the negative-space almond pocket boundary envelope, multi-ribbon sub-pocket
 * decomposition across all 4 wave streams, relative coordinate system
 * (u, v_rel, w_depth, r_norm) for Stage 2 helical synchronization, and invisible inner-margin anchor generation.
 */

import * as THREE from 'three'
import {
  heroY0,
  heroY1,
  heroY2,
  heroY3,
  heroZ,
  H_VAL,
  HERO_SCALE,
  computeConstraintWeight,
  computeRibbonSpacingOffset,
  env,
  getHeroWaveProfile,
  wingSweep,
} from './generateWireGeometry.js'
import { MathUtils, SIGNAL_CYCLE_SECONDS, SIGNAL_FLASH_ATTACK_SECONDS, SIGNAL_RIPPLE_OFFSET, SIGNAL_FEATURE_FLASH_OFFSET } from './animationConstants.js'
import { GeometryBuffers, getGeometryMath, describeGeometry, reconstructFieldLayers } from './geometryTransfer.js'

/**
 * Deterministic PRNG for neural pocket geometry.
 */
function createPrng(seed = 12345) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return function () {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/**
 * Computes the negative-space almond pocket boundary envelope at longitudinal coordinate u in [0, 1].
 *
 * Defined between Ribbon 0 (Upper Arch) and Ribbon 1 (Lower Arch), with safety
 * clearances evaluated against Ribbon 2 (Violet) and Ribbon 3 (Counter-Braid).
 * Also returns extended envelope properties covering all 4 ribbons for sub-pocket sampling.
 *
 * @param {number} u - Longitudinal coordinate along the wave flow [0, 1]
 * @param {number} [H=H_VAL] - Vertical wave scale
 * @param {object} [config={}] - Wave controller configuration parameters
 */
export function getAlmondPocketBounds(u, H = H_VAL, config = {}, out = {}) {
  const y0 = heroY0(u, H, config)
  const y1 = heroY1(u, H, config)
  const z0 = heroZ(0, u, H, config)
  const z1 = heroZ(1, u, H, config)

  const y2 = heroY2(u, H, config)
  const z2 = heroZ(2, u, H, config)
  const y3 = heroY3(u, H, config)
  const z3 = heroZ(3, u, H, config)

  const isY0Upper = y0 >= y1
  const yUpper = isY0Upper ? y0 : y1
  const yLower = isY0Upper ? y1 : y0
  const zUpper = isY0Upper ? z0 : z1
  const zLower = isY0Upper ? z1 : z0

  const gapHeight = Math.max(0.0, yUpper - yLower)
  const gapCenterY = 0.5 * (yUpper + yLower)
  const gapCenterZ = 0.5 * (z0 + z1)

  // Safe margin clearance (~0.028 units at baseline H)
  const safeMargin = 0.028 * H

  // Relaxed pinch-gate threshold
  const minGapHeight = 0.030

  // Elliptical cross-section half-radii strictly inside the almond chamber
  const Ry = Math.max(0.0, 0.5 * gapHeight - safeMargin * 0.4)
  const Rz = Math.max(0.0, Ry * 0.85)
  const isPinch = gapHeight < minGapHeight

  // Extended envelope across all 4 ribbons (Ribbon 0, 1, 2, 3)
  const envMinY = Math.min(y0, y1, y2, y3)
  const envMaxY = Math.max(y0, y1, y2, y3)
  const envMinZ = Math.min(z0, z1, z2, z3)
  const envMaxZ = Math.max(z0, z1, z2, z3)
  const envHeight = Math.max(0.0, envMaxY - envMinY)
  const envCenterY = 0.5 * (envMaxY + envMinY)
  const envCenterZ = 0.5 * (envMaxZ + envMinZ)
  const envRy = Math.max(0.0, 0.5 * envHeight - safeMargin * 0.3)
  const envRz = Math.max(0.005, 0.5 * (envMaxZ - envMinZ) + 0.035)

  out.u = u
  out.y0 = y0
  out.y1 = y1
  out.z0 = z0
  out.z1 = z1
  out.y2 = y2
  out.z2 = z2
  out.y3 = y3
  out.z3 = z3
  out.yUpper = yUpper
  out.yLower = yLower
  out.zUpper = zUpper
  out.zLower = zLower
  out.gapHeight = gapHeight
  out.gapCenterY = gapCenterY
  out.gapCenterZ = gapCenterZ
  out.safeMargin = safeMargin
  out.minGapHeight = minGapHeight
  out.Ry = Ry
  out.Rz = Rz
  out.isPinch = isPinch
  out.envMinY = envMinY
  out.envMaxY = envMaxY
  out.envMinZ = envMinZ
  out.envMaxZ = envMaxZ
  out.envHeight = envHeight
  out.envCenterY = envCenterY
  out.envCenterZ = envCenterZ
  out.envRy = envRy
  out.envRz = envRz
  return out
}

/**
 * Computes all valid open vertical sub-pockets between the sorted Y-coordinates of all active
 * wave ribbons at longitudinal coordinate u.
 */
export function getAllSubPockets(u, H = H_VAL, config = {}, minSubGap = 0.026) {
  const y0 = heroY0(u, H, config)
  const z0 = heroZ(0, u, H, config)
  const y1 = heroY1(u, H, config)
  const z1 = heroZ(1, u, H, config)
  const y2 = heroY2(u, H, config)
  const z2 = heroZ(2, u, H, config)
  const y3 = heroY3(u, H, config)
  const z3 = heroZ(3, u, H, config)

  const ribbons = [
    { id: 0, y: y0, z: z0 },
    { id: 1, y: y1, z: z1 },
    { id: 2, y: y2, z: z2 },
    { id: 3, y: y3, z: z3 },
  ].sort((a, b) => a.y - b.y)

  const subPockets = []
  for (let k = 0; k < ribbons.length - 1; k++) {
    const rLow = ribbons[k]
    const rHigh = ribbons[k + 1]
    const height = rHigh.y - rLow.y

    if (height >= minSubGap) {
      const centerY = 0.5 * (rLow.y + rHigh.y)
      const centerZ = 0.5 * (rLow.z + rHigh.z)
      const margin = Math.max(0.0010, 0.035 * height)
      const ry = Math.max(0.002, 0.5 * height - margin)
      const rz = Math.max(0.012, 0.5 * Math.abs(rHigh.z - rLow.z) + 0.022)

      subPockets.push({
        index: k,
        ribbonLow: rLow.id,
        ribbonHigh: rHigh.id,
        yLow: rLow.y,
        yHigh: rHigh.y,
        height,
        centerY,
        centerZ,
        margin,
        ry,
        rz,
        isCrossingChamber: (u >= 0.42 && u <= 0.70),
      })
    }
  }

  return subPockets
}

/**
 * Computes the relative coordinate Vector4 (u, v_rel, w_depth, r_norm) for a 3D point.
 */
export function computeRelativeCoord(pos, u, H = H_VAL, config = {}) {
  const bounds = getAlmondPocketBounds(u, H, config)
  const isOutsidePrimary = pos.y > bounds.yUpper || pos.y < bounds.yLower
  const centerY = isOutsidePrimary ? bounds.envCenterY : bounds.gapCenterY
  const centerZ = isOutsidePrimary ? bounds.envCenterZ : bounds.gapCenterZ
  const ry = isOutsidePrimary ? bounds.envRy : bounds.Ry
  const rz = isOutsidePrimary ? bounds.envRz : bounds.Rz

  const v_rel = ry > 0.0001 ? MathUtils.clamp((pos.y - centerY) / ry, -1.0, 1.0) : 0.0
  const w_depth = rz > 0.0001 ? MathUtils.clamp((pos.z - centerZ) / rz, -1.0, 1.0) : 0.0
  const r_norm = Math.min(1.0, Math.sqrt(v_rel * v_rel + w_depth * w_depth))

  return new THREE.Vector4(u, v_rel, w_depth, r_norm)
}

/**
 * Computes relative coordinates as a plain 4-element array [u, v_rel, w_depth, r_norm].
 */
export function computeRelativeCoordArray(pos, u, H = H_VAL, config = {}) {
  const bounds = getAlmondPocketBounds(u, H, config)
  const isOutsidePrimary = pos.y > bounds.yUpper || pos.y < bounds.yLower
  const centerY = isOutsidePrimary ? bounds.envCenterY : bounds.gapCenterY
  const centerZ = isOutsidePrimary ? bounds.envCenterZ : bounds.gapCenterZ
  const ry = isOutsidePrimary ? bounds.envRy : bounds.Ry
  const rz = isOutsidePrimary ? bounds.envRz : bounds.Rz

  const v_rel = ry > 0.0001 ? MathUtils.clamp((pos.y - centerY) / ry, -1.0, 1.0) : 0.0
  const w_depth = rz > 0.0001 ? MathUtils.clamp((pos.z - centerZ) / rz, -1.0, 1.0) : 0.0
  const r_norm = Math.min(1.0, Math.sqrt(v_rel * v_rel + w_depth * w_depth))

  return [u, v_rel, w_depth, r_norm]
}

/**
 * Soft smooth max matching POCKET_VISIBILITY_GLSL's safeMax() to 1e-5 precision.
 */
function safeMax(a, b) {
  const diff = a - b
  return 0.5 * (a + b + Math.sqrt(diff * diff + 1e-8) - 1e-4)
}

const STATIC_WAVE_PHASES = [0, Math.PI, 0.5 * Math.PI, 1.5 * Math.PI]
const STATIC_FLARE_SIGNS = [0.85, -0.85, -0.45, 0.45]

function createPocketWaveSampler(H, config) {
  const rAmps = [
    config.ribbon1Amp ?? 1.0,
    config.ribbon2Amp ?? 1.0,
    config.ribbon3Amp ?? 1.0,
    config.ribbon4Amp ?? 1.0,
  ]
  const rFreqs = [
    config.ribbon1Freq ?? 1.0,
    config.ribbon2Freq ?? 1.0,
    config.ribbon3Freq ?? 1.0,
    config.ribbon4Freq ?? 1.0,
  ]
  const rYs = [
    config.ribbon1YOffset ?? 0.0,
    config.ribbon2YOffset ?? 0.0,
    config.ribbon3YOffset === undefined ? -0.02 : config.ribbon3YOffset,
    config.ribbon4YOffset ?? 0.0,
  ]
  const outerFlex = config.outerFlexibility ?? 1.0
  const sweepVal = config.wingSweep ?? 0.28
  const inYOff = config.innerYOffset ?? 0
  const outYOff = config.outerYOffset ?? 0
  const outFlare = config.outerFlare ?? 0.6
  const amp = config.amplitude ?? 1.0
  const freq = config.frequency ?? 1.0
  const hasSpacing = !(
    (config.distRibbon01 ?? 0) === 0 &&
    (config.distRibbon12 ?? 0) === 0 &&
    (config.distRibbon23 ?? 0) === 0 &&
    (config.ribbonSpacingOuter ?? 1) === 1 &&
    (config.ribbonSpacingInner ?? 1) === 1
  )

  return function fillFourWaves(u, target, baseOff) {
    const outerT = MathUtils.smootherstep(u, 0.48, 1.0)
    const e = env(u, H) * (1.0 + 0.15 * outerFlex * outerT)
    const baseBiasY = wingSweep(u, H, sweepVal)
      + (1.0 - MathUtils.smootherstep(u, 0.0, 0.35)) * inYOff
      + MathUtils.smootherstep(u, 0.25, 1.0) * outYOff
    const rYSmooth = MathUtils.smootherstep(u, 0.0, 0.22)
    const flareBase = outerT * outerT * 0.28 * H * outFlare
    const basePhase = 2.5 * Math.PI * freq * u
    const baseAmpY = e * amp * HERO_SCALE

    let fMinY = Infinity
    let fMaxY = -Infinity
    for (let j = 0; j < 4; j++) {
      const biasY = baseBiasY
        + rYs[j] * rYSmooth
        + flareBase * STATIC_FLARE_SIGNS[j]
        + (hasSpacing ? computeRibbonSpacingOffset(j, u, H, config) : 0.0)
      const ampY = baseAmpY * rAmps[j]
      const absAmpY = Math.abs(ampY)
      const phase = basePhase * rFreqs[j] + STATIC_WAVE_PHASES[j]
      target[baseOff + j] = biasY
      target[baseOff + 4 + j] = ampY * Math.sin(phase)
      target[baseOff + 8 + j] = -ampY * Math.cos(phase)
      if (biasY - absAmpY < fMinY) fMinY = biasY - absAmpY
      if (biasY + absAmpY > fMaxY) fMaxY = biasY + absAmpY
    }
    target[baseOff + 12] = Math.max(0.5 * (fMaxY - fMinY), 1e-5)
  }
}

function cachePocketWaves(waveCache, node, u, fillFourWaves) {
  const offset = node * 13
  if (!waveCache.computed[node]) {
    fillFourWaves(u, waveCache.data, offset)
    waveCache.computed[node] = 1
  }
  return offset
}

/**
 * Bake stationary 4-strand wave harmonics and static funnel radius for GPU live-pocket masking.
 * Preserves fixed 3D vertex positions (zero vertical accordion compression or horizontal slide).
 */
function addStaticPocketMaskAttributes(geometry, fillFourWaves, nodeIds = null, waveCache = null, isLineSegments = false, rawMeta = null, peerNodeIds = null, peerCyl = null) {
  const positions = geometry.getAttribute('position').array
  const relCoords = geometry.getAttribute('aRelativeCoord').array
  const count = relCoords.length / 4
  const bias = new Float32Array(count * 4)
  const cos = new Float32Array(count * 4)
  const sin = new Float32Array(count * 4)
  // [yRest, zRest_or_yRestB, R_u, wingSide] (wingSide filled during merge)
  const frame = new Float32Array(count * 4)
  const scratchProfile = new Float64Array(13)
  const flatData = waveCache?.data

  for (let i = 0; i < count; i++) {
    const u = relCoords[4 * i]
    const nId = nodeIds ? nodeIds[i] : -1
    let p = scratchProfile
    let off = 0

    if (flatData && nId >= 0) {
      off = cachePocketWaves(waveCache, nId, u, fillFourWaves)
      p = flatData
    } else {
      fillFourWaves(u, p, 0)
    }

    const i4 = 4 * i
    bias[i4] = p[off]; bias[i4 + 1] = p[off + 1]; bias[i4 + 2] = p[off + 2]; bias[i4 + 3] = p[off + 3]
    cos[i4] = p[off + 4]; cos[i4 + 1] = p[off + 5]; cos[i4 + 2] = p[off + 6]; cos[i4 + 3] = p[off + 7]
    sin[i4] = p[off + 8]; sin[i4 + 1] = p[off + 9]; sin[i4 + 2] = p[off + 10]; sin[i4 + 3] = p[off + 11]

    frame[i4] = positions[3 * i + 1]
    frame[i4 + 1] = positions[3 * i + 2]
    frame[i4 + 2] = rawMeta ? rawMeta[i * 3 + 2] : p[off + 12]
    frame[i4 + 3] = 0.0
  }

  geometry.setAttribute('aWaveBias', new geometry.math.BufferAttribute(bias, 4))
  geometry.setAttribute('aWaveCos', new geometry.math.BufferAttribute(cos, 4))
  geometry.setAttribute('aWaveSin', new geometry.math.BufferAttribute(sin, 4))
  geometry.setAttribute('aPocketFrame', new geometry.math.BufferAttribute(frame, 4))

  if (isLineSegments) {
    const partnerBias = new Float32Array(count * 4)
    const partnerCos = new Float32Array(count * 4)
    const partnerSin = new Float32Array(count * 4)
    for (let k = 0; k + 1 < count; k += 2) {
      const a4 = k * 4
      const b4 = (k + 1) * 4
      for (let c = 0; c < 4; c++) {
        partnerBias[a4 + c] = bias[b4 + c]
        partnerCos[a4 + c] = cos[b4 + c]
        partnerSin[a4 + c] = sin[b4 + c]
        partnerBias[b4 + c] = bias[a4 + c]
        partnerCos[b4 + c] = cos[a4 + c]
        partnerSin[b4 + c] = sin[a4 + c]
      }
      frame[a4 + 1] = positions[(k + 1) * 3 + 1]
      frame[b4 + 1] = positions[k * 3 + 1]
    }
    geometry.setAttribute('aPartnerBias', new geometry.math.BufferAttribute(partnerBias, 4))
    geometry.setAttribute('aPartnerCos', new geometry.math.BufferAttribute(partnerCos, 4))
    geometry.setAttribute('aPartnerSin', new geometry.math.BufferAttribute(partnerSin, 4))
  } else if (peerNodeIds && peerCyl && flatData) {
    // Signal sprites carry their hop end node's wave strands; every other vertex stays zero.
    const partnerBias = new Float32Array(count * 4)
    const partnerCos = new Float32Array(count * 4)
    const partnerSin = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const peer = peerNodeIds[i]
      if (peer < 0) continue
      const off = cachePocketWaves(waveCache, peer, peerCyl[i * 4 + 3], fillFourWaves)
      for (let c = 0; c < 4; c++) {
        partnerBias[i * 4 + c] = flatData[off + c]
        partnerCos[i * 4 + c] = flatData[off + 4 + c]
        partnerSin[i * 4 + c] = flatData[off + 8 + c]
      }
    }
    geometry.setAttribute('aPartnerBias', new geometry.math.BufferAttribute(partnerBias, 4))
    geometry.setAttribute('aPartnerCos', new geometry.math.BufferAttribute(partnerCos, 4))
    geometry.setAttribute('aPartnerSin', new geometry.math.BufferAttribute(partnerSin, 4))
  }
}

/**
 * Generates invisible anchor vertices along the inner margins of the upper and lower waves.
 */
export function generateMarginAnchors(side, H = H_VAL, config = {}, count = 64) {
  const isLeft = side === 'left'
  const sign = isLeft ? -1 : 1
  const anchors = []

  for (let k = 0; k < count; k++) {
    const u = 0.095 + (k / (count - 1)) * (1.00 - 0.095)
    const bounds = getAlmondPocketBounds(u, H, config)
    if (bounds.envHeight < 0.024) continue

    const x = sign * 10.0 * u
    const margin = u > 0.65 ? 0.0020 : (u < 0.20 ? 0.0018 : 0.0035)
    const yUp = bounds.envMaxY - margin
    const yLow = bounds.envMinY + margin

    const upPos = new THREE.Vector3(x, yUp, bounds.envCenterZ + bounds.envRz * 0.25)
    const lowPos = new THREE.Vector3(x, yLow, bounds.envCenterZ - bounds.envRz * 0.25)

    const relUp = computeRelativeCoordArray(upPos, u, H, config)
    const relLow = computeRelativeCoordArray(lowPos, u, H, config)
    const weight = computeConstraintWeight(u)

    anchors.push({
      id: `anchor_upper_${k}`,
      pos: upPos,
      u,
      hu: bounds.envHeight,
      weight,
      isAnchor: true,
      connectedCount: 0,
      layer: 0.0,
      alpha: 0.0,
      size: 0.0,
      v_rel: 1.0,
      relativeCoord: relUp,
    })

    anchors.push({
      id: `anchor_lower_${k}`,
      pos: lowPos,
      u,
      hu: bounds.envHeight,
      weight,
      isAnchor: true,
      connectedCount: 0,
      layer: 0.0,
      alpha: 0.0,
      size: 0.0,
      v_rel: -1.0,
      relativeCoord: relLow,
    })
  }

  return anchors
}

/**
 * 1D Lookup Table (LUT) of sorted active ribbon bounds along u once per build (Requirement 4).
 */
export class RibbonBoundsLUT {
  constructor(H = H_VAL, config = {}, samples = 1024, phases = 8) {
    this.samples = samples
    this.phases = phases
    this.H = H
    this.config = config
    const fastFunnelOnly = phases === 0
    // Float64 preserves the original double-precision interpolation decisions.
    this.data = fastFunnelOnly ? null : new Float64Array((samples + 1) * 17)
    this.funnelData = new Float64Array((samples + 1) * 8)
    this.phaseMinY = fastFunnelOnly ? null : new Float64Array((samples + 1) * phases)
    this.phaseMaxY = fastFunnelOnly ? null : new Float64Array((samples + 1) * phases)
    this.maxEnvHeight = 0.0
    this.maxFunnelHeight = 0.0

    const phaseCos = new Float64Array(phases)
    const phaseSin = new Float64Array(phases)
    for (let p = 0; p < phases; p++) {
      const theta = (p * 2.0 * Math.PI) / phases
      phaseCos[p] = Math.cos(theta)
      phaseSin[p] = Math.sin(theta)
    }

    const prof = new Float64Array(5)
    const bias = new Float64Array(4)
    const cosY = new Float64Array(4)
    const sinY = new Float64Array(4)

    const sample = fastFunnelOnly ? null : {}
    for (let i = 0; i <= samples; i++) {
      const u = i / samples
      if (!fastFunnelOnly) {
        getAlmondPocketBounds(u, H, config, sample)
        const offset = i * 17
        this.data[offset + 0] = sample.y0
        this.data[offset + 1] = sample.y1
        this.data[offset + 2] = sample.z0
        this.data[offset + 3] = sample.z1
        this.data[offset + 4] = sample.y2
        this.data[offset + 5] = sample.z2
        this.data[offset + 6] = sample.y3
        this.data[offset + 7] = sample.z3
        this.data[offset + 8] = sample.yUpper
        this.data[offset + 9] = sample.yLower
        this.data[offset + 10] = sample.envMinY
        this.data[offset + 11] = sample.envMaxY
        this.data[offset + 12] = sample.envHeight
        this.data[offset + 13] = sample.envCenterY
        this.data[offset + 14] = sample.envCenterZ
        this.data[offset + 15] = sample.safeMargin
        this.data[offset + 16] = sample.minGapHeight

        if (u >= 0.08 && u <= 0.99 && sample.envHeight > this.maxEnvHeight) {
          this.maxEnvHeight = sample.envHeight
        }
      }

      let fMinY = Infinity
      let fMaxY = -Infinity
      let fMinZ = Infinity
      let fMaxZ = -Infinity
      for (let j = 0; j < 4; j++) {
        getHeroWaveProfile(j, u, H, config, prof)
        const bY = prof[0]
        const bZ = prof[1]
        const aY = prof[2]
        const aZ = prof[3]
        const absAY = Math.abs(aY)
        const absAZ = Math.abs(aZ)
        const ph = prof[4]
        bias[j] = bY
        cosY[j] = aY * Math.sin(ph)
        sinY[j] = -aY * Math.cos(ph)
        if (bY - absAY < fMinY) fMinY = bY - absAY
        if (bY + absAY > fMaxY) fMaxY = bY + absAY
        if (bZ - absAZ < fMinZ) fMinZ = bZ - absAZ
        if (bZ + absAZ > fMaxZ) fMaxZ = bZ + absAZ
      }

      const fHeight = Math.max(0.0, fMaxY - fMinY)
      const fCenterY = 0.5 * (fMinY + fMaxY)
      const fCenterZ = 0.5 * (fMinZ + fMaxZ)
      const fRz = Math.max(0.015, 0.5 * (fMaxZ - fMinZ) + 0.025)
      const fOffset = i * 8
      this.funnelData[fOffset + 0] = fMinY
      this.funnelData[fOffset + 1] = fMaxY
      this.funnelData[fOffset + 2] = fHeight
      this.funnelData[fOffset + 3] = fCenterY
      this.funnelData[fOffset + 4] = fMinZ
      this.funnelData[fOffset + 5] = fMaxZ
      this.funnelData[fOffset + 6] = fCenterZ
      this.funnelData[fOffset + 7] = fRz
      if (u >= 0.08 && u <= 0.99 && fHeight > this.maxFunnelHeight) {
        this.maxFunnelHeight = fHeight
      }

      const pBase = i * phases
      for (let p = 0; p < phases; p++) {
        const ct = phaseCos[p]
        const st = phaseSin[p]
        const yA = bias[0] + cosY[0] * ct + sinY[0] * st
        const yB = bias[1] + cosY[1] * ct + sinY[1] * st
        const yC = bias[2] + cosY[2] * ct + sinY[2] * st
        const yD = bias[3] + cosY[3] * ct + sinY[3] * st
        this.phaseMinY[pBase + p] = -safeMax(safeMax(-yA, -yB), safeMax(-yC, -yD))
        this.phaseMaxY[pBase + p] = safeMax(safeMax(yA, yB), safeMax(yC, yD))
      }
    }
    this._reusableFunnel = {
      u: 0,
      funnelMinY: 0,
      funnelMaxY: 0,
      funnelHeight: 0,
      funnelCenterY: 0,
      funnelMinZ: 0,
      funnelMaxZ: 0,
      funnelCenterZ: 0,
      funnelRz: 0.015,
    }
    this._reusableBounds = {
      u: -0,
      y0: -0, y1: -0, z0: -0, z1: -0,
      y2: -0, z2: -0, y3: -0, z3: -0,
      yUpper: -0, yLower: -0,
      envMinY: -0, envMaxY: -0,
      envHeight: -0,
      envCenterY: -0, envCenterZ: -0,
      safeMargin: -0,
      minGapHeight: -0,
    }
    this._reusablePhase = { lo: 0, hi: 0, center: 0, radius: 1e-5 }
    this._ribbons = Array.from({ length: 4 }, (_, id) => ({ id, y: 0, z: 0 }))
    this._pocketPool = Array.from({ length: 3 }, () => ({}))
    this._pockets = []
    this._phaseOrder = new Int32Array(phases)
    if (phases === 16) {
      this._phaseOrder.set([0, 8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15])
    } else {
      for (let p = 0; p < phases; p++) this._phaseOrder[p] = p
    }
  }

  getFunnelBounds(u, out = this._reusableFunnel) {
    const su = Math.max(0, Math.min(1, u)) * this.samples
    const i = Math.floor(su)
    const f = su - i
    const fd = this.funnelData
    if (i >= this.samples) {
      const off = this.samples * 8
      out.u = u
      out.funnelMinY = fd[off + 0]
      out.funnelMaxY = fd[off + 1]
      out.funnelHeight = fd[off + 2]
      out.funnelCenterY = fd[off + 3]
      out.funnelMinZ = fd[off + 4]
      out.funnelMaxZ = fd[off + 5]
      out.funnelCenterZ = fd[off + 6]
      out.funnelRz = fd[off + 7]
      return out
    }
    const off = i * 8
    const next = off + 8
    out.u = u
    out.funnelMinY = fd[off + 0] + f * (fd[next + 0] - fd[off + 0])
    out.funnelMaxY = fd[off + 1] + f * (fd[next + 1] - fd[off + 1])
    out.funnelHeight = fd[off + 2] + f * (fd[next + 2] - fd[off + 2])
    out.funnelCenterY = fd[off + 3] + f * (fd[next + 3] - fd[off + 3])
    out.funnelMinZ = fd[off + 4] + f * (fd[next + 4] - fd[off + 4])
    out.funnelMaxZ = fd[off + 5] + f * (fd[next + 5] - fd[off + 5])
    out.funnelCenterZ = fd[off + 6] + f * (fd[next + 6] - fd[off + 6])
    out.funnelRz = fd[off + 7] + f * (fd[next + 7] - fd[off + 7])
    return out
  }

  getPhaseBounds(u, phaseIdx, out = this._reusablePhase) {
    const su = Math.max(0, Math.min(1, u)) * this.samples
    const i = Math.floor(su)
    const f = su - i
    const phases = this.phases
    if (i >= this.samples) {
      const idx = this.samples * phases + phaseIdx
      const lo = this.phaseMinY[idx]
      const hi = this.phaseMaxY[idx]
      out.lo = lo
      out.hi = hi
      out.center = 0.5 * (lo + hi)
      out.radius = Math.max(0.5 * (hi - lo), 1e-5)
      return out
    }
    const idx0 = i * phases + phaseIdx
    const idx1 = idx0 + phases
    const lo = this.phaseMinY[idx0] + f * (this.phaseMinY[idx1] - this.phaseMinY[idx0])
    const hi = this.phaseMaxY[idx0] + f * (this.phaseMaxY[idx1] - this.phaseMaxY[idx0])
    out.lo = lo
    out.hi = hi
    out.center = 0.5 * (lo + hi)
    out.radius = Math.max(0.5 * (hi - lo), 1e-5)
    return out
  }

  getBounds(u, out = this._reusableBounds) {
    const su = Math.max(0, Math.min(1, u)) * this.samples
    const i = Math.floor(su)
    const f = su - i
    if (i >= this.samples) {
      const offset = this.samples * 17
      const data = this.data
      out.u = u
      out.y0 = data[offset + 0]
      out.y1 = data[offset + 1]
      out.z0 = data[offset + 2]
      out.z1 = data[offset + 3]
      out.y2 = data[offset + 4]
      out.z2 = data[offset + 5]
      out.y3 = data[offset + 6]
      out.z3 = data[offset + 7]
      out.yUpper = data[offset + 8]
      out.yLower = data[offset + 9]
      out.envMinY = data[offset + 10]
      out.envMaxY = data[offset + 11]
      out.envHeight = data[offset + 12]
      out.envCenterY = data[offset + 13]
      out.envCenterZ = data[offset + 14]
      out.safeMargin = data[offset + 15]
      out.minGapHeight = data[offset + 16]
      return out
    }
    const data = this.data
    const offset = i * 17
    const next = offset + 17

    out.u = u
    out.y0 = data[offset + 0] + f * (data[next + 0] - data[offset + 0])
    out.y1 = data[offset + 1] + f * (data[next + 1] - data[offset + 1])
    out.z0 = data[offset + 2] + f * (data[next + 2] - data[offset + 2])
    out.z1 = data[offset + 3] + f * (data[next + 3] - data[offset + 3])
    out.y2 = data[offset + 4] + f * (data[next + 4] - data[offset + 4])
    out.z2 = data[offset + 5] + f * (data[next + 5] - data[offset + 5])
    out.y3 = data[offset + 6] + f * (data[next + 6] - data[offset + 6])
    out.z3 = data[offset + 7] + f * (data[next + 7] - data[offset + 7])
    out.yUpper = data[offset + 8] + f * (data[next + 8] - data[offset + 8])
    out.yLower = data[offset + 9] + f * (data[next + 9] - data[offset + 9])
    out.envMinY = data[offset + 10] + f * (data[next + 10] - data[offset + 10])
    out.envMaxY = data[offset + 11] + f * (data[next + 11] - data[offset + 11])
    out.envHeight = data[offset + 12] + f * (data[next + 12] - data[offset + 12])
    out.envCenterY = data[offset + 13] + f * (data[next + 13] - data[offset + 13])
    out.envCenterZ = data[offset + 14] + f * (data[next + 14] - data[offset + 14])
    out.safeMargin = data[offset + 15]
    out.minGapHeight = data[offset + 16]
    return out
  }

  // Returned records are borrowed until the next query. Callers traversing pockets
  // while making nested queries supply their own three preallocated records.
  getSubPockets(u, minSubGap = 0.026, out = this._pockets, pool = this._pocketPool) {
    const b = this.getBounds(u)
    const ribbons = this._ribbons
    for (let i = 0; i < 4; i++) {
      const r = ribbons[i]
      r.y = r.id === 0 ? b.y0 : r.id === 1 ? b.y1 : r.id === 2 ? b.y2 : b.y3
      r.z = r.id === 0 ? b.z0 : r.id === 1 ? b.z1 : r.id === 2 ? b.z2 : b.z3
    }
    // Four-element insertion sort: no temporary array or comparator allocation.
    for (let i = 1; i < 4; i++) {
      const r = ribbons[i]
      let j = i - 1
      while (j >= 0 && ribbons[j].y > r.y) {
        ribbons[j + 1] = ribbons[j--]
      }
      ribbons[j + 1] = r
    }
    let count = 0
    for (let i = 0; i < ribbons.length - 1; i++) {
      const lower = ribbons[i]
      const upper = ribbons[i + 1]
      const height = upper.y - lower.y
      if (height >= minSubGap) {
        const margin = Math.max(0.0010, 0.035 * height)
        const ry = Math.max(0.002, 0.5 * height - margin)
        const rz = Math.max(0.012, 0.5 * Math.abs(upper.z - lower.z) + 0.022)
        const pocket = pool[count]
        pocket.lowerId = lower.id
        pocket.upperId = upper.id
        pocket.lowerY = lower.y
        pocket.upperY = upper.y
        pocket.centerY = 0.5 * (upper.y + lower.y)
        pocket.centerZ = 0.5 * (upper.z + lower.z)
        pocket.height = height
        pocket.ry = ry
        pocket.rz = rz
        out[count++] = pocket
      }
    }
    out.length = count
    return out
  }
}

/**
 * 3D Spatial Hash Grid for accelerated Poisson-disk sampling and k-NN edge queries (Requirement 4).
 */
// Integer-keyed buckets preserve the legacy hash collisions and insertion order.
// Capacities grow geometrically during construction; queries never allocate.
class IntegerBuckets {
  constructor(capacity = 2048, entries = 2048) {
    this.keys = new Int32Array(capacity)
    this.heads = new Int32Array(capacity)
    this.tails = new Int32Array(capacity)
    this.ids = new Int32Array(entries)
    this.next = new Int32Array(entries)
    this.used = 0
    this.length = 0
  }

  slot(key) {
    const mask = this.keys.length - 1
    let slot = (Math.imul(key ^ (key >>> 16), 0x45d9f3b) >>> 0) & mask
    while (this.heads[slot] && this.keys[slot] !== key) slot = (slot + 1) & mask
    return slot
  }

  first(key) { return this.heads[this.slot(key)] - 1 }

  clear() {
    this.heads.fill(0)
    this.used = 0
    this.length = 0
  }

  insert(key, id) {
    if ((this.used + 1) * 2 >= this.keys.length) {
      const keys = this.keys, heads = this.heads, tails = this.tails
      this.keys = new Int32Array(keys.length * 2)
      this.heads = new Int32Array(keys.length * 2)
      this.tails = new Int32Array(keys.length * 2)
      for (let i = 0; i < keys.length; i++) {
        if (!heads[i]) continue
        const slot = this.slot(keys[i])
        this.keys[slot] = keys[i]
        this.heads[slot] = heads[i]
        this.tails[slot] = tails[i]
      }
    }
    if (this.length === this.ids.length) {
      const ids = new Int32Array(this.length * 2), next = new Int32Array(this.length * 2)
      ids.set(this.ids); next.set(this.next)
      this.ids = ids; this.next = next
    }
    const slot = this.slot(key), entry = this.length++
    this.ids[entry] = id
    this.next[entry] = -1
    if (this.heads[slot]) this.next[this.tails[slot]] = entry
    else { this.keys[slot] = key; this.heads[slot] = entry + 1; this.used++ }
    this.tails[slot] = entry
  }
}

export class SpatialGrid3D {
  constructor(cellSize = 0.10, useIso = false) {
    this.cellSize = cellSize
    this.invCellSize = 1 / cellSize
    this.useIso = useIso
    this.cells = new IntegerBuckets()
    this.queryIds = new Int32Array(256)
    this.queryDistances = new Float64Array(256)
  }

  clear() {
    this.cells.clear()
  }

  _key(ix, iy, iz) {
    return ((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)) | 0
  }

  insert(x, y, z, id) {
    const ix = Math.floor(x * this.invCellSize)
    const iy = Math.floor(y * this.invCellSize)
    const iz = Math.floor(z * this.invCellSize)
    const k = this._key(ix, iy, iz)
    this.cells.insert(k, id)
  }

  hasNeighborWithin(x, y, z, minDist, nodes, searchRadius = minDist, minHubDist = minDist) {
    const minX = Math.floor((x - searchRadius) * this.invCellSize)
    const maxX = Math.floor((x + searchRadius) * this.invCellSize)
    const minY = Math.floor((y - searchRadius) * this.invCellSize)
    const maxY = Math.floor((y + searchRadius) * this.invCellSize)
    const minZ = Math.floor((z - searchRadius) * this.invCellSize)
    const maxZ = Math.floor((z + searchRadius) * this.invCellSize)
    const useIso = this.useIso
    const cells = this.cells
    const keys = cells.keys
    const heads = cells.heads
    const ids = cells.ids
    const next = cells.next
    const mask = keys.length - 1
    const minDist2 = minDist * minDist
    const minHubDist2 = minHubDist * minHubDist

    for (let ix = minX; ix <= maxX; ix++) {
      const hx = ix * 73856093
      for (let iy = minY; iy <= maxY; iy++) {
        const hxy = hx ^ (iy * 19349663)
        for (let iz = minZ; iz <= maxZ; iz++) {
          const k = (hxy ^ (iz * 83492791)) | 0
          let slot = (Math.imul(k ^ (k >>> 16), 0x45d9f3b) >>> 0) & mask
          while (heads[slot] && keys[slot] !== k) slot = (slot + 1) & mask
          for (let entry = heads[slot] - 1; entry !== -1; entry = next[entry]) {
            const other = nodes[ids[entry]]
            const ox = useIso ? other.isoX : other.pos.x
            const oy = useIso ? other.isoY : other.pos.y
            const oz = useIso ? other.isoZ : other.pos.z
            const dx = ox - x
            const dy = oy - y
            const dz = oz - z
            const req2 = other.tier === 2 ? minHubDist2 : minDist2
            if (dx * dx + dy * dy + dz * dz < req2) return true
          }
        }
      }
    }
    return false
  }

  isTooClose(x, y, z, reqRadius, nodes, projected = false, searchRadius = reqRadius) {
    const minX = Math.floor((x - searchRadius) * this.invCellSize)
    const maxX = Math.floor((x + searchRadius) * this.invCellSize)
    const minY = Math.floor((y - searchRadius) * this.invCellSize)
    const maxY = Math.floor((y + searchRadius) * this.invCellSize)
    const minZ = projected ? 0 : Math.floor((z - searchRadius) * this.invCellSize)
    const maxZ = projected ? 0 : Math.floor((z + searchRadius) * this.invCellSize)
    const useIso = this.useIso
    const cells = this.cells

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          for (let entry = cells.first(this._key(ix, iy, iz)); entry !== -1; entry = cells.next[entry]) {
            const other = nodes[cells.ids[entry]]
            const dx = (useIso ? other.isoX : other.pos.x) - x
            const dy = (projected ? (other.projectedY ?? (useIso ? other.isoY : other.pos.y)) : (useIso ? other.isoY : other.pos.y)) - y
            const dz = projected ? 0 : ((useIso ? other.isoZ : other.pos.z) - z)
            const radius = Math.max(reqRadius, (projected ? other.projectedRadius : other.radius) || 0)
            const r2 = radius * radius
            if (dx * dx + dy * dy + dz * dz < r2) return true
          }
        }
      }
    }
    return false
  }

  // All topology passes use the same immutable radius per node. Cache traversal
  // once in CSR order, including duplicate visits caused by legacy hash collisions.
  prepareQueries(nodes) {
    this.queryOffsets = new Int32Array(nodes.length + 1)
    let ids = new Int32Array(Math.max(256, nodes.length * 64))
    let distances = new Float64Array(ids.length)
    let used = 0
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const count = this.queryRadius(node.pos.x, node.pos.y, node.pos.z, Math.min(0.24, 0.42 * (node.hu + 0.035) + 0.030), nodes)
      while (used + count > ids.length) {
        const nextIds = new Int32Array(ids.length * 2), nextDistances = new Float64Array(ids.length * 2)
        nextIds.set(ids); nextDistances.set(distances)
        ids = nextIds; distances = nextDistances
      }
      for (let j = 0; j < count; j++) {
        ids[used + j] = this.queryIds[j]
        distances[used + j] = this.queryDistances[j]
      }
      used += count
      this.queryOffsets[i + 1] = used
    }
    this.queryIds = ids
    this.queryDistances = distances
  }

  queryRadius(x, y, z, radius, nodes) {
    let count = 0
    const r2 = radius * radius
    const minX = Math.floor((x - radius) * this.invCellSize)
    const maxX = Math.floor((x + radius) * this.invCellSize)
    const minY = Math.floor((y - radius) * this.invCellSize)
    const maxY = Math.floor((y + radius) * this.invCellSize)
    const minZ = Math.floor((z - radius) * this.invCellSize)
    const maxZ = Math.floor((z + radius) * this.invCellSize)
    const useIso = this.useIso
    const cells = this.cells
    const keys = cells.keys
    const heads = cells.heads
    const ids = cells.ids
    const next = cells.next
    const mask = keys.length - 1
    let qIds = this.queryIds
    let qDists = this.queryDistances

    for (let ix = minX; ix <= maxX; ix++) {
      const hx = ix * 73856093
      for (let iy = minY; iy <= maxY; iy++) {
        const hxy = hx ^ (iy * 19349663)
        for (let iz = minZ; iz <= maxZ; iz++) {
          const k = (hxy ^ (iz * 83492791)) | 0
          let slot = (Math.imul(k ^ (k >>> 16), 0x45d9f3b) >>> 0) & mask
          while (heads[slot] && keys[slot] !== k) slot = (slot + 1) & mask
          for (let entry = heads[slot] - 1; entry !== -1; entry = next[entry]) {
            const id = ids[entry]
            const other = nodes[id]
            const dx = (useIso ? other.isoX : other.pos.x) - x
            const dy = (useIso ? other.isoY : other.pos.y) - y
            const dz = (useIso ? other.isoZ : other.pos.z) - z
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 <= r2) {
              if (count === qIds.length) {
                const nextIds = new Int32Array(count * 2), nextDistances = new Float64Array(count * 2)
                nextIds.set(qIds); nextDistances.set(qDists)
                this.queryIds = qIds = nextIds
                this.queryDistances = qDists = nextDistances
              }
              qIds[count] = id
              qDists[count++] = Math.sqrt(d2)
            }
          }
        }
      }
    }
    return count
  }
}

/**
 * 2D Isotropic Spatial Grid for accelerated blue-noise spacing and k-NN queries.
 */
class IsotropicGrid2D {
  constructor(cellSize = 0.25) {
    this.cellSize = cellSize
    this.invCellSize = 1 / cellSize
    this.cells = new IntegerBuckets()
    this.queryIds = new Int32Array(256)
    this.queryDistances = new Float64Array(256)
  }

  _key(ix, iy) {
    return ((ix * 73856093) ^ (iy * 19349663)) | 0
  }

  insert(x, isoY, id) {
    const ix = Math.floor(x * this.invCellSize)
    const iy = Math.floor(isoY * this.invCellSize)
    this.cells.insert(this._key(ix, iy), id)
  }

  hasNeighborWithin(isoX, isoY, minDist, nodes, searchRadius = minDist, minHubDist = minDist) {
    const minX = Math.floor((isoX - searchRadius) * this.invCellSize)
    const maxX = Math.floor((isoX + searchRadius) * this.invCellSize)
    const minY = Math.floor((isoY - searchRadius) * this.invCellSize)
    const maxY = Math.floor((isoY + searchRadius) * this.invCellSize)
    const cells = this.cells
    const keys = cells.keys
    const heads = cells.heads
    const ids = cells.ids
    const next = cells.next
    const mask = keys.length - 1
    const minDist2 = minDist * minDist
    const minHubDist2 = minHubDist * minHubDist

    for (let ix = minX; ix <= maxX; ix++) {
      const hx = ix * 73856093
      for (let iy = minY; iy <= maxY; iy++) {
        const k = (hx ^ (iy * 19349663)) | 0
        let slot = (Math.imul(k ^ (k >>> 16), 0x45d9f3b) >>> 0) & mask
        while (heads[slot] && keys[slot] !== k) slot = (slot + 1) & mask
        for (let entry = heads[slot] - 1; entry !== -1; entry = next[entry]) {
          const other = nodes[ids[entry]]
          const dx = (other.isoX ?? other.pos.x) - isoX
          const dy = other.isoY - isoY
          const d2 = dx * dx + dy * dy
          const req2 = other.tier === 2 ? minHubDist2 : minDist2
          if (d2 < req2) return true
        }
      }
    }
    return false
  }

  queryRadius(isoX, isoY, radius, nodes) {
    let count = 0
    const r2 = radius * radius
    const minX = Math.floor((isoX - radius) * this.invCellSize)
    const maxX = Math.floor((isoX + radius) * this.invCellSize)
    const minY = Math.floor((isoY - radius) * this.invCellSize)
    const maxY = Math.floor((isoY + radius) * this.invCellSize)

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        for (let entry = this.cells.first(this._key(ix, iy)); entry !== -1; entry = this.cells.next[entry]) {
          const id = this.cells.ids[entry]
          const other = nodes[id]
          const dx = (other.isoX ?? other.pos.x) - isoX
          const dy = other.isoY - isoY
          const d2 = dx * dx + dy * dy
          if (d2 <= r2) {
            if (count === this.queryIds.length) {
              const ids = new Int32Array(count * 2)
              const distances = new Float64Array(count * 2)
              ids.set(this.queryIds)
              distances.set(this.queryDistances)
              this.queryIds = ids
              this.queryDistances = distances
            }
            this.queryIds[count] = id
            this.queryDistances[count++] = Math.sqrt(d2)
          }
        }
      }
    }
    return count
  }
}

/**
 * 2D Spatial Grid for fast edge crossing validation without heap allocations.
 */
class EdgeGrid2D {
  constructor(cellSize = 0.25, maxEdges = 20000) {
    this.cellSize = cellSize
    this.invCellSize = 1 / cellSize
    this.cells = new IntegerBuckets()
    this.visited = new Int32Array(maxEdges)
    this.stamp = 1
  }

  _key(ix, iy) {
    return ((ix * 73856093) ^ (iy * 19349663)) | 0
  }

  insert(edgeIdx, pA, pB) {
    if (edgeIdx >= this.visited.length) {
      const nextVisited = new Int32Array(Math.max(this.visited.length * 2, edgeIdx + 1024))
      nextVisited.set(this.visited)
      this.visited = nextVisited
    }

    const minX = Math.floor(Math.min(pA.x, pB.x) * this.invCellSize)
    const maxX = Math.floor(Math.max(pA.x, pB.x) * this.invCellSize)
    const minY = Math.floor(Math.min(pA.y, pB.y) * this.invCellSize)
    const maxY = Math.floor(Math.max(pA.y, pB.y) * this.invCellSize)

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        this.cells.insert(this._key(ix, iy), edgeIdx)
      }
    }
  }

  hasCrossing(pA, pB, candI, candJ, edges, rawNodes, sameTierOnly = false, targetTier = null, zBandThreshold = Infinity) {
    const candMinX = pA.x < pB.x ? pA.x : pB.x
    const candMaxX = pA.x > pB.x ? pA.x : pB.x
    const candMinY = pA.y < pB.y ? pA.y : pB.y
    const candMaxY = pA.y > pB.y ? pA.y : pB.y
    const minX = Math.floor(candMinX * this.invCellSize)
    const maxX = Math.floor(candMaxX * this.invCellSize)
    const minY = Math.floor(candMinY * this.invCellSize)
    const maxY = Math.floor(candMaxY * this.invCellSize)
    const candMidZ = 0.5 * (rawNodes[candI].isoZ + rawNodes[candJ].isoZ)

    this.stamp++
    const stamp = this.stamp
    const visited = this.visited
    const cells = this.cells
    const keys = cells.keys
    const heads = cells.heads
    const ids = cells.ids
    const next = cells.next
    const mask = keys.length - 1
    const edgeI = edges.i
    const edgeJ = edges.j

    for (let ix = minX; ix <= maxX; ix++) {
      const hx = ix * 73856093
      for (let iy = minY; iy <= maxY; iy++) {
        const k = (hx ^ (iy * 19349663)) | 0
        let slot = (Math.imul(k ^ (k >>> 16), 0x45d9f3b) >>> 0) & mask
        while (heads[slot] && keys[slot] !== k) slot = (slot + 1) & mask
        for (let entry = heads[slot] - 1; entry !== -1; entry = next[entry]) {
          const eIdx = ids[entry]
          if (visited[eIdx] === stamp) continue
          visited[eIdx] = stamp
          const i = edgeI[eIdx], j = edgeJ[eIdx]
          if (i === candI || j === candI || i === candJ || j === candJ) continue
          const eA = rawNodes[i]
          const eB = rawNodes[j]
          if (sameTierOnly && (eA.depthTier !== targetTier || eB.depthTier !== targetTier)) continue
          const ax = eA.isoX, bx = eB.isoX
          if ((ax < bx ? bx : ax) < candMinX || (ax < bx ? ax : bx) > candMaxX) continue
          const ay = eA.isoY, by = eB.isoY
          if ((ay < by ? by : ay) < candMinY || (ay < by ? ay : by) > candMaxY) continue
          if (zBandThreshold < Infinity) {
            const existMidZ = 0.5 * (eA.isoZ + eB.isoZ)
            if (Math.abs(candMidZ - existMidZ) > zBandThreshold) continue
          }
          const p1x = pA.x, p1y = pA.y, p2x = pB.x, p2y = pB.y
          if (
            (Math.abs(p1x - ax) < 1e-4 && Math.abs(p1y - ay) < 1e-4) ||
            (Math.abs(p1x - bx) < 1e-4 && Math.abs(p1y - by) < 1e-4) ||
            (Math.abs(p2x - ax) < 1e-4 && Math.abs(p2y - ay) < 1e-4) ||
            (Math.abs(p2x - bx) < 1e-4 && Math.abs(p2y - by) < 1e-4)
          ) {
            continue
          }
          const o1 = ((by - p1y) * (ax - p1x) > (ay - p1y) * (bx - p1x)) !== ((by - p2y) * (ax - p2x) > (ay - p2y) * (bx - p2x))
          if (o1) {
            const o2 = ((ay - p1y) * (p2x - p1x) > (p2y - p1y) * (ax - p1x)) !== ((by - p1y) * (p2x - p1x) > (p2y - p1y) * (bx - p1x))
            if (o2) return true
          }
        }
      }
    }
    return false
  }
}

/**
 * Validates that a 3D cylindrical chord (A -> B) stays strictly inside the circular
 * tapered funnel volume sqrt(y0^2 + z0^2) <= R(u) at midpoints 0.25, 0.50, 0.75.
 */
function segmentInsideFunnel(a, b, lut, marginFraction = 0.004) {
  const du = b.u - a.u
  const dy0 = b.y0 - a.y0
  const dz0 = b.z0 - a.z0
  for (let s = 1; s <= 3; s++) {
    const frac = s * 0.25
    const bLoc = lut.getFunnelBounds(a.u + frac * du)
    const rad = 0.5 * bLoc.funnelHeight
    const baseMargin = Math.min(0.0008, 0.15 * rad)
    const margin = Math.max(baseMargin, marginFraction * bLoc.funnelHeight)
    const maxR = Math.max(0.0, rad - margin)
    const yt = a.y0 + frac * dy0
    const zt = a.z0 + frac * dz0
    if (yt * yt + zt * zt > maxR * maxR) return false
  }
  return true
}

function computeVMax(envHeight, isoYScale, maxFrac, minIsoMargin) {
  const halfIso = 0.5 * envHeight * isoYScale
  if (halfIso <= minIsoMargin + 1e-4) return 0.0
  return Math.max(0.0, Math.min(maxFrac, 1.0 - Math.max(1.0 - maxFrac, minIsoMargin / halfIso)))
}

function sampleStratifiedNodes(sign, isoXScale, isoYScale, lut, samplePrng, envScale) {
  const rawNodes = []
  const gridCell = Math.max(0.22, 0.36 * envScale)
  const grid = new SpatialGrid3D(gridCell, true)

  function runTierPass({
    uStart,
    uEnd,
    cellIso,
    minIsoHeight,
    maxRFrac,
    minIsoMargin,
    minDistExisting,
    minDistHub,
    searchRadius,
    tier,
    isWeb,
    maxAttempts,
    shellBias = true,
    organicCluster = false,
  }, prng = samplePrng, outer) {
    const xSpanMod = organicCluster ? Math.pow(Math.max(1.0, isoXScale / 1.15), 0.25) : 1.0
    const refIsoH = 1.15 * envScale
    const du = outer ? uEnd - uStart : cellIso / (10.0 * isoXScale)
    for (let u0 = uStart; u0 < uEnd; u0 += du) {
      const u1 = Math.min(uEnd, u0 + du)
      const stripDu = u1 - u0
      if (stripDu < 0.002) continue
      const uMid = 0.5 * (u0 + u1)
      const bMid = lut.getFunnelBounds(uMid)
      const midIsoH = bMid.funnelHeight * isoYScale
      const rMaxMid = computeVMax(bMid.funnelHeight, isoYScale, maxRFrac, minIsoMargin)
      if (!outer && (midIsoH < minIsoHeight || rMaxMid <= 0.05)) continue
      const activeIsoH = isoYScale * bMid.funnelHeight * rMaxMid
      let densityMod = 1.0
      let localHubMin = minDistHub
      let effCellIso = cellIso
      if (organicCluster) {
        const cellScale = Math.sqrt(envScale)
        const hRatio = Math.max(0.60, midIsoH / Math.max(0.25, refIsoH))
        effCellIso = cellIso * Math.pow(hRatio, 0.42) * xSpanMod
        densityMod = 0.72 + 0.54 * (0.5 + 0.5 * Math.sin(uMid * 18.7 + sign * 1.1))
        localHubMin = (0.39 + 0.16 * (0.5 + 0.5 * Math.cos(uMid * 14.3 - sign * 0.7))) * cellScale * Math.pow(hRatio, 0.30) * xSpanMod
      }
      // 3D surface shell + interior density factor balances front & back hemispheres without soup
      const volumeScale = tier === 2 ? 1.18 : (isWeb ? 1.15 : 1.08)
      const lambda = ((10.0 * isoXScale * stripDu * activeIsoH) / (effCellIso * effCellIso)) * densityMod * volumeScale
      const baseCount = Math.floor(lambda)
      const rawCount = outer?.count ?? (baseCount + (prng() < (lambda - baseCount) ? 1 : 0))
      const count = Math.min(160, rawCount)
      if (count <= 0) continue

      const thetaShift = prng() * Math.PI * 2.0
      for (let k = 0; k < count; k++) {
        const thetaSlice = (Math.PI * 2.0) / count

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const u = outer ? outer.sample((k + prng()) / count) : u0 + (0.06 + 0.88 * prng()) * stripDu
          const bLoc = lut.getFunnelBounds(u)
          if (bLoc.funnelHeight * isoYScale < minIsoHeight * 0.82) continue

          const rMaxLoc = computeVMax(bLoc.funnelHeight, isoYScale, maxRFrac, minIsoMargin)
          if (rMaxLoc <= 0.05) continue

          const R_u = Math.max(1e-5, 0.5 * bLoc.funnelHeight)
          const theta = thetaShift + (k + 0.12 + 0.76 * prng()) * thetaSlice + attempt * 0.37

          // Bias lightly toward a hollow 3D cylinder shell + sparse interior core (echoing the central globe)
          let rho
          if (shellBias) {
            if (prng() < 0.76) {
              const shellMin = Math.min(rMaxLoc * 0.88, Math.max(0.48, 0.56 * rMaxLoc))
              rho = shellMin + (rMaxLoc - shellMin) * Math.pow(prng(), 0.72)
            } else {
              const coreMax = Math.min(rMaxLoc * 0.65, 0.52 * rMaxLoc)
              rho = (0.12 * rMaxLoc) + (coreMax - 0.12 * rMaxLoc) * Math.sqrt(prng())
            }
          } else {
            rho = (0.08 * rMaxLoc) + (rMaxLoc - 0.08 * rMaxLoc) * Math.pow(prng(), 0.62)
          }
          rho = Math.min(rMaxLoc, Math.max(0.0, rho))

          const rLocal = rho * R_u
          const y0 = rLocal * Math.sin(theta)
          const z0 = rLocal * Math.cos(theta)
          const x = sign * 10.0 * u
          const y = bLoc.funnelCenterY + y0
          const z = bLoc.funnelCenterZ + z0
          const isoX = x * isoXScale
          const isoY = y * isoYScale
          const isoZ = z0 * isoYScale

          const effSearch = Math.max(searchRadius, localHubMin)
          if (grid.hasNeighborWithin(isoX, isoY, isoZ, minDistExisting, rawNodes, effSearch, localHubMin)) continue

          const v_funnel = MathUtils.clamp(y0 / R_u, -1.0, 1.0)
          const w_depth = MathUtils.clamp(z0 / R_u, -1.0, 1.0)
          const r_norm = Math.min(1.0, Math.hypot(v_funnel, w_depth))
          const depthTier = w_depth > 0.25 ? 'fg' : (w_depth < -0.25 ? 'bg' : 'mid')
          const layer = w_depth > 0.25 ? 1.0 : (w_depth < -0.25 ? -1.0 : 0.0)
          const id = rawNodes.length
          const pos = { x, y, z }
          const twinklePhase = prng() * Math.PI * 2.0

          let size, alpha, lineAlpha, hubAccent, maxDeg
          if (tier === 2) {
            const locHScale = MathUtils.clamp(
              Math.sqrt((bLoc.funnelHeight * isoYScale) / Math.max(0.25, 0.72 * envScale)),
              0.68,
              1.04
            )
            size = (11.2 + 4.4 * Math.pow(prng(), 1.35)) * locHScale
            alpha = 0.95 + 0.05 * prng()
            lineAlpha = 0.36 + 0.08 * prng()
            hubAccent = 1.0
            maxDeg = 6
          } else if (tier === 1) {
            size = 4.5 + 2.4 * prng()
            alpha = 0.64 + 0.24 * prng()
            lineAlpha = 0.20 + 0.07 * prng()
            hubAccent = 0.24
            maxDeg = 4
          } else {
            size = isWeb ? (2.5 + 1.1 * prng()) : (2.3 + 1.4 * prng())
            alpha = isWeb ? (0.38 + 0.18 * prng()) : (0.44 + 0.24 * prng())
            lineAlpha = 0.14 + 0.06 * prng()
            hubAccent = 0.0
            maxDeg = isWeb ? 3 : 0
          }

          rawNodes.push({
            idx: id,
            pos,
            y0,
            z0,
            R_u,
            isoX,
            isoY,
            isoZ,
            isoPos: { x: isoX, y: isoY },
            u,
            hu: Math.max(0.020, bLoc.funnelHeight),
            v_funnel,
            w_depth,
            r_norm,
            rMaxLoc,
            isWeb,
            connectedCount: 0,
            layer,
            depthTier,
            tier,
            maxDeg,
            alpha,
            lineAlpha,
            hubAccent,
            size,
            twinklePhase,
            relativeCoord: [u, v_funnel, w_depth, r_norm],
            driftParams: [
              prng() * 2 * Math.PI,
              prng() * 2 * Math.PI,
              0.80 + 0.40 * prng(),
              0.75 + 0.50 * prng(),
            ],
          })
          grid.insert(isoX, isoY, isoZ, id)
          break
        }
      }
    }
  }

  const cellScale = Math.sqrt(envScale)

  // Pass 1: Tier-1 Hero Starburst Hubs (full 360 cylinder shell so front & back stars roll organically)
  runTierPass({
    uStart: 0.170,
    uEnd: 0.955,
    cellIso: 0.62 * cellScale,
    minIsoHeight: 0.140 * envScale,
    maxRFrac: 0.88,
    minIsoMargin: 0.028 * envScale,
    minDistExisting: 0.34 * cellScale,
    minDistHub: 0.46 * cellScale,
    searchRadius: 0.62 * cellScale,
    tier: 2,
    isWeb: true,
    maxAttempts: 8,
    shellBias: true,
    organicCluster: true,
  })

  // Pass 2: Tier-2 Mid Constellation Vertices (tuck flush up to ~97.5% outer cylinder wall)
  runTierPass({
    uStart: 0.090,
    uEnd: 0.985,
    cellIso: 0.245 * cellScale,
    minIsoHeight: 0.055 * envScale,
    maxRFrac: 0.975,
    minIsoMargin: 0.008 * envScale,
    minDistExisting: 0.155 * cellScale,
    minDistHub: 0.185 * cellScale,
    searchRadius: 0.21 * cellScale,
    tier: 1,
    isWeb: true,
    maxAttempts: 6,
    shellBias: true,
  })

  // Pass 3A: Tier-3 Delicate Web Connectors (tuck flush up to 99% outer cylinder border)
  const connectorPass = {
    uStart: 0.088,
    uEnd: 0.986,
    cellIso: 0.265 * cellScale,
    minIsoHeight: 0.036 * envScale,
    maxRFrac: 0.99,
    minIsoMargin: 0.004 * envScale,
    minDistExisting: 0.135 * cellScale,
    minDistHub: 0.150 * cellScale,
    searchRadius: 0.165 * cellScale,
    tier: 0,
    isWeb: true,
    maxAttempts: 5,
    shellBias: true,
  }
  runTierPass(connectorPass)

  // Pass 3B: Tier-3 Volumetric Micro-Dust (scattered across hollow cylinder shell & sparse core)
  runTierPass({
    uStart: 0.085,
    uEnd: 0.988,
    cellIso: 0.148 * cellScale,
    minIsoHeight: 0.034 * envScale,
    maxRFrac: 0.99,
    minIsoMargin: 0.004 * envScale,
    minDistExisting: 0.080 * cellScale,
    minDistHub: 0.100 * cellScale,
    searchRadius: 0.112 * cellScale,
    tier: 0,
    isWeb: false,
    maxAttempts: 4,
    shellBias: false,
  })

  // Add outer-arch connectors with a separate stream to preserve the existing samples and haze.
  const outerStart = 0.55, outerEnd = 0.98
  const cdf = new Float64Array(33)
  const step = (outerEnd - outerStart) / (cdf.length - 1)
  for (let i = 1; i < cdf.length; i++) {
    const radius = 0.5 * lut.getFunnelBounds(outerStart + (i - 0.5) * step).funnelHeight
    cdf[i] = cdf[i - 1] + Math.pow(Math.max(radius, 0.02), 0.75)
  }
  runTierPass({ ...connectorPass, uStart: outerStart, uEnd: outerEnd, maxAttempts: 24 }, createPrng(sign < 0 ? 104729 : 130363), {
    count: Math.round(0.14 * rawNodes.filter(n => n.isWeb).length),
    sample(draw) {
      const target = draw * cdf[cdf.length - 1]
      const i = cdf.findIndex(sum => sum > target)
      return outerStart + (i - 1 + (target - cdf[i - 1]) / (cdf[i] - cdf[i - 1])) * step
    },
  })

  // Targeted outer-crest fill for sparse |v| in [0.76, 0.92] pockets
  // using an isolated PRNG so the base and haze streams never shift.
  // The mid-pocket pass runs second with its own stream so the outer-arch fill stays identical.
  const crestPasses = [
    [0.55, 0.94, 7, sign < 0 ? 199933 : 224737],
    [0.22, 0.55, 6, sign < 0 ? 186113 : 211859],
  ]
  for (const [crestUStart, crestUEnd, crestBands, crestSeed] of crestPasses) {
    const crestPrng = createPrng(crestSeed)
    const bandDu = (crestUEnd - crestUStart) / crestBands
    for (let bIdx = 0; bIdx < crestBands; bIdx++) {
      const uLo = crestUStart + bIdx * bandDu
      const uHi = uLo + bandDu
      const uMid = 0.5 * (uLo + uHi)
      const bMid = lut.getFunnelBounds(uMid)
      const hRatio = Math.min(1.4, (bMid.funnelHeight * isoYScale) / Math.max(0.4, 1.8 * envScale))
      const targetPerCrest = Math.max(2, Math.round(2.4 + 1.2 * hRatio))

      for (const crestSign of [1, -1]) {
        let existing = 0
        for (let i = 0; i < rawNodes.length; i++) {
          const n = rawNodes[i]
          if (n.isWeb && n.u >= uLo && n.u < uHi && n.v_funnel * crestSign >= 0.76 && Math.abs(n.v_funnel) <= 0.95) {
            existing++
          }
        }
        const needed = Math.min(2, Math.max(0, targetPerCrest - existing))
        for (let add = 0; add < needed; add++) {
          for (let attempt = 0; attempt < 16; attempt++) {
            const u = uLo + (0.08 + 0.84 * crestPrng()) * bandDu
            const bLoc = lut.getFunnelBounds(u)
            if (bLoc.funnelHeight * isoYScale < connectorPass.minIsoHeight * 0.82) continue
            const rMaxLoc = computeVMax(bLoc.funnelHeight, isoYScale, 0.94, 0.005 * envScale)
            if (rMaxLoc <= 0.78) continue
            const R_u = Math.max(1e-5, 0.5 * bLoc.funnelHeight)
            const vHi = Math.min(0.92, rMaxLoc * 0.97)
            if (vHi <= 0.765) continue
            const vAbs = 0.76 + (vHi - 0.76) * crestPrng()
            const rhoMin = Math.min(rMaxLoc, Math.max(vAbs + 0.015, 0.80))
            const rho = Math.min(rMaxLoc, rhoMin + (rMaxLoc - rhoMin) * Math.pow(crestPrng(), 0.8))
            const wAbs = Math.sqrt(Math.max(0.0, rho * rho - vAbs * vAbs))
            const wSign = crestPrng() < 0.62 ? 1.0 : -1.0
            const y0 = crestSign * vAbs * R_u
            const z0 = wSign * wAbs * R_u
            const x = sign * 10.0 * u
            const y = bLoc.funnelCenterY + y0
            const z = bLoc.funnelCenterZ + z0
            const isoX = x * isoXScale
            const isoY = y * isoYScale
            const isoZ = z0 * isoYScale
            if (grid.hasNeighborWithin(isoX, isoY, isoZ, connectorPass.minDistExisting, rawNodes, connectorPass.searchRadius, connectorPass.minDistHub)) {
              continue
            }
            const v_funnel = MathUtils.clamp(y0 / R_u, -1.0, 1.0)
            const w_depth = MathUtils.clamp(z0 / R_u, -1.0, 1.0)
            const r_norm = Math.min(1.0, Math.hypot(v_funnel, w_depth))
            const layer = w_depth > 0.25 ? 1.0 : (w_depth < -0.25 ? -1.0 : 0.0)
            const id = rawNodes.length
            rawNodes.push({
              idx: id,
              pos: { x, y, z },
              y0,
              z0,
              R_u,
              isoX,
              isoY,
              isoZ,
              isoPos: { x: isoX, y: isoY },
              u,
              hu: Math.max(0.020, bLoc.funnelHeight),
              v_funnel,
              w_depth,
              r_norm,
              rMaxLoc,
              isWeb: true,
              connectedCount: 0,
              layer,
              depthTier: layer > 0 ? 'fg' : (layer < 0 ? 'bg' : 'mid'),
              tier: 0,
              maxDeg: 3,
              alpha: 0.38 + 0.18 * crestPrng(),
              lineAlpha: 0.14 + 0.06 * crestPrng(),
              hubAccent: 0.0,
              size: 2.5 + 1.1 * crestPrng(),
              twinklePhase: crestPrng() * Math.PI * 2.0,
              relativeCoord: [u, v_funnel, w_depth, r_norm],
              driftParams: [
                crestPrng() * 2 * Math.PI,
                crestPrng() * 2 * Math.PI,
                0.80 + 0.40 * crestPrng(),
                0.75 + 0.50 * crestPrng(),
              ],
            })
            grid.insert(isoX, isoY, isoZ, id)
            break
          }
        }
      }
    }
  }

  // Gap fill: extra web connectors land only in hollows the spacing checks leave open,
  // so the wide crossing pockets densify without moving any existing node.
  runTierPass({ ...connectorPass, uStart: 0.20, uEnd: 0.92, cellIso: 0.30 * cellScale, maxAttempts: 10 }, createPrng(sign < 0 ? 152843 : 167149))

  // Reshape accepted samples before edge queries to preserve the node count and haze PRNG stream.
  const webGridCell = Math.max(0.28, 0.42 * envScale)
  let webGrid = new SpatialGrid3D(webGridCell, true)
  const hubCandidates = []
  for (let i = 0; i < rawNodes.length; i++) {
    const n = rawNodes[i]
    const split = Math.min(n.isWeb ? 0.49 : 0.46, 0.65 * n.rMaxLoc)
    let rho
    if (n.tier === 2) {
      const hubMin = Math.min(0.65, 0.88 * n.rMaxLoc)
      rho = hubMin + (n.rMaxLoc - hubMin) * n.r_norm / n.rMaxLoc
      hubCandidates.push(n)
    } else if (n.r_norm < split) {
      rho = Math.min(0.52, n.rMaxLoc, Math.max(0.15, n.r_norm))
    } else {
      const shellMin = Math.min(0.62, n.rMaxLoc)
      const shellT = (n.r_norm - split) / (n.rMaxLoc - split)
      rho = shellMin + (n.rMaxLoc - shellMin) * Math.pow(shellT, 0.85)
    }

    const radialScale = rho / n.r_norm
    const dy = n.y0 * (radialScale - 1)
    const dz = n.z0 * (radialScale - 1)
    moveCylNode(n, dy, dz, rho)
    if (n.isWeb) webGrid.insert(n.isoX, n.isoY, n.isoZ, i)
  }

  function moveCylNode(n, dy, dz, rho) {
    n.y0 += dy
    n.z0 += dz
    n.pos.y += dy
    n.pos.z += dz
    n.isoPos.y = n.isoY = n.pos.y * isoYScale
    n.isoZ = n.z0 * isoYScale
    n.v_funnel = n.y0 / n.R_u
    n.w_depth = n.z0 / n.R_u
    n.r_norm = rho
    n.relativeCoord[1] = n.v_funnel
    n.relativeCoord[2] = n.w_depth
    n.relativeCoord[3] = rho
    n.layer = n.w_depth > 0.25 ? 1.0 : (n.w_depth < -0.25 ? -1.0 : 0.0)
    n.depthTier = n.layer > 0 ? 'fg' : (n.layer < 0 ? 'bg' : 'mid')
  }

  hubCandidates.sort((a, b) => Math.abs(a.r_norm - 0.76) - Math.abs(b.r_norm - 0.76))
  const hubs = []
  const hubSpacing = (n) => cellScale * (0.46 + 0.09 * Math.min(1, n.R_u * isoYScale / envScale))
  for (const n of hubCandidates) {
    const spacing = hubSpacing(n)
    const tooClose = hubs.some(hub => {
      const distance = Math.hypot(n.isoX - hub.isoX, n.isoY - hub.isoY, n.isoZ - hub.isoZ)
      return distance < Math.max(spacing, hubSpacing(hub))
    })
    if (!tooClose) {
      hubs.push(n)
      continue
    }
    // Use Tier-2 styling and retain the candidate's existing edge eligibility.
    n.tier = 1
    n.size = 4.5 + 2.4 * n.twinklePhase / (2 * Math.PI)
    n.alpha = 0.64 + 0.24 * ((n.alpha - 0.95) / 0.05)
    n.lineAlpha = 0.20 + 0.07 * ((n.lineAlpha - 0.36) / 0.08)
    n.hubAccent = 0.24
  }

  // Seed fine anchors after shell shaping, starting farther out in tighter funnels.
  const tipStart = lut.getFunnelBounds(0.04).funnelHeight >= 0.002 ? 0.038 : 0.047
  // Fewer anchors over a shorter span, spread toward the walls instead of the centerline.
  const tipCount = 8
  const tipEnd = 0.128
  const tipRBase = 0.30
  const tipRSpan = 0.48
  for (let i = 0; i < tipCount; i++) {
    const u = tipStart + (tipEnd - tipStart) * i / (tipCount - 1) + 0.0018 * Math.sin(1.7 * i + sign)
    const bounds = lut.getFunnelBounds(u)
    const radius = 0.5 * bounds.funnelHeight
    if (radius <= 0) continue
    const R_u = Math.max(radius, 0.002)
    const theta = i * 2.399963 + sign * 0.73
    const r = radius * (tipRBase + tipRSpan * (0.5 + 0.5 * Math.cos(i * 1.9 + sign)))
    const y0 = r * Math.sin(theta), z0 = r * Math.cos(theta)
    const x = sign * 10 * u, y = bounds.funnelCenterY + y0, z = bounds.funnelCenterZ + z0
    const isoX = x * isoXScale, isoY = y * isoYScale, isoZ = z0 * isoYScale
    const v_funnel = y0 / R_u, w_depth = z0 / R_u, r_norm = r / R_u
    const layer = w_depth > 0.25 ? 1 : (w_depth < -0.25 ? -1 : 0)
    const idx = rawNodes.length
    rawNodes.push({
      idx, pos: { x, y, z }, y0, z0, R_u, isoX, isoY, isoZ, isoPos: { x: isoX, y: isoY },
      u, hu: Math.max(0.02, bounds.funnelHeight), v_funnel, w_depth, r_norm, layer,
      depthTier: layer > 0 ? 'fg' : (layer < 0 ? 'bg' : 'mid'),
      isWeb: true, connectedCount: 0, tier: 0, maxDeg: 3,
      size: 2.1, alpha: 0.26, lineAlpha: 0.12, hubAccent: 0, twinklePhase: theta,
      relativeCoord: [u, v_funnel, w_depth, r_norm], driftParams: [theta, i * 1.1, 1.0, 0.8],
    })
    webGrid.insert(isoX, isoY, isoZ, idx)
  }

  // Relax the web across the cross-section while keeping the tip, hubs, and all u positions fixed.
  const movable = rawNodes.filter(n => n.isWeb && n.tier !== 2 && n.rMaxLoc && n.u >= 0.16)
  const offsets = new Float64Array(rawNodes.length * 2)
  const spacingScale = 0.30 * isoYScale
  for (let pass = 0; pass < 2; pass++) {
    for (const n of movable) {
      const radius = spacingScale * n.R_u
      const count = webGrid.queryRadius(n.isoX, n.isoY, n.isoZ, radius, rawNodes)
      let dy = 0, dz = 0
      for (let q = 0; q < count; q++) {
        const other = rawNodes[webGrid.queryIds[q]]
        if (other === n) continue
        const d = webGrid.queryDistances[q]
        const spacing = Math.min(radius, spacingScale * other.R_u)
        const push = 0.29 * Math.max(0, spacing - d) / Math.max(d, 1e-5)
        dy += (n.isoY - other.isoY) * push / isoYScale
        dz += (n.isoZ - other.isoZ) * push / isoYScale
      }
      offsets[2 * n.idx] = dy
      offsets[2 * n.idx + 1] = dz
    }
    for (const n of movable) {
      const y0 = n.y0 + offsets[2 * n.idx]
      const z0 = n.z0 + offsets[2 * n.idx + 1]
      const r = Math.hypot(y0, z0)
      if (r <= 1e-8) continue
      const radiusRatio = r / n.R_u
      const rho = Math.min(n.rMaxLoc, radiusRatio + 0.27 * Math.max(0, 0.35 - radiusRatio))
      const scale = rho * n.R_u / r
      moveCylNode(n, y0 * scale - n.y0, z0 * scale - n.z0, rho)
    }
    webGrid.clear()
    for (const n of rawNodes) {
      if (n.isWeb) webGrid.insert(n.isoX, n.isoY, n.isoZ, n.idx)
    }
  }

  // Front void fill: what reads as the web is the front-facing Tier-2/Tier-1 star layer; Tier-3
  // junctions and the back hemisphere render too dim to fill space. Find hollows in that visible layer
  // and add standard Tier-2 stars in the arc that stays front-facing through the +/-0.38 rad roll.
  // Existing nodes never move.
  const voidPrng = createPrng(sign < 0 ? 238591 : 251443)
  const voidR = 0.18 * cellScale
  const frontArc = 0.90
  const voidGrid = new IsotropicGrid2D(voidR)
  for (const n of rawNodes) {
    if (n.isWeb && n.tier >= 1 && n.w_depth > 0.2) voidGrid.insert(n.isoX, n.isoY, n.idx)
  }
  for (let dart = 0; dart < 3000; dart++) {
    const u = 0.10 + 0.80 * voidPrng()
    const theta = (2.0 * voidPrng() - 1.0) * frontArc
    const rhoDraw = voidPrng()
    const bLoc = lut.getFunnelBounds(u)
    const rMaxLoc = computeVMax(bLoc.funnelHeight, isoYScale, 0.94, 0.006 * envScale)
    if (rMaxLoc <= 0.2) continue
    const R_u = Math.max(1e-5, 0.5 * bLoc.funnelHeight)
    const rho = rMaxLoc * (0.30 + 0.70 * Math.sqrt(rhoDraw))
    const y0 = rho * R_u * Math.sin(theta)
    const z0 = rho * R_u * Math.cos(theta)
    const x = sign * 10.0 * u
    const y = bLoc.funnelCenterY + y0
    const z = bLoc.funnelCenterZ + z0
    const isoX = x * isoXScale
    const isoY = y * isoYScale
    const isoZ = z0 * isoYScale
    if (voidGrid.hasNeighborWithin(isoX, isoY, voidR, rawNodes)) continue
    const v_funnel = y0 / R_u
    const w_depth = z0 / R_u
    const layer = w_depth > 0.25 ? 1.0 : (w_depth < -0.25 ? -1.0 : 0.0)
    const idx = rawNodes.length
    rawNodes.push({
      idx, pos: { x, y, z }, y0, z0, R_u, isoX, isoY, isoZ, isoPos: { x: isoX, y: isoY },
      u, hu: Math.max(0.020, bLoc.funnelHeight), v_funnel, w_depth, r_norm: rho, rMaxLoc, layer,
      depthTier: layer > 0 ? 'fg' : (layer < 0 ? 'bg' : 'mid'),
      isWeb: true, connectedCount: 0, tier: 1, maxDeg: 4,
      alpha: 0.64 + 0.24 * voidPrng(),
      lineAlpha: 0.20 + 0.07 * voidPrng(),
      hubAccent: 0.24,
      size: 4.5 + 2.4 * voidPrng(),
      twinklePhase: voidPrng() * Math.PI * 2.0,
      relativeCoord: [u, v_funnel, w_depth, rho],
      driftParams: [voidPrng() * 2 * Math.PI, voidPrng() * 2 * Math.PI, 0.80 + 0.40 * voidPrng(), 0.75 + 0.50 * voidPrng()],
    })
    voidGrid.insert(isoX, isoY, idx)
    webGrid.insert(isoX, isoY, isoZ, idx)
  }

  return { rawNodes, webGrid }
}

const MAX_WEB_DEGREE = 5
// Clustered topology: stars belong to the hub they sit closest to; edges inside a cluster read stronger,
// edges between clusters softer, and a few long bridges join neighbouring hubs. Set false for the plain mesh.
const CLUSTER_TOPOLOGY = false
const BRIDGES_PER_HUB = 2
const BRIDGE_MAX_CROSSINGS = 6
const CLUSTER_INTRA_GAIN = 1.08
const CLUSTER_INTER_GAIN = 0.88
const BRIDGE_GAIN = 1.0
const MAX_FACET_DEGREE = 6
const FACET_EDGE_BUDGET = 0.24

function segmentsCross2D(a, b, c, d) {
  const o = (p, q, r) => (q.isoX - p.isoX) * (r.isoY - p.isoY) - (q.isoY - p.isoY) * (r.isoX - p.isoX)
  const d1 = o(a, b, c)
  const d2 = o(a, b, d)
  const d3 = o(c, d, a)
  const d4 = o(c, d, b)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/**
 * Joins each hub to up to BRIDGES_PER_HUB nearby hubs it is not already linked to. Bridges stay on the same
 * depth layer, inside the funnel, and may cross at most a couple of local edges. Marks them in `edges.bridge`.
 */
function addHubBridges(rawNodes, edges, lut, envScale) {
  const bridged = []
  const hubs = rawNodes.filter(n => n.isWeb && n.tier === 2 && n.connectedCount > 0)
  if (CLUSTER_TOPOLOGY && hubs.length > 2) {
    const total = rawNodes.length
    const linked = new Set()
    const key = (a, b) => Math.min(a, b) * total + Math.max(a, b)
    for (let e = 0; e < edges.length; e++) linked.add(key(edges.i[e], edges.j[e]))
    const dist = (a, b) => Math.hypot(a.isoX - b.isoX, a.isoY - b.isoY, a.isoZ - b.isoZ)
    const nearest = hubs.map(h => Math.min(...hubs.filter(o => o !== h).map(o => dist(h, o)))).sort((x, y) => x - y)
    const maxLen = 3.0 * nearest[nearest.length >> 1]
    const zBand = 0.4 * envScale
    const crossings = (a, b) => {
      let count = 0
      const zMid = 0.5 * (a.isoZ + b.isoZ)
      const test = (c, d) => {
        if (c === a || c === b || d === a || d === b) return
        if (Math.abs(zMid - 0.5 * (c.isoZ + d.isoZ)) > zBand) return
        if (segmentsCross2D(a, b, c, d)) count++
      }
      for (let e = 0; e < edges.length; e++) test(rawNodes[edges.i[e]], rawNodes[edges.j[e]])
      for (const [i, j] of bridged) test(rawNodes[i], rawNodes[j])
      return count
    }
    const used = new Map()
    for (const a of hubs) {
      const candidates = hubs
        .filter(b => b !== a && !linked.has(key(a.idx, b.idx)))
        .map(b => ({ b, d: dist(a, b) }))
        .sort((p, q) => p.d - q.d)
      for (const { b, d } of candidates.slice(0, 5)) {
        if ((used.get(a.idx) || 0) >= BRIDGES_PER_HUB) break
        if ((used.get(b.idx) || 0) >= BRIDGES_PER_HUB || d > maxLen) continue
        if (Math.abs(a.w_depth - b.w_depth) > 0.6) continue
        if (!segmentInsideFunnel(a, b, lut, 0.004)) continue
        if (crossings(a, b) > BRIDGE_MAX_CROSSINGS) continue
        bridged.push([a.idx, b.idx])
        linked.add(key(a.idx, b.idx))
        used.set(a.idx, (used.get(a.idx) || 0) + 1)
        used.set(b.idx, (used.get(b.idx) || 0) + 1)
      }
    }
  }
  const capacity = edges.length + bridged.length
  const next = {
    length: capacity,
    i: new Int32Array(capacity),
    j: new Int32Array(capacity),
    fallback: new Uint8Array(capacity),
    bridge: new Uint8Array(capacity),
  }
  next.i.set(edges.i.subarray(0, edges.length))
  next.j.set(edges.j.subarray(0, edges.length))
  next.fallback.set(edges.fallback.subarray(0, edges.length))
  bridged.forEach(([i, j], n) => {
    const e = edges.length + n
    next.i[e] = i
    next.j[e] = j
    next.bridge[e] = 1
  })
  return next
}

// Cluster id per connected web star: the nearest connected hub (-1 when there are no hubs).
function assignClusters(rawNodes) {
  const cluster = new Int16Array(rawNodes.length).fill(-1)
  if (!CLUSTER_TOPOLOGY) return cluster
  const hubs = rawNodes.filter(n => n.isWeb && n.tier === 2 && n.connectedCount > 0)
  if (hubs.length < 2) return cluster
  for (const n of rawNodes) {
    if (!n.isWeb || n.connectedCount === 0) continue
    let best = -1
    let bestD = Infinity
    for (const h of hubs) {
      const d = Math.hypot(n.isoX - h.isoX, n.isoY - h.isoY, n.isoZ - h.isoZ)
      if (d < bestD) {
        bestD = d
        best = h.idx
      }
    }
    cluster[n.idx] = best
  }
  return cluster
}

function connectNeuralNodes(rawNodes, webGrid, lut, isoXScale, isoYScale, envScale, sign) {
  const nCount = rawNodes.length
  const edgeCapacity = Math.max(64, Math.ceil(nCount * MAX_FACET_DEGREE / 2))
  let edges = {
    length: 0,
    i: new Int32Array(edgeCapacity),
    j: new Int32Array(edgeCapacity),
    fallback: new Uint8Array(edgeCapacity),
  }
  let adjacency = new Int32Array(nCount * MAX_FACET_DEGREE)
  const edgeGrid = new EdgeGrid2D(Math.max(0.08, 0.24 * envScale), edgeCapacity)
  const sameSurfaceZBand = 0.68 * envScale
  const hairpinCos = 0.94

  function hasEdge(i, j) {
    for (let k = 0; k < rawNodes[i].connectedCount; k++) {
      if (adjacency[i * MAX_FACET_DEGREE + k] === j) return true
    }
    return false
  }

  // True 3D angular separation check prevents skinny acute triangles on the cylinder surface
  function hasTightAngle3D(i, j) {
    const a = rawNodes[i]
    const b = rawNodes[j]
    const dx = b.isoX - a.isoX
    const dy = b.isoY - a.isoY
    const dz = b.isoZ - a.isoZ
    const l2 = dx * dx + dy * dy + dz * dz
    if (l2 < 1e-8) return true
    for (let slot = 0; slot < a.connectedCount; slot++) {
      const n = rawNodes[adjacency[i * MAX_FACET_DEGREE + slot]]
      const nx = n.isoX - a.isoX
      const ny = n.isoY - a.isoY
      const nz = n.isoZ - a.isoZ
      const dot = dx * nx + dy * ny + dz * nz
      if (dot > 0 && dot * dot > hairpinCos * hairpinCos * l2 * (nx * nx + ny * ny + nz * nz)) {
        return true
      }
    }
    return false
  }

  // Prevent awkward straight chords slicing directly across the cylinder diameter
  const diameterMinR = 0.42
  function isDiameterChord(a, b) {
    const avgEndR = 0.5 * (a.r_norm + b.r_norm)
    if (avgEndR <= diameterMinR) return false
    const avgRu = Math.max(1e-5, 0.5 * (a.R_u + b.R_u))
    const midY0 = 0.5 * (a.y0 + b.y0)
    const midZ0 = 0.5 * (a.z0 + b.z0)
    const midRNorm = Math.hypot(midY0, midZ0) / avgRu
    return midRNorm < 0.42 * avgEndR
  }

  function tryAddEdge(i, j, allowCrossing = false, isFallback = false, capOverride = MAX_WEB_DEGREE, envMemo = null, memoIdx = -1) {
    if (i === j) return false
    if (envMemo && envMemo[memoIdx] === 1) return false
    const a = rawNodes[i]
    const b = rawNodes[j]
    if (!a.isWeb || !b.isWeb) return false
    const isFacet = capOverride === MAX_FACET_DEGREE
    const capA = isFacet ? MAX_FACET_DEGREE : Math.min(capOverride, a.maxDeg)
    const capB = isFacet ? MAX_FACET_DEGREE : Math.min(capOverride, b.maxDeg)
    if (a.connectedCount >= capA || b.connectedCount >= capB) return false
    if (hasEdge(i, j)) return false
    if (isDiameterChord(a, b)) {
      if (envMemo) envMemo[memoIdx] = 1
      return false
    }
    if ((isFacet || (a.connectedCount >= 2 && b.connectedCount >= 2)) && (hasTightAngle3D(i, j) || hasTightAngle3D(j, i))) {
      if (envMemo) envMemo[memoIdx] = 1
      return false
    }
    const crossingZBand = isFacet ? 0.36 * envScale : sameSurfaceZBand
    if (!allowCrossing && edgeGrid.hasCrossing(a.isoPos, b.isoPos, i, j, edges, rawNodes, false, null, crossingZBand)) {
      if (envMemo) envMemo[memoIdx] = 1
      return false
    }
    if (!segmentInsideFunnel(a, b, lut, 0.004)) {
      if (envMemo) envMemo[memoIdx] = 1
      return false
    }

    const edgeIdx = edges.length
    edges.i[edgeIdx] = i
    edges.j[edgeIdx] = j
    edges.fallback[edgeIdx] = isFallback ? 1 : 0
    edges.length++
    adjacency[i * MAX_FACET_DEGREE + a.connectedCount++] = j
    adjacency[j * MAX_FACET_DEGREE + b.connectedCount++] = i
    edgeGrid.insert(edgeIdx, a.isoPos, b.isoPos)
    return true
  }

  // Gather short-range true 3D Euclidean neighbor pairs across web nodes and sort shortest-first
  const pairCapacity = Math.max(256, nCount * 10)
  let pairA = new Int32Array(pairCapacity)
  let pairB = new Int32Array(pairCapacity)
  let pairScore = new Float32Array(pairCapacity)
  let pairCount = 0
  const maxDu = 0.105 / Math.max(0.75, isoXScale)
  const maxEdgeCap = 0.65
  const maxEdgeSlope = 0.50
  const maxEdgeDistance = (a, b) => {
    const avgHIso = 0.5 * (a.hu + b.hu) * isoYScale
    return Math.min(maxEdgeCap * envScale, Math.max(0.20 * envScale, maxEdgeSlope * avgHIso))
  }

  for (let i = 0; i < nCount; i++) {
    const nA = rawNodes[i]
    if (!nA.isWeb) continue
    const hIsoA = nA.hu * isoYScale
    const searchR = Math.min(maxEdgeCap * envScale, Math.max(0.26 * envScale, 0.65 * hIsoA))
    const qCount = webGrid.queryRadius(nA.isoX, nA.isoY, nA.isoZ, searchR, rawNodes)

    for (let q = 0; q < qCount; q++) {
      const j = webGrid.queryIds[q]
      if (j <= i) continue
      const dist3D = webGrid.queryDistances[q]
      if (dist3D < 0.03 * envScale) continue
      const nB = rawNodes[j]
      if (!nB.isWeb || Math.abs(nA.u - nB.u) > maxDu) continue

      if (dist3D > maxEdgeDistance(nA, nB)) continue

      if (pairCount === pairA.length) {
        const nextLen = pairA.length * 2
        const nA2 = new Int32Array(nextLen)
        const nB2 = new Int32Array(nextLen)
        const nS2 = new Float32Array(nextLen)
        nA2.set(pairA); nB2.set(pairB); nS2.set(pairScore)
        pairA = nA2; pairB = nB2; pairScore = nS2
      }
      pairA[pairCount] = i
      pairB[pairCount] = j
      pairScore[pairCount] = dist3D
      pairCount++
    }
  }

  const order = new Int32Array(pairCount)
  for (let p = 0; p < pairCount; p++) order[p] = p
  if (pairCount > 1) {
    const sortStack = [0, pairCount - 1]
    while (sortStack.length > 0) {
      let hi = sortStack.pop()
      let lo = sortStack.pop()
      while (lo < hi) {
        if (hi - lo < 16) {
          for (let i = lo + 1; i <= hi; i++) {
            const keyIdx = order[i]
            const keyScore = pairScore[keyIdx]
            let j = i - 1
            while (j >= lo) {
              const oj = order[j]
              const sj = pairScore[oj]
              if (sj < keyScore || (sj === keyScore && oj < keyIdx)) break
              order[j + 1] = oj
              j--
            }
            order[j + 1] = keyIdx
          }
          break
        }
        const mid = (lo + hi) >> 1
        const pivotIdx = order[mid]
        const pivotScore = pairScore[pivotIdx]
        let i = lo, j = hi
        while (i <= j) {
          while (pairScore[order[i]] < pivotScore || (pairScore[order[i]] === pivotScore && order[i] < pivotIdx)) i++
          while (pairScore[order[j]] > pivotScore || (pairScore[order[j]] === pivotScore && order[j] > pivotIdx)) j--
          if (i <= j) {
            const tmp = order[i]; order[i] = order[j]; order[j] = tmp
            i++; j--
          }
        }
        if (j - lo < hi - i) {
          if (i < hi) { sortStack.push(i, hi) }
          hi = j
        } else {
          if (lo < j) { sortStack.push(lo, j) }
          lo = i
        }
      }
    }
  }
  const pairEnvRejected = new Uint8Array(pairCount)

  // Pass A: Shortest-first 3D cylindrical surface backbone up to degree 4
  for (let p = 0; p < pairCount; p++) {
    const idx = order[p]
    if (tryAddEdge(pairA[idx], pairB[idx], false, false, 4, pairEnvRejected, idx)) {
      pairEnvRejected[idx] = 1
    }
  }

  // Pass B: Repair under-connected 3D vertices (< 2 edges) before triangulation closure
  let candIds = new Int32Array(128)
  let candDists = new Float64Array(128)
  function repairUnderConnected() {
    for (let pass = 0; pass < 3; pass++) {
      // Widen the search only after both local repair passes fail.
      const allowCross = pass === 2
      const repairDu = (allowCross ? 0.24 : 0.12) / Math.max(0.75, isoXScale)
      for (let i = 0; i < nCount; i++) {
        const nA = rawNodes[i]
        if (!nA.isWeb || nA.connectedCount >= 2) continue
        const hIso = nA.hu * isoYScale
        const searchR = allowCross
          ? (nA.connectedCount < 1 ? 0.95 : 0.77) * envScale
          : Math.min(0.75 * envScale, Math.max(0.32 * envScale, 0.82 * hIso))
        const qCount = webGrid.queryRadius(nA.isoX, nA.isoY, nA.isoZ, searchR, rawNodes)

        let candCount = 0
        for (let q = 0; q < qCount; q++) {
          const j = webGrid.queryIds[q]
          if (j === i || hasEdge(i, j)) continue
          const nB = rawNodes[j]
          if (!nB.isWeb || nB.connectedCount >= Math.min(nB.maxDeg, MAX_WEB_DEGREE) || Math.abs(nA.u - nB.u) > repairDu) continue
          const d = webGrid.queryDistances[q]
          if (d > (allowCross ? (nA.connectedCount < 1 ? 1.45 : 1.18) : 1.15) * maxEdgeDistance(nA, nB)) continue
          if (candCount === candIds.length) {
            const nextIds = new Int32Array(candIds.length * 2)
            const nextDists = new Float64Array(candDists.length * 2)
            nextIds.set(candIds)
            nextDists.set(candDists)
            candIds = nextIds
            candDists = nextDists
          }
          let pos = candCount - 1
          while (pos >= 0 && candDists[pos] > d) {
            candIds[pos + 1] = candIds[pos]
            candDists[pos + 1] = candDists[pos]
            pos--
          }
          candIds[pos + 1] = j
          candDists[pos + 1] = d
          candCount++
        }

        for (let c = 0; c < candCount && nA.connectedCount < 2; c++) {
          tryAddEdge(i, candIds[c], allowCross, pass > 0)
        }
      }
    }
  }
  repairUnderConnected()

  // Pass C: Triangulated 3D cylindrical mesh closure up to per-tier maxDegree
  for (let p = 0; p < pairCount; p++) {
    const idx = order[p]
    if (pairEnvRejected[idx]) continue
    const a = pairA[idx]
    const b = pairB[idx]
    const nA = rawNodes[a]
    const nB = rawNodes[b]
    if (nA.connectedCount >= Math.min(MAX_WEB_DEGREE, nA.maxDeg) || nB.connectedCount >= Math.min(MAX_WEB_DEGREE, nB.maxDeg)) {
      continue
    }
    tryAddEdge(a, b, false, false, MAX_WEB_DEGREE, pairEnvRejected, idx)
  }

  // Pass D: Final repair ensuring every web node has >= 2 edges
  repairUnderConnected()

  // Include feeder links in the adjacency and crossing checks before adding facets.
  const baseLength = edges.length
  edges = addInnerTipFeederTrunk(rawNodes, edges, sign, isoXScale, isoYScale, lut)
  const finalAdjacency = new Int32Array(rawNodes.length * MAX_FACET_DEGREE)
  finalAdjacency.set(adjacency)
  adjacency = finalAdjacency
  const degreeTail = rawNodes.map(n => n.connectedCount)
  for (let e = edges.length - 1; e >= baseLength; e--) {
    const a = edges.i[e], b = edges.j[e]
    adjacency[a * MAX_FACET_DEGREE + --degreeTail[a]] = b
    adjacency[b * MAX_FACET_DEGREE + --degreeTail[b]] = a
    edgeGrid.insert(e, rawNodes[a].isoPos, rawNodes[b].isoPos)
  }

  const edgeLimit = edges.length + Math.floor(FACET_EDGE_BUDGET * edges.length)
  const distance = (a, b) => Math.hypot(a.isoX - b.isoX, a.isoY - b.isoY, a.isoZ - b.isoZ)
  const candidates = new Map()
  const facetRatio = 1.20
  for (const center of rawNodes) {
    const offset = center.idx * MAX_FACET_DEGREE
    for (let p = 0; p < center.connectedCount; p++) {
      for (let q = p + 1; q < center.connectedCount; q++) {
        const a = Math.min(adjacency[offset + p], adjacency[offset + q])
        const b = Math.max(adjacency[offset + p], adjacency[offset + q])
        const from = rawNodes[a], to = rawNodes[b]
        if (from.connectedCount >= MAX_FACET_DEGREE || to.connectedCount >= MAX_FACET_DEGREE) continue
        const key = a * rawNodes.length + b
        if (candidates.has(key) || hasEdge(a, b)) continue
        if (Math.abs(from.r_norm - to.r_norm) > 0.50 || from.y0 * to.y0 + from.z0 * to.z0 < 0) continue
        const d = distance(from, to)
        if (d <= maxEdgeDistance(from, to) && d <= facetRatio * Math.max(distance(center, from), distance(center, to))) {
          candidates.set(key, { a, b, d })
        }
      }
    }
  }
  for (const { a, b } of [...candidates.values()].sort((a, b) => a.d - b.d)) {
    if (edges.length >= edgeLimit) break
    tryAddEdge(a, b, false, false, MAX_FACET_DEGREE)
  }

  return addHubBridges(rawNodes, edges, lut, envScale)
}

const lutCache = new Map()

function getCachedRibbonBoundsLUT(H, config) {
  const key = [
    H,
    config.amplitude ?? 1.0,
    config.frequency ?? 1.0,
    config.zAmplitude ?? 1.0,
    config.wingSweep ?? 0.28,
    config.outerFlexibility ?? 1.0,
    config.outerFlare ?? 0.6,
    config.innerYOffset ?? 0,
    config.outerYOffset ?? 0,
    config.outerZOffset ?? 0,
    config.ribbon1Amp ?? 1.0,
    config.ribbon2Amp ?? 1.0,
    config.ribbon3Amp ?? 1.0,
    config.ribbon4Amp ?? 1.0,
    config.ribbon1YOffset ?? 0.0,
    config.ribbon2YOffset ?? 0.0,
    config.ribbon3YOffset === undefined ? -0.02 : config.ribbon3YOffset,
    config.ribbon4YOffset ?? 0.0,
    config.ribbon1Freq ?? 1.0,
    config.ribbon2Freq ?? 1.0,
    config.ribbon3Freq ?? 1.0,
    config.ribbon4Freq ?? 1.0,
    config.distRibbon01 ?? 0.0,
    config.distRibbon12 ?? 0.0,
    config.distRibbon23 ?? 0.0,
    config.ribbonSpacingOuter ?? 1.0,
    config.ribbonSpacingInner ?? 1.0,
  ].join(':')
  let lut = lutCache.get(key)
  if (!lut) {
    if (lutCache.size >= 4) {
      lutCache.delete(lutCache.keys().next().value)
    }
    lut = new RibbonBoundsLUT(H, config, 256, 0)
    lutCache.set(key, lut)
  }
  return lut
}

/**
 * Adds a lightweight converged inner-tip trunk stem (u <= 0.06 -> earliest constellation nodes)
 * strictly inside the swept funnel so every synaptic route originates uniformly from the inner tip
 * without altering the resting interior web (masked below u ≈ 0.07 by flowPocketVisibility).
 */
function addInnerTipFeederTrunk(rawNodes, edges, sign, isoXScale, isoYScale, lut) {
  const tipSpecs = [
    // 6 Converged inner-tip root origins (strictly u <= 0.06, 6 * 4 = 24 route capacity)
    { u: 0.038, v: 0.40 },
    { u: 0.040, v: 0.0 },
    { u: 0.042, v: -0.40 },
    { u: 0.054, v: 0.58 },
    { u: 0.056, v: 0.0 },
    { u: 0.058, v: -0.58 },
    // 7 Transitional inner-funnel relay knots bridging across upper, mid, and lower lanes (7 * 4 = 28 capacity)
    { u: 0.073, v: 0.70 },
    { u: 0.075, v: 0.40 },
    { u: 0.077, v: 0.16 },
    { u: 0.076, v: 0.0 },
    { u: 0.078, v: -0.16 },
    { u: 0.075, v: -0.40 },
    { u: 0.073, v: -0.70 },
  ]

  const baseNodeCount = rawNodes.length
  const feederIndices = []
  for (let s = 0; s < tipSpecs.length; s++) {
    const spec = tipSpecs[s]
    const bLoc = lut.getFunnelBounds(spec.u)
    const R_u = Math.max(1e-5, 0.5 * bLoc.funnelHeight)
    const vClamped = MathUtils.clamp(spec.v, -0.78, 0.78)
    const y0 = vClamped * R_u
    const z0 = 0.0
    const x = sign * 10.0 * spec.u
    const y = bLoc.funnelCenterY + y0
    const z = bLoc.funnelCenterZ + z0
    const isoX = x * isoXScale
    const isoY = y * isoYScale
    const isoZ = z0 * isoYScale
    const id = rawNodes.length
    rawNodes.push({
      idx: id,
      pos: { x, y, z },
      y0,
      z0,
      R_u,
      isoX,
      isoY,
      isoZ,
      isoPos: { x: isoX, y: isoY },
      u: spec.u,
      hu: Math.max(0.002, bLoc.funnelHeight),
      v_funnel: vClamped,
      w_depth: 0.0,
      r_norm: Math.abs(vClamped),
      isWeb: true,
      connectedCount: 0,
      layer: 0.0,
      depthTier: 'mid',
      tier: 0,
      maxDeg: 8,
      alpha: 0.28,
      lineAlpha: 0.13,
      hubAccent: 0.0,
      size: 2.1,
      twinklePhase: s * 0.7,
      relativeCoord: [spec.u, vClamped, 0.0, Math.abs(vClamped)],
      isInnerTrunk: true,
      driftParams: [s * 0.8, s * 1.1, 1.0, 0.8],
    })
    feederIndices.push(id)
  }

  const extraEdges = []
  const edgeKeys = new Set()
  for (let k = 0; k < edges.length; k++) {
    const a = edges.i[k]
    const b = edges.j[k]
    edgeKeys.add(a < b ? `${a}:${b}` : `${b}:${a}`)
  }

  function pushTrunkEdge(i, j) {
    if (i === j) return false
    const key = i < j ? `${i}:${j}` : `${j}:${i}`
    if (edgeKeys.has(key)) return false
    const a = rawNodes[i]
    const b = rawNodes[j]
    if (a.connectedCount >= MAX_WEB_DEGREE || b.connectedCount >= MAX_WEB_DEGREE) return false
    if (!segmentInsideFunnel(a, b, lut, 0.001)) return false
    edgeKeys.add(key)
    extraEdges.push({ i, j })
    a.connectedCount++
    b.connectedCount++
    return true
  }

  // Stage 1: Connect u ~ 0.04 origins -> u ~ 0.056 origins and directly to u ~ 0.075 relay knots
  // so 0..2 never bottleneck on 3..5's 4-route node cap.
  pushTrunkEdge(feederIndices[0], feederIndices[3])
  pushTrunkEdge(feederIndices[0], feederIndices[4])
  pushTrunkEdge(feederIndices[0], feederIndices[6])
  pushTrunkEdge(feederIndices[0], feederIndices[7])
  pushTrunkEdge(feederIndices[1], feederIndices[4])
  pushTrunkEdge(feederIndices[1], feederIndices[8])
  pushTrunkEdge(feederIndices[1], feederIndices[9])
  pushTrunkEdge(feederIndices[1], feederIndices[10])
  pushTrunkEdge(feederIndices[2], feederIndices[4])
  pushTrunkEdge(feederIndices[2], feederIndices[5])
  pushTrunkEdge(feederIndices[2], feederIndices[11])
  pushTrunkEdge(feederIndices[2], feederIndices[12])

  // Stage 2: Connect u ~ 0.056 origins -> u ~ 0.075 relay knots
  pushTrunkEdge(feederIndices[3], feederIndices[6])
  pushTrunkEdge(feederIndices[3], feederIndices[7])
  pushTrunkEdge(feederIndices[3], feederIndices[8])
  pushTrunkEdge(feederIndices[4], feederIndices[7])
  pushTrunkEdge(feederIndices[4], feederIndices[8])
  pushTrunkEdge(feederIndices[4], feederIndices[9])
  pushTrunkEdge(feederIndices[4], feederIndices[10])
  pushTrunkEdge(feederIndices[4], feederIndices[11])
  pushTrunkEdge(feederIndices[5], feederIndices[10])
  pushTrunkEdge(feederIndices[5], feederIndices[11])
  pushTrunkEdge(feederIndices[5], feederIndices[12])

  // Repair sparse feeder knots before the relay fan-out fills their neighbors.
  for (const i of feederIndices) {
    const a = rawNodes[i]
    if (a.connectedCount >= 2) continue
    const distance = (j) => Math.hypot(a.isoX - rawNodes[j].isoX, a.isoY - rawNodes[j].isoY, a.isoZ - rawNodes[j].isoZ)
    const candidates = feederIndices.slice().sort((j, k) => distance(j) - distance(k))
    for (const j of candidates) {
      if (a.connectedCount >= 2) break
      pushTrunkEdge(i, j)
    }
  }

  // Stage 3: Ensure every web node in the narrow inner neck (u in [0.08, 0.40]) has >= 2 distinct forward
  // links so routes never dead-end or choke through 3-4 bottleneck nodes before fanning into the wide pocket.
  const neckNodes = []
  const neckOutDeg = new Int32Array(baseNodeCount)
  const neckInDeg = new Int32Array(baseNodeCount)
  for (let k = 0; k < edges.length; k++) {
    const a = edges.i[k]
    const b = edges.j[k]
    if (a < baseNodeCount && b < baseNodeCount) {
      if (rawNodes[b].u > rawNodes[a].u + 0.001) {
        neckOutDeg[a]++
        neckInDeg[b]++
      } else if (rawNodes[a].u > rawNodes[b].u + 0.001) {
        neckOutDeg[b]++
        neckInDeg[a]++
      }
    }
  }
  for (let i = 0; i < baseNodeCount; i++) {
    const n = rawNodes[i]
    if (n.isWeb && n.connectedCount > 0 && n.u >= 0.082 && n.u <= 0.40) {
      neckNodes.push(n)
    }
  }
  neckNodes.sort((a, b) => a.u - b.u)
  const neckEdgeLimit = 0.66
  for (let i = 0; i < neckNodes.length; i++) {
    const src = neckNodes[i]
    if (neckOutDeg[src.idx] >= 2) continue
    const cands = []
    for (let j = i + 1; j < neckNodes.length; j++) {
      const dst = neckNodes[j]
      const du = dst.u - src.u
      if (du <= 0.006 || du > 0.11) continue
      const d = Math.hypot(dst.isoX - src.isoX, dst.isoY - src.isoY, dst.isoZ - src.isoZ)
      if (d > neckEdgeLimit) continue
      cands.push({ idx: dst.idx, score: d + 0.28 * Math.abs(dst.v_funnel - src.v_funnel) + 0.30 * neckInDeg[dst.idx] })
    }
    cands.sort((a, b) => a.score - b.score)
    for (let c = 0; c < cands.length && neckOutDeg[src.idx] < 2; c++) {
      const dstIdx = cands[c].idx
      if (pushTrunkEdge(src.idx, dstIdx)) {
        neckOutDeg[src.idx]++
        neckInDeg[dstIdx]++
      }
    }
  }

  // Stage 4: Distribute u ~ 0.075 relay knots across distinct early constellation web nodes (u in [0.082, 0.22])
  const earlyMaxU = 0.22
  const earlyTargets = []
  for (let i = 0; i < baseNodeCount; i++) {
    const n = rawNodes[i]
    if (n.isWeb && n.connectedCount > 0 && neckOutDeg[i] > 0 && n.u >= 0.082 && n.u <= earlyMaxU) {
      earlyTargets.push(n)
    }
  }
  const targetFanIn = new Int32Array(baseNodeCount)
  const relayEdgeLimit = Math.min(0.88 * isoXScale, 0.98)

  for (let f = 6; f < feederIndices.length; f++) {
    const src = rawNodes[feederIndices[f]]
    const candidates = []
    for (let t = 0; t < earlyTargets.length; t++) {
      const dst = earlyTargets[t]
      if (dst.u <= src.u + 0.008) continue
      const d = Math.hypot(dst.isoX - src.isoX, dst.isoY - src.isoY, dst.isoZ - src.isoZ)
      if (d > relayEdgeLimit) continue
      const dv = Math.abs(dst.v_funnel - src.v_funnel)
      candidates.push({ idx: dst.idx, d, dv })
    }
    let linked = 0
    for (let pass = 0; pass < 2 && linked < 5; pass++) {
      candidates.sort((a, b) => {
        const sA = a.d + 0.45 * a.dv + targetFanIn[a.idx] * 1.15
        const sB = b.d + 0.45 * b.dv + targetFanIn[b.idx] * 1.15
        return sA - sB
      })
      for (let c = 0; c < candidates.length && linked < 5; c++) {
        const dstIdx = candidates[c].idx
        if (pass === 0 && targetFanIn[dstIdx] > 0) continue
        if (pushTrunkEdge(src.idx, dstIdx)) {
          targetFanIn[dstIdx]++
          linked++
        }
      }
    }
  }

  if (extraEdges.length === 0) return edges

  const totalEdges = edges.length + extraEdges.length
  const capacity = totalEdges + Math.floor(FACET_EDGE_BUDGET * totalEdges)
  const nextI = new Int32Array(capacity)
  const nextJ = new Int32Array(capacity)
  const nextFallback = new Uint8Array(capacity)
  nextI.set(edges.i.subarray(0, edges.length))
  nextJ.set(edges.j.subarray(0, edges.length))
  nextFallback.set(edges.fallback.subarray(0, edges.length))
  for (let k = 0; k < extraEdges.length; k++) {
    nextI[edges.length + k] = extraEdges[k].i
    nextJ[edges.length + k] = extraEdges[k].j
    nextFallback[edges.length + k] = 0
  }
  return {
    length: totalEdges,
    i: nextI,
    j: nextJ,
    fallback: nextFallback,
  }
}

const SIGNAL_ROUTES_PER_WING = 48
export const MIN_NEURAL_LAYOUT_SCALE = 0.68
const WANDER_SCALE_MIN = 0.35
// Limit wander toward nearby projected nodes, leaving room for both nodes to move.
const WANDER_COLLIDE_K = 1.9
// Sky-like depth strength, 0 (flat) to 1 (strong). Near-side stars are brighter, bigger and whiter and far-side
// stars faint, small and cool (see the point shader); here it also makes far stars wander less (parallax).
export const NEURAL_DEPTH_CONTRAST = 0.35

/**
 * Per-node wander scale for the animated web. A node in a sparse area anchors that area, so it stays
 * close to home; nodes with plenty of neighbours roam freely. Measured on the projected (screen-plane)
 * layout as the distance to the 3rd-nearest visible web node, relative to this wing's own spread.
 */
function computeWanderScales(rawNodes, wanderProjection, math) {
  const scales = new Float32Array(rawNodes.length).fill(1)
  const web = rawNodes.filter(n => n.isWeb && n.connectedCount > 0)
  if (web.length < 8) return scales
  const grid = new IsotropicGrid2D(0.25)
  for (const n of web) grid.insert(n.isoX, n.isoY, n.idx)
  const third = new Float32Array(rawNodes.length)
  for (const n of rawNodes) {
    let d3 = Infinity
    for (const radius of [0.25, 0.5, 1.0, 2.0]) {
      const count = grid.queryRadius(n.isoX, n.isoY, radius, rawNodes)
      const dists = []
      for (let q = 0; q < count; q++) {
        if (grid.queryIds[q] !== n.idx) dists.push(grid.queryDistances[q])
      }
      if (dists.length >= 3) {
        dists.sort((a, b) => a - b)
        d3 = dists[2]
        break
      }
    }
    third[n.idx] = d3
  }
  const spread = web.map(n => third[n.idx]).filter(Number.isFinite).sort((a, b) => a - b)
  const lo = spread[Math.floor(spread.length * 0.5)]
  const hi = spread[Math.floor(spread.length * 0.95)]
  for (const n of rawNodes) {
    const d3 = third[n.idx]
    const t = Number.isFinite(d3) ? MathUtils.smoothstep(d3, lo, Math.max(hi, lo + 1e-4)) : 1
    scales[n.idx] = 1 - (1 - WANDER_SCALE_MIN) * t
  }

  // Collision guard, wall calm and depth parallax. All baked from rest data, so a star, both ends of its
  // edges and any signal on them agree exactly.
  // Neighbours that matter are the connected stars and junctions; the faint dust sits close to everything.
  const visible = rawNodes.filter(n => !n.isWeb || n.connectedCount > 0)
  const projectedPoint = new math.Vector3()
  const collisionCoords = wanderProjection ? rawNodes.map(n => {
    projectedPoint.copy(n.pos).applyMatrix4(wanderProjection)
    return { isoX: projectedPoint.x, isoY: projectedPoint.y }
  }) : rawNodes
  const structureGrid = new IsotropicGrid2D(0.3)
  const wanderPriority = new Float32Array(rawNodes.length)
  for (const n of web) {
    const { isoX, isoY } = collisionCoords[n.idx]
    structureGrid.insert(isoX, isoY, n.idx)
    const outerPocket = MathUtils.smoothstep(n.u, 0.36, 0.62)
      * (1 - MathUtils.smoothstep(n.u, 0.83, 0.95))
    const foreground = MathUtils.smoothstep(n.w_depth, -0.25, 0.72)
    wanderPriority[n.idx] = outerPocket * foreground
  }
  for (const n of visible) {
    const { isoX, isoY } = collisionCoords[n.idx]
    const priority = wanderPriority[n.idx]
    let nearest = 0.6
    let travelLimit = 1
    const count = structureGrid.queryRadius(isoX, isoY, 0.6, collisionCoords)
    for (let q = 0; q < count; q++) {
      const peer = structureGrid.queryIds[q]
      if (peer === n.idx) continue
      const distance = structureGrid.queryDistances[q]
      const room = MathUtils.smoothstep(distance, 0.045, 0.15)
      // Each pair shares the same total allowance, with more assigned to foreground nodes in open pockets.
      const share = 1 + 0.78 * room * (priority - wanderPriority[peer])
      travelLimit = Math.min(travelLimit, WANDER_COLLIDE_K * distance * share)
      nearest = Math.min(nearest, distance)
    }
    const room = MathUtils.smoothstep(nearest, 0.045, 0.15)
    const preferredScale = MathUtils.lerp(scales[n.idx], 1, room * priority)
    const wall = 1 - 0.45 * MathUtils.smoothstep(Math.abs(n.v_funnel), 0.80, 0.97)
    const depth = 1 - 0.6 * NEURAL_DEPTH_CONTRAST * (1 - 0.5 * (n.w_depth + 1))
    scales[n.idx] = Math.min(preferredScale, travelLimit) * wall * depth
  }

  // Phase groups 120 degrees apart, chosen so each node's on-screen neighbourhood holds all three. Their
  // wander vectors then cancel locally: one node leaves a patch while its neighbours move in, so the moving
  // web keeps its density instead of opening holes, yet neighbours still head in different directions.
  const group = new Int8Array(rawNodes.length).fill(-1)
  const order = rawNodes.map(n => n.idx).sort((a, b) => rawNodes[a].isoX - rawNodes[b].isoX || rawNodes[a].isoY - rawNodes[b].isoY)
  const neighbourR = Math.max(0.08, spread[Math.floor(spread.length * 0.5)] * 1.15)
  for (const idx of order) {
    const n = rawNodes[idx]
    const count = grid.queryRadius(n.isoX, n.isoY, neighbourR, rawNodes)
    let re = 0
    let im = 0
    for (let q = 0; q < count; q++) {
      const g = group[grid.queryIds[q]]
      if (g < 0 || grid.queryIds[q] === idx) continue
      re += Math.cos(g * 2.0943951)
      im += Math.sin(g * 2.0943951)
    }
    let best = 0
    let bestMag = Infinity
    for (let g = 0; g < 3; g++) {
      const mag = Math.hypot(re + Math.cos(g * 2.0943951), im + Math.sin(g * 2.0943951))
      if (mag < bestMag - 1e-6) {
        bestMag = mag
        best = g
      }
    }
    group[idx] = best
  }
  for (const n of rawNodes) scales[n.idx] += 2 * group[n.idx]
  return scales
}
const SIGNAL_SPEED_ISO = 0.75
const SIGNAL_TRAVEL_RATE = 0.8
const SIGNAL_MIN_HOPS = 4
const SIGNAL_RIPPLE_SPEED_ISO = 1.1
const SIGNAL_BRANCH_DELAY = 0.10
// How strongly a signal prefers links that lead away from the globe, matching the ribbons' direction of travel.
const SIGNAL_OUTWARD_BIAS = 2.4
const SIGNAL_FORK_OUTWARD_BIAS = 0.9
const SIGNAL_FORK_REGIONS = [0.32, 0.54, 0.73]
const SIGNAL_WAVE_SAMPLES = Array.from({ length: 24 }, (_, i) => {
  const phase = i * 2 * Math.PI / 24
  return [Math.cos(phase), Math.sin(phase)]
})

function sampleSignalViewport(rawNodes, wanderScale, viewport, math) {
  if (!viewport) return null
  const { projection, width, height, wanderPx } = viewport
  const projected = new math.Vector3()
  return rawNodes.map((node, index) => {
    projected.copy(node.pos).applyMatrix4(projection)
    const halfW = width * 0.5
    const halfH = height * 0.5
    const x = projected.x * halfW
    const y = projected.y * halfH
    // The orbit moves in the screen plane. Leave room for the moving head and hub halo.
    const margin = 5 + 1.03 * wanderPx * (wanderScale[index] % 2)
    const visible = Math.abs(x) <= halfW - margin && Math.abs(y) <= halfH - margin && Math.abs(projected.z) <= 1
    return { x, y, visible }
  })
}

function createSignalCoverageCheck(rawNodes, waveCache, fillFourWaves, edgeCount) {
  const samples = new Map()
  const edgeVisibility = new Int8Array(edgeCount)
  const phaseCount = SIGNAL_WAVE_SAMPLES.length
  const nodeSamples = index => {
    if (samples.has(index)) return samples.get(index)
    const offset = cachePocketWaves(waveCache, index, Math.fround(rawNodes[index].relativeCoord[0]), fillFourWaves)
    const waves = new Float32Array(phaseCount * 4)
    for (let p = 0; p < phaseCount; p++) {
      const [cos, sin] = SIGNAL_WAVE_SAMPLES[p]
      for (let strand = 0; strand < 4; strand++) {
        const j = offset + strand
        waves[p * 4 + strand] = waveCache.data[j] + waveCache.data[j + 4] * cos + waveCache.data[j + 8] * sin
      }
    }
    samples.set(index, waves)
    return waves
  }

  return (edge, from, to) => {
    if (edgeVisibility[edge] !== 0) return edgeVisibility[edge] > 0
    const a = nodeSamples(from)
    const b = nodeSamples(to)
    let clearPhases = 0
    for (let p = 0; p < phaseCount; p++) {
      let clear = true
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const y = MathUtils.lerp(rawNodes[from].pos.y, rawNodes[to].pos.y, t)
        let lo = Infinity
        let hi = -Infinity
        for (let strand = 0; strand < 4; strand++) {
          const j = p * 4 + strand
          const strandY = MathUtils.lerp(a[j], b[j], t)
          lo = Math.min(lo, strandY)
          hi = Math.max(hi, strandY)
        }
        if (y <= lo || y >= hi) {
          clear = false
          break
        }
      }
      if (clear) clearPhases++
    }
    // Wave timing is independent of the neural clock, so check the edge across the cycle.
    const visible = clearPhases >= 21
    edgeVisibility[edge] = visible ? 1 : -1
    return visible
  }
}

// Balance visible travel time across the wing and within each quarter of the loop.
function spreadBackgroundRoutes(routes, featuredHops, positions, starts, usedEdges, cycleSeconds, walkVisible, random) {
  if (starts.length === 0) return
  const columns = 4
  const rows = 3
  const quarters = 4
  const regions = new Int8Array(positions.length).fill(-1)
  const visible = positions.filter(point => point?.visible)
  const minX = Math.min(...visible.map(point => point.x))
  const maxX = Math.max(...visible.map(point => point.x))
  const minY = Math.min(...visible.map(point => point.y))
  const maxY = Math.max(...visible.map(point => point.y))
  for (const [index, point] of positions.entries()) {
    if (!point?.visible) continue
    const column = Math.min(columns - 1, Math.floor(columns * (point.x - minX) / Math.max(maxX - minX, 1e-4)))
    const row = Math.min(rows - 1, Math.floor(rows * (point.y - minY) / Math.max(maxY - minY, 1e-4)))
    regions[index] = row * columns + column
  }
  const exposure = new Float64Array(columns * rows)
  const recentExposure = new Float64Array(columns * rows * quarters)
  const nodeExposure = new Float64Array(positions.length)

  const hopVisits = (hop, time, visits) => {
    const duration = hop.dur * 0.5
    const add = (node, at) => {
      const region = regions[node]
      if (region < 0) return
      const quarter = Math.floor(quarters * (at % cycleSeconds) / cycleSeconds)
      visits.push({ node, region, quarter: region * quarters + quarter, duration })
    }
    add(hop.from, time + duration * 0.5)
    add(hop.to, time + duration * 1.5)
  }
  const routeVisits = (path, start) => {
    const visits = []
    let time = start
    for (const hop of path) {
      time += hop.hold
      hopVisits(hop, time, visits)
      time += hop.dur
    }
    return visits
  }
  const record = ({ node, region, quarter, duration }, amount) => {
    exposure[region] += amount * duration
    recentExposure[quarter] += amount * duration
    nodeExposure[node] += amount * duration
  }
  const score = visits => {
    let total = 0
    for (const visit of visits) {
      const { node, region, quarter, duration } = visit
      total += 5 * Math.log1p(duration / (5 + exposure[region]))
        + 0.9 * Math.log1p(duration / (1.5 + recentExposure[quarter]))
        + 0.24 * Math.log1p(duration / (0.6 + nodeExposure[node]))
      record(visit, 1)
    }
    for (const visit of visits) record(visit, -1)
    return total
  }
  const featuredVisits = []
  for (const hop of featuredHops) hopVisits(hop, hop.t0, featuredVisits)
  for (const visit of featuredVisits) record(visit, 1)
  const originalVisits = routes.map(({ path, start }) => routeVisits(path, start))
  for (const visits of originalVisits) {
    for (const visit of visits) record(visit, 1)
  }

  for (const [index, route] of routes.entries()) {
    const before = originalVisits[index]
    for (const visit of before) record(visit, -1)
    for (const hop of route.path) usedEdges[hop.k] = 0
    let bestPath = route.path
    let bestVisits = before
    let bestScore = score(before)
    const duration = route.path.reduce((total, hop) => total + hop.dur, 0)
    const visibleDuration = before.reduce((total, visit) => total + visit.duration, 0)

    // Replace only a mostly visible route. Its launch slot, hop count and travel time stay fixed.
    if (visibleDuration >= 0.90 * duration) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const origin = starts[Math.floor(random() * starts.length)]
        const candidate = walkVisible(origin, route.path.length, route.speed)
        if (candidate.length !== route.path.length) continue
        const motionScale = duration / candidate.reduce((total, hop) => total + hop.dur, 0)
        if (motionScale < 0.78 || motionScale > 1.28) continue
        const path = candidate.map(hop => ({ ...hop, dur: hop.dur * motionScale }))
        const visits = routeVisits(path, route.start)
        const nextScore = score(visits)
        if (nextScore <= bestScore + 0.05) continue
        bestPath = path
        bestVisits = visits
        bestScore = nextScore
      }
    }
    route.path = bestPath
    for (const visit of bestVisits) record(visit, 1)
    for (const hop of bestPath) usedEdges[hop.k] = 1
  }
}

/**
 * Plans the travelling signals on an isolated PRNG stream so the node, edge and haze layout is untouched.
 * - Reserve the featured forks first so their incoming and outgoing pulses can use distinct connections.
 * - Fill the remaining launch slots with quieter random walks, keeping one scheduled hop per connection.
 */
function buildSignalRoutes(rawNodes, edges, validEdgeIndices, validEdgeCount, sign, cycleSeconds, screenNodes, isClearEdge) {
  const prng = createPrng(sign < 0 ? 357913 : 386093)
  const neighbors = new Map()
  for (let k = 0; k < validEdgeCount; k++) {
    const e = validEdgeIndices[k]
    const a = edges.i[e]
    const b = edges.j[e]
    if (!neighbors.has(a)) neighbors.set(a, [])
    if (!neighbors.has(b)) neighbors.set(b, [])
    const bridge = edges.bridge[e] === 1
    neighbors.get(a).push({ k, other: b, bridge })
    neighbors.get(b).push({ k, other: a, bridge })
  }

  // Favour Tier-1/2 stars as origins so routes begin where the web is most legible.
  const starts = []
  for (const idx of neighbors.keys()) {
    const n = rawNodes[idx]
    if (n.u < 0.15 || n.u > 0.88) continue
    starts.push(idx)
    if (n.tier >= 1) starts.push(idx, idx)
  }

  const edgeHop = new Int32Array(validEdgeCount).fill(-1)
  const usedEdges = new Uint8Array(validEdgeCount)
  const hops = []
  const primary = new Map()
  const ripples = new Map()
  const addTo = (map, idx, t, cap) => {
    const list = map.get(idx) || []
    if (list.length >= cap) return false
    list.push(t)
    map.set(idx, list)
    return true
  }
  const stepWeight = (idx) => (rawNodes[idx].w_depth > 0 ? 2 : 1)
  const hubRank = (idx) => (rawNodes[idx].tier >= 2 ? 2 : rawNodes[idx].tier >= 1 ? 1 : 0)
  const isoLen = (a, b) => Math.hypot(a.isoX - b.isoX, a.isoY - b.isoY, a.isoZ - b.isoZ)
  // 1 points straight away from the globe, -1 straight back toward it.
  const outwardness = (from, to) => sign * (rawNodes[to].isoX - rawNodes[from].isoX) / Math.max(isoLen(rawNodes[from], rawNodes[to]), 1e-4)
  // Signals follow the waves outward and favour the long bridges between hubs.
  const optionWeight = (from, o) => stepWeight(o.other) * (o.bridge ? 3 : 1) * Math.exp(SIGNAL_OUTWARD_BIAS * outwardness(from, o.other))
  const inRouteRange = (idx) => rawNodes[idx].u >= 0.10 && rawNodes[idx].u <= 0.90
  const visibleInViewport = idx => screenNodes === null || screenNodes[idx].visible
  const featureEligible = idx => inRouteRange(idx) && visibleInViewport(idx)
  const exitAngle = (from, to) => screenNodes
    ? Math.atan2(screenNodes[to].y - screenNodes[from].y, screenNodes[to].x - screenNodes[from].x)
    : Math.atan2(rawNodes[to].isoY - rawNodes[from].isoY, rawNodes[to].isoX - rawNodes[from].isoX)
  const separationFrom = (angle, exitAngles) => exitAngles.reduce((gap, other) => Math.min(gap, 1 - Math.cos(angle - other)), 1)
  const travelTime = (from, to, speed) => Math.max(0.12, isoLen(rawNodes[from], rawNodes[to]) / (SIGNAL_SPEED_ISO * speed)) / SIGNAL_TRAVEL_RATE

  // Find distinct bright destinations. Score the first turn so outgoing pulses visibly fan apart.
  // heading is 1 for exits, which should lead outward, and -1 for the approach, which is searched backwards.
  // Values nearer 0 relax that preference.
  const forkEdges = new Set()
  const findHubPath = (fork, reserved, exitAngles, minHops, heading) => {
    const seen = new Set(reserved)
    seen.add(fork)
    const queue = [{ node: fork, path: [], angle: 0, separation: 1 }]
    let best
    for (let i = 0; i < queue.length; i++) {
      const { node, path, angle, separation } = queue[i]
      const rank = hubRank(node)
      if (path.length >= minHops && rank > 0) {
        const score = 0.55 * rank + 0.30 * rawNodes[node].w_depth + 0.95 * separation - 0.15 * Math.abs(path.length - 3)
          + SIGNAL_FORK_OUTWARD_BIAS * heading * outwardness(fork, node)
        if (!best || score > best.score) best = { path, angle, score }
      }
      if (path.length === 5) continue
      for (const { k, other } of neighbors.get(node)) {
        if (forkEdges.has(k) || seen.has(other) || !featureEligible(other) || !isClearEdge(k, node, other)) continue
        const firstAngle = path.length > 0 ? angle : exitAngle(fork, other)
        const firstSeparation = path.length > 0 ? separation : separationFrom(firstAngle, exitAngles)
        // Reject an overlapping exit before it can mark a destination visited for a different exit.
        if (firstSeparation < 0.14) continue
        seen.add(other)
        queue.push({ node: other, path: [...path, { k, from: node, to: other }], angle: firstAngle, separation: firstSeparation })
      }
    }
    return best
  }

  const buildFork = (fork, exitCount, minHops, heading) => {
    const approach = findHubPath(fork, new Set(), [], minHops, -heading)
    if (!approach) return
    const reserved = new Set(approach.path.map(hop => hop.to))
    const angles = [approach.angle]
    const exits = []
    for (let i = 0; i < exitCount; i++) {
      const exit = findHubPath(fork, reserved, angles, minHops, heading)
      if (!exit) break
      for (const hop of exit.path) reserved.add(hop.to)
      angles.push(exit.angle)
      exits.push(exit.path)
    }
    if (exits.length >= 2) {
      const inbound = approach.path.slice().reverse().map(({ k, from, to }) => ({ k, from: to, to: from }))
      return { fork, inbound, exits }
    }
  }

  // Random walk from a node over unused edges; nothing is committed until the caller accepts the path.
  const walk = (from, targetHops, speed, maxSpan, visibleOnly = false) => {
    const visited = new Set([from])
    const path = []
    let total = 0
    let cur = from
    while (path.length < targetHops) {
      const options = (neighbors.get(cur) || []).filter((o) => {
        return usedEdges[o.k] === 0 && !visited.has(o.other) && inRouteRange(o.other)
          && (!visibleOnly || (visibleInViewport(o.other) && isClearEdge(o.k, cur, o.other)))
      })
      if (options.length === 0) break
      let weightSum = 0
      for (const o of options) weightSum += optionWeight(cur, o)
      let draw = prng() * weightSum
      let pick = options[options.length - 1]
      for (const o of options) {
        draw -= optionWeight(cur, o)
        if (draw <= 0) {
          pick = o
          break
        }
      }
      const dur = travelTime(cur, pick.other, speed)
      const hold = path.length > 0 && hubRank(cur) === 2 ? SIGNAL_FLASH_ATTACK_SECONDS : 0
      if (total + hold + dur > maxSpan) break
      path.push({ k: pick.k, from: cur, to: pick.other, dur, hold })
      total += hold + dur
      visited.add(pick.other)
      cur = pick.other
    }
    return path
  }

  // Commits a path as hops starting at `startTime`, with a brighter flash at featured destinations.
  const commit = (path, startTime, style, { isChild = false, featured = false } = {}) => {
    let t = startTime
    let flashed = false
    for (let h = 0; h < path.length; h++) {
      const hop = path[h]
      const hold = flashed ? hop.hold : 0
      t += hold
      const t0 = t % cycleSeconds
      if (h === 0 && !isChild) addTo(primary, hop.from, t0, 4)
      t += hop.dur
      const nextHop = path[h + 1]
      const flashOffset = featured && !nextHop ? SIGNAL_FEATURE_FLASH_OFFSET : 0
      flashed = addTo(primary, hop.to, t % cycleSeconds + flashOffset, 4)
      const handoff = flashed && nextHop?.hold > 0
      const hubFade = Math.min(0.24, 0.075 / hop.dur)
      const fadeIn = h === 0 ? (isChild ? 0.18 : 0.35) : (hold > 0 ? hubFade : 0)
      const endFade = featured ? hubFade : 0.35
      const fadeOut = nextHop ? (handoff ? hubFade : 0) : endFade
      const heat = Math.max(0.15, style.heat - 0.07 * h)
      edgeHop[hop.k] = hops.length
      usedEdges[hop.k] = 1
      hops.push({
        ...hop,
        t0,
        fadeIn,
        fadeOut,
        brightness: style.brightness,
        size: style.size,
        heat,
      })
    }
    return t
  }

  let children = 0
  const forkCandidates = [...neighbors.keys()].filter(idx => hubRank(idx) > 0 && featureEligible(idx) && neighbors.get(idx).length >= 3)
  const slot = cycleSeconds / SIGNAL_FORK_REGIONS.length
  const timedPath = (path, speed) => path.map(hop => ({ ...hop, dur: travelTime(hop.from, hop.to, speed), hold: 0 }))
  const planForks = heading => {
    forkEdges.clear()
    const selectedForks = new Set()
    const plans = []
    for (const [i, region] of SIGNAL_FORK_REGIONS.entries()) {
      const targetExits = i === 1 ? 3 : 2
      const candidates = forkCandidates.filter(idx => !selectedForks.has(idx)).sort((a, b) => {
        const score = idx => Math.abs(rawNodes[idx].u - region) - 0.12 * rawNodes[idx].w_depth - 0.10 * hubRank(idx)
        return score(a) - score(b)
      })
      let plan
      for (const idx of candidates) {
        if (hubRank(idx) !== 2) continue
        const fork = buildFork(idx, targetExits, 2, heading)
        if (!fork) continue
        plan ??= fork
        if (fork.exits.length === targetExits) {
          plan = fork
          break
        }
      }
      // Narrow wings can still show a clear split between closer bright nodes.
      if (!plan) {
        for (const idx of candidates) {
          plan = buildFork(idx, 2, 1, heading)
          if (plan) break
        }
      }
      if (!plan) continue
      selectedForks.add(plan.fork)
      for (const path of [plan.inbound, ...plan.exits]) {
        for (const hop of path) forkEdges.add(hop.k)
      }
      plans.push({ i, plan })
    }
    return plans
  }
  // Forks compete for links. Ease the outward preference only when it would cost one of them.
  let forkPlans = []
  for (const heading of [1, 0.5, 0]) {
    const plans = planForks(heading)
    if (plans.length > forkPlans.length) forkPlans = plans
    if (forkPlans.length === SIGNAL_FORK_REGIONS.length) break
  }
  for (const { i, plan } of forkPlans) {
    const inbound = timedPath(plan.inbound, 1.02)
    const approachTime = inbound.reduce((span, hop) => span + hop.dur, 0)
    // Offset the wings by half a slot so their featured forks take turns.
    const arrivingAt = (i + (sign < 0 ? 0.30 : 0.80)) * slot
    const launchesAt = MathUtils.euclideanModulo(arrivingAt - approachTime, cycleSeconds)
    const splitAt = commit(inbound, launchesAt, { heat: 1.0, brightness: 1.34, size: 7.5 }, { featured: true })
    for (const [branch, path] of plan.exits.entries()) {
      const departAt = splitAt + SIGNAL_FLASH_ATTACK_SECONDS + branch * SIGNAL_BRANCH_DELAY
      const exit = timedPath(path, 0.98 + 0.08 * branch)
      const style = { heat: 0.95 - 0.10 * branch, brightness: 1.25 - 0.08 * branch, size: 7.0 - 0.4 * branch }
      commit(exit, departAt, style, { isChild: true, featured: true })
      children++
    }
  }

  const backgroundBudget = SIGNAL_ROUTES_PER_WING - forkPlans.length
  const backgroundRoutes = []
  for (let attempt = 0; attempt < SIGNAL_ROUTES_PER_WING * 6 && backgroundRoutes.length < backgroundBudget && starts.length; attempt++) {
    const origin = starts[Math.floor(prng() * starts.length)]
    const rank = hubRank(origin)
    const speed = 0.75 + 0.6 * prng()
    // Shorter paths leave gaps between signals even with longer travel times per hop.
    const path = walk(origin, 5 + Math.floor(prng() * 5), speed, 0.8 * cycleSeconds)
    if (path.length < SIGNAL_MIN_HOPS) continue

    const style = {
      heat: 0.58 + 0.11 * rank,
      brightness: 0.52 + 0.29 * prng() + 0.06 * rank,
      size: 3.8 + 1.6 * prng() + 0.28 * rank,
    }
    // Jittered, evenly spread launch slots keep a steady number of signals in flight; times wrap the cycle.
    const start = ((backgroundRoutes.length + 0.85 * prng()) / backgroundBudget) * cycleSeconds
    backgroundRoutes.push({ path, start, style, speed })
    for (const hop of path) usedEdges[hop.k] = 1
  }

  const positions = rawNodes.map((node, index) => {
    if (!neighbors.has(index) || !inRouteRange(index)) return null
    return screenNodes?.[index] ?? { x: node.isoX, y: node.isoY, visible: true }
  })
  const visibleStarts = starts.filter(visibleInViewport)
  const walkVisible = (origin, hopCount, speed) => walk(origin, hopCount, speed, 0.8 * cycleSeconds, true)
  spreadBackgroundRoutes(backgroundRoutes, hops, positions, visibleStarts, usedEdges, cycleSeconds, walkVisible, prng)
  for (const { path, start, style } of backgroundRoutes) commit(path, start, style)

  // Ripples: a struck star faintly lights its neighbours, delayed by distance.
  for (const hop of hops) {
    const arriveAt = (hop.t0 + hop.dur) % cycleSeconds
    for (const next of neighbors.get(hop.to) || []) {
      if (next.other === hop.from) continue
      const delay = isoLen(rawNodes[hop.to], rawNodes[next.other]) / SIGNAL_RIPPLE_SPEED_ISO
      addTo(ripples, next.other, SIGNAL_RIPPLE_OFFSET + ((arriveAt + delay) % cycleSeconds), 2)
    }
  }

  // Four slots per star: signal arrivals first, ripples fill the rest; -1 marks an unused slot.
  const nodeSlots = new Map()
  for (const idx of new Set([...primary.keys(), ...ripples.keys()])) {
    const slots = [...(primary.get(idx) || []), ...(ripples.get(idx) || [])].slice(0, 4)
    while (slots.length < 4) slots.push(-1)
    nodeSlots.set(idx, slots)
  }
  return { hops, edgeHop, nodeSlots, routes: forkPlans.length + backgroundRoutes.length, children }
}

/**
 * Generates the refined volumetric neural field BufferGeometries (linesGeo, pointsGeo, hazeGeo).
 * Area-proportional stratified sampling across full wave arches with organic hub clustering,
 * triangulated indexed spiderweb, and velvety localized interior pocket nebula.
 *
 * @param {'left' | 'right'} side
 * @param {number} [H=H_VAL]
 * @param {object} [config={}]
 * @returns {{ linesGeo: GeometryBuffers, pointsGeo: GeometryBuffers, hazeGeo: GeometryBuffers }}
 */
export function generateRefinedNeuralBuffers(math, side, H = H_VAL, config = {}, projectionAspect = 1.8 * (config.breadthMultiplier ?? 1), xScale = 1.0, ...rest) {
  const [wanderProjection, signalViewport] = typeof rest[0] === 'boolean' ? rest.slice(1) : rest
  const isLeft = side === 'left'
  const sign = isLeft ? -1 : 1
  const seed = isLeft ? 314159 : 271828
  const prng = createPrng(seed)
  const safeXScale = Math.max(MIN_NEURAL_LAYOUT_SCALE, Math.min(2.6, xScale || 1.0))
  const safeAspect = Math.max(0.5, Math.min(8.0, projectionAspect || 1.8))
  const isoYScale = safeAspect * safeXScale

  // 0. Precompute swept full-funnel LUT of ribbon bounds along u (shared across left/right when wave config matches)
  const lut = getCachedRibbonBoundsLUT(H, config)
  const baselineMaxIsoH = 2.8
  const maxEnvIsoH = lut.maxFunnelHeight * isoYScale
  const envScale = MathUtils.clamp(maxEnvIsoH / baselineMaxIsoH, 0.38, 1.30)

  // 1. Stratified organic constellation sampling + non-indexed synaptic spiderweb
  const { rawNodes, webGrid } = sampleStratifiedNodes(sign, safeXScale, isoYScale, lut, prng, envScale)
  const edges = connectNeuralNodes(rawNodes, webGrid, lut, safeXScale, isoYScale, envScale, sign)

  // Keep connected web nodes + background micro-dust sparkles
  const visibleNodes = rawNodes.filter(n => !n.isWeb || n.connectedCount > 0)

  // 2. Build Non-Indexed Lines BufferGeometry (Per-edge length/depth/dendrite hierarchy with locked drift params)
  const validEdgeIndices = new Int32Array(edges.length)
  let validEdgeCount = 0
  for (let eIdx = 0; eIdx < edges.length; eIdx++) {
    const iA = edges.i[eIdx]
    const iB = edges.j[eIdx]
    const nA = rawNodes[iA]
    const nB = rawNodes[iB]
    if (nA && nB && nA.isWeb && nB.isWeb && nA.connectedCount > 0 && nB.connectedCount > 0 && iA !== iB) {
      validEdgeIndices[validEdgeCount++] = eIdx
    }
  }
  const wanderScale = computeWanderScales(rawNodes, wanderProjection, math)
  const waveCache = {
    data: new Float64Array(rawNodes.length * 13),
    computed: new Uint8Array(rawNodes.length),
  }
  const fillFourWaves = createPocketWaveSampler(H, config)
  const screenNodes = sampleSignalViewport(rawNodes, wanderScale, signalViewport, math)
  const isClearEdge = createSignalCoverageCheck(rawNodes, waveCache, fillFourWaves, validEdgeCount)
  const signals = buildSignalRoutes(rawNodes, edges, validEdgeIndices, validEdgeCount, sign, SIGNAL_CYCLE_SECONDS, screenNodes, isClearEdge)
  const clusterOf = assignClusters(rawNodes)

  const lineVertCount = validEdgeCount * 2
  const linePositions = new Float32Array(lineVertCount * 3)
  const linePeerPositions = new Float32Array(lineVertCount * 3)
  const lineStyles = new Float32Array(lineVertCount * 4)
  const lineRelativeCoords = new Float32Array(lineVertCount * 4)
  // Signal hop per line vertex: [start, duration, travel coord of this end + 2 * brightness, 1 + heat]
  const lineDriftParams = new Float32Array(lineVertCount * 4)
  const lineCylMeta = new Float32Array(lineVertCount * 3)
  const lineNodeIds = new Int32Array(lineVertCount)

  for (let k = 0; k < validEdgeCount; k++) {
    const eIdx = validEdgeIndices[k]
    const nA = rawNodes[edges.i[eIdx]]
    const nB = rawNodes[edges.j[eIdx]]
    const isFallback = edges.fallback[eIdx] === 1

    const edgeIsoLen = Math.hypot(nA.isoX - nB.isoX, nA.isoY - nB.isoY, nA.isoZ - nB.isoZ)
    const isBridge = edges.bridge[eIdx] === 1
    // Bridges are long on purpose, so they skip the length fade; other edges are graded by cluster.
    const lenFactor = isBridge ? 0.95 : MathUtils.clamp(1.18 - edgeIsoLen / (0.68 * envScale), 0.44, 1.15)
    const clustered = CLUSTER_TOPOLOGY && clusterOf[nA.idx] >= 0
    const clusterGain = !clustered ? 1 : isBridge ? BRIDGE_GAIN : clusterOf[nA.idx] === clusterOf[nB.idx] ? CLUSTER_INTRA_GAIN : CLUSTER_INTER_GAIN
    // Dynamic 3D depth fading now runs per-fragment in NeuralLineShader via live vDepth01
    const depthWeight = 0.85

    const isHubA = nA.tier === 2
    const isHubB = nB.tier === 2
    const isMidA = nA.tier === 1
    const isMidB = nB.tier === 1

    let hubAccentA = 0.0
    let hubAccentB = 0.0
    let dendriteGainA = 0.72
    let dendriteGainB = 0.72

    if (isHubA || isHubB) {
      hubAccentA = isHubA ? (isHubB ? 0.58 : 0.78) : 0.14
      hubAccentB = isHubB ? (isHubA ? 0.58 : 0.78) : 0.14
      dendriteGainA = isHubA ? 1.36 : 0.98
      dendriteGainB = isHubB ? 1.36 : 0.98
    } else if (isMidA || isMidB) {
      hubAccentA = isMidA ? 0.12 : 0.0
      hubAccentB = isMidB ? 0.12 : 0.0
      dendriteGainA = 0.86
      dendriteGainB = 0.86
    }

    const fallbackScale = isFallback ? 0.82 : 1.0
    const alphaA = nA.lineAlpha * lenFactor * depthWeight * dendriteGainA * fallbackScale * clusterGain
    const alphaB = nB.lineAlpha * lenFactor * depthWeight * dendriteGainB * fallbackScale * clusterGain

    const vA = k * 2
    const vB = vA + 1

    lineNodeIds[vA] = nA.idx
    lineNodeIds[vB] = nB.idx

    linePositions[vA * 3] = nA.pos.x
    linePositions[vA * 3 + 1] = nA.pos.y
    linePositions[vA * 3 + 2] = nA.pos.z
    linePeerPositions[vA * 3] = nB.pos.x
    linePeerPositions[vA * 3 + 1] = nB.pos.y
    linePeerPositions[vA * 3 + 2] = nB.pos.z
    // Pack [alpha, hubAccent, peerY0, peerZ0] so lines stay strictly <= 15 vertex attributes
    lineStyles[vA * 4] = alphaA
    lineStyles[vA * 4 + 1] = hubAccentA
    lineStyles[vA * 4 + 2] = wanderScale[nB.idx]
    lineStyles[vA * 4 + 3] = nB.z0
    lineRelativeCoords[vA * 4] = nA.relativeCoord[0]
    lineRelativeCoords[vA * 4 + 1] = nA.relativeCoord[1]
    lineRelativeCoords[vA * 4 + 2] = nA.relativeCoord[2]
    lineRelativeCoords[vA * 4 + 3] = wanderScale[nA.idx]
    const hopIdx = signals.edgeHop[k]
    if (hopIdx >= 0) {
      const hop = signals.hops[hopIdx]
      const travelsAB = hop.from === nA.idx
      // [start, duration, travel coord (0|1) + 2 * brightness in tenths, 1 + heat]
      lineDriftParams[vA * 4] = hop.t0
      lineDriftParams[vA * 4 + 1] = hop.dur
      lineDriftParams[vA * 4 + 2] = (travelsAB ? 0 : 1) + 2 * Math.round(hop.brightness * 10)
      lineDriftParams[vA * 4 + 3] = 1 + hop.heat
      lineDriftParams[vB * 4] = hop.t0
      lineDriftParams[vB * 4 + 1] = hop.dur
      lineDriftParams[vB * 4 + 2] = (travelsAB ? 1 : 0) + 2 * Math.round(hop.brightness * 10)
      lineDriftParams[vB * 4 + 3] = 1 + hop.heat
    }
    lineCylMeta[vA * 3] = nA.y0
    lineCylMeta[vA * 3 + 1] = nA.z0
    lineCylMeta[vA * 3 + 2] = nA.R_u

    linePositions[vB * 3] = nB.pos.x
    linePositions[vB * 3 + 1] = nB.pos.y
    linePositions[vB * 3 + 2] = nB.pos.z
    linePeerPositions[vB * 3] = nA.pos.x
    linePeerPositions[vB * 3 + 1] = nA.pos.y
    linePeerPositions[vB * 3 + 2] = nA.pos.z
    lineStyles[vB * 4] = alphaB
    lineStyles[vB * 4 + 1] = hubAccentB
    lineStyles[vB * 4 + 2] = wanderScale[nA.idx]
    lineStyles[vB * 4 + 3] = nA.z0
    lineRelativeCoords[vB * 4] = nB.relativeCoord[0]
    lineRelativeCoords[vB * 4 + 1] = nB.relativeCoord[1]
    lineRelativeCoords[vB * 4 + 2] = nB.relativeCoord[2]
    lineRelativeCoords[vB * 4 + 3] = wanderScale[nB.idx]
    lineCylMeta[vB * 3] = nB.y0
    lineCylMeta[vB * 3 + 1] = nB.z0
    lineCylMeta[vB * 3 + 2] = nB.R_u
  }

  const linesGeo = new GeometryBuffers(math)
  linesGeo.setAttribute('position', new math.BufferAttribute(linePositions, 3))
  linesGeo.setAttribute('aPeerPos', new math.BufferAttribute(linePeerPositions, 3))
  linesGeo.setAttribute('aLineStyle', new math.BufferAttribute(lineStyles, 4))
  linesGeo.setAttribute('aRelativeCoord', new math.BufferAttribute(lineRelativeCoords, 4))
  linesGeo.setAttribute('aDriftParams', new math.BufferAttribute(lineDriftParams, 4))
  linesGeo.userData.signalPathCount = 0
  linesGeo.userData.routes = []
  if (lineVertCount > 0) {
    linesGeo.computeBoundingBox()
    linesGeo.computeBoundingSphere()
  }

  // 3. Build Points BufferGeometry: the star constellation followed by one travelling-signal sprite per hop.
  const nodePointCount = visibleNodes.length
  const pointCount = nodePointCount + signals.hops.length
  const pointPositions = new Float32Array(pointCount * 3)
  const pointStyles = new Float32Array(pointCount * 4)
  const pointRelativeCoords = new Float32Array(pointCount * 4)
  // Nodes: four encoded arrival slots. Signals: [hop start, duration, fade-in and fade-out fractions].
  const pointDriftParams = new Float32Array(pointCount * 4)
  const pointCylMeta = new Float32Array(pointCount * 3)
  const pointNodeIds = new Int32Array(pointCount)
  // Signal sprites only: hop end rest position and [rest local y, z0, radius, u]
  const pointPeerPositions = new Float32Array(pointCount * 3)
  const pointPeerCyl = new Float32Array(pointCount * 4)
  const pointPeerNodeIds = new Int32Array(pointCount).fill(-1)

  for (let nIdx = 0; nIdx < nodePointCount; nIdx++) {
    const n = visibleNodes[nIdx]
    pointNodeIds[nIdx] = n.idx
    pointPositions[nIdx * 3] = n.pos.x
    pointPositions[nIdx * 3 + 1] = n.pos.y
    pointPositions[nIdx * 3 + 2] = n.pos.z
    pointStyles[nIdx * 4] = n.size
    pointStyles[nIdx * 4 + 1] = n.alpha
    // Distinguish unconnected mist points from the fine web junctions in the point shader.
    pointStyles[nIdx * 4 + 2] = !n.isWeb ? -1 : n.tier
    pointStyles[nIdx * 4 + 3] = wanderScale[n.idx]
    pointRelativeCoords[nIdx * 4] = n.relativeCoord[0]
    pointRelativeCoords[nIdx * 4 + 1] = n.relativeCoord[1]
    pointRelativeCoords[nIdx * 4 + 2] = n.relativeCoord[2]
    pointRelativeCoords[nIdx * 4 + 3] = wanderScale[n.idx]
    const slots = signals.nodeSlots.get(n.idx)
    for (let s = 0; s < 4; s++) pointDriftParams[nIdx * 4 + s] = slots ? slots[s] : -1
    pointCylMeta[nIdx * 3] = n.y0
    pointCylMeta[nIdx * 3 + 1] = n.z0
    pointCylMeta[nIdx * 3 + 2] = n.R_u
  }

  for (let h = 0; h < signals.hops.length; h++) {
    const hop = signals.hops[h]
    const a = rawNodes[hop.from]
    const b = rawNodes[hop.to]
    const pIdx = nodePointCount + h
    pointNodeIds[pIdx] = a.idx
    pointPositions[pIdx * 3] = a.pos.x
    pointPositions[pIdx * 3 + 1] = a.pos.y
    pointPositions[pIdx * 3 + 2] = a.pos.z
    // Signal look: size (quarter-pixel steps) with the heat in its fraction, and brightness.
    pointStyles[pIdx * 4] = Math.round(hop.size * 4) + 0.99 * hop.heat
    pointStyles[pIdx * 4 + 1] = hop.brightness
    pointStyles[pIdx * 4 + 2] = -2
    pointRelativeCoords[pIdx * 4] = a.relativeCoord[0]
    pointRelativeCoords[pIdx * 4 + 1] = a.relativeCoord[1]
    pointRelativeCoords[pIdx * 4 + 2] = a.relativeCoord[2]
    pointRelativeCoords[pIdx * 4 + 3] = wanderScale[a.idx]
    pointStyles[pIdx * 4 + 3] = wanderScale[b.idx]
    pointDriftParams[pIdx * 4] = hop.t0
    pointDriftParams[pIdx * 4 + 1] = hop.dur
    pointDriftParams[pIdx * 4 + 2] = hop.fadeIn
    pointDriftParams[pIdx * 4 + 3] = hop.fadeOut
    pointCylMeta[pIdx * 3] = a.y0
    pointCylMeta[pIdx * 3 + 1] = a.z0
    pointCylMeta[pIdx * 3 + 2] = a.R_u
    pointPeerNodeIds[pIdx] = b.idx
    pointPeerPositions[pIdx * 3] = b.pos.x
    pointPeerPositions[pIdx * 3 + 1] = b.pos.y
    pointPeerPositions[pIdx * 3 + 2] = b.pos.z
    pointPeerCyl[pIdx * 4] = b.pos.y
    pointPeerCyl[pIdx * 4 + 1] = b.z0
    pointPeerCyl[pIdx * 4 + 2] = b.R_u
    pointPeerCyl[pIdx * 4 + 3] = b.u
  }

  const pointsGeo = new GeometryBuffers(math)
  pointsGeo.setAttribute('position', new math.BufferAttribute(pointPositions, 3))
  pointsGeo.setAttribute('aPointStyle', new math.BufferAttribute(pointStyles, 4))
  pointsGeo.setAttribute('aRelativeCoord', new math.BufferAttribute(pointRelativeCoords, 4))
  pointsGeo.setAttribute('aDriftParams', new math.BufferAttribute(pointDriftParams, 4))
  pointsGeo.setAttribute('aPeerPos', new math.BufferAttribute(pointPeerPositions, 3))
  pointsGeo.setAttribute('aPeerCyl', new math.BufferAttribute(pointPeerCyl, 4))
  pointsGeo.userData.bridgeCount = edges.bridge.reduce((sum, flag) => sum + flag, 0)
  pointsGeo.userData.clusterCount = new Set(clusterOf.filter(c => c >= 0)).size
  pointsGeo.userData.signalRouteCount = signals.routes
  pointsGeo.userData.signalChildCount = signals.children
  if (pointCount > 0) {
    pointsGeo.computeBoundingBox()
    pointsGeo.computeBoundingSphere()
  }

  // 4. Smooth Non-Blotchy Interior Atmospheric Mist (distributed evenly across full swept funnel, zero stacked neon blobs)
  const cellScale = Math.sqrt(envScale)
  const hazeSpanScale = Math.max(1.0, Math.sqrt(safeXScale / 1.55))
  const hazeCellIso = 0.160 * cellScale * hazeSpanScale
  const hazeDu = hazeCellIso / (10.0 * safeXScale)
  const minHazeDist = 0.088 * cellScale * hazeSpanScale
  const minHazeSearchR = minHazeDist * 1.18
  const hazeGrid = new IsotropicGrid2D(Math.max(0.08, 0.16 * cellScale * hazeSpanScale))
  const hazeNodes = []
  let hazeCap = 512
  let hazePositions = new Float32Array(hazeCap * 3)
  let hazeStyles = new Float32Array(hazeCap * 2)
  let hazeRelativeCoords = new Float32Array(hazeCap * 4)
  let hazeCount = 0

  for (let u0 = 0.105; u0 < 0.982; u0 += hazeDu) {
    const u1 = Math.min(0.982, u0 + hazeDu)
    const stripDu = u1 - u0
    if (stripDu < 0.002) continue
    const uMid = 0.5 * (u0 + u1)
    const bMid = lut.getFunnelBounds(uMid)
    if (bMid.funnelHeight * isoYScale < 0.062 * envScale) continue

    const vMaxHaze = computeVMax(bMid.funnelHeight, isoYScale, 0.985, 0.006 * envScale)
    if (vMaxHaze <= 0.05) continue
    const activeIsoH = isoYScale * bMid.funnelHeight * vMaxHaze
    const lambda = (10.0 * safeXScale * stripDu * activeIsoH) / (hazeCellIso * hazeCellIso)
    const baseCount = Math.floor(lambda)
    const count = Math.min(96, baseCount + (prng() < (lambda - baseCount) ? 1 : 0))
    if (count <= 0) continue

    for (let k = 0; k < count; k++) {
      const vLo = -vMaxHaze + (2.0 * vMaxHaze) * (k / count)
      const vHi = -vMaxHaze + (2.0 * vMaxHaze) * ((k + 1) / count)

      for (let attempt = 0; attempt < 4; attempt++) {
        const u = u0 + (0.08 + 0.84 * prng()) * stripDu
        const vRaw = vLo + (0.08 + 0.84 * prng()) * (vHi - vLo)
        const bLoc = lut.getFunnelBounds(u)
        if (bLoc.funnelHeight * isoYScale < 0.055 * envScale) continue

        const vMaxLoc = computeVMax(bLoc.funnelHeight, isoYScale, 0.985, 0.006 * envScale)
        if (vMaxLoc <= 0.05) continue
        const v_rel = vMaxHaze > 1e-4 ? vRaw * (vMaxLoc / vMaxHaze) : vRaw
        if (Math.abs(v_rel) > vMaxLoc) continue

        const x = sign * 10.0 * u
        const y = bLoc.funnelCenterY + v_rel * 0.5 * bLoc.funnelHeight
        const isoX = x * safeXScale
        const isoY = y * isoYScale
        if (hazeGrid.hasNeighborWithin(isoX, isoY, minHazeDist, hazeNodes, minHazeSearchR)) continue

        const w_depth = -0.18 - prng() * 0.54
        const z = bLoc.funnelCenterZ + w_depth * bLoc.funnelRz

        const v_funnel = Math.max(-0.985, Math.min(0.985, v_rel))
        const r_norm = Math.min(1.0, Math.hypot(v_funnel, w_depth))

        const innerTipFade = MathUtils.smoothstep(u, 0.105, 0.22)
        const vRatio = v_funnel / Math.max(0.25, vMaxLoc)
        const vTaper = 1.0 - 0.16 * vRatio * vRatio
        const baseAlpha = 0.044 + prng() * 0.020
        const alpha = baseAlpha * innerTipFade * vTaper
        const sizeJitter = 0.94 + prng() * 0.24

        if (hazeCount >= hazeCap) {
          const nextCap = hazeCap * 2
          const np = new Float32Array(nextCap * 3)
          const ns = new Float32Array(nextCap * 2)
          const nr = new Float32Array(nextCap * 4)
          np.set(hazePositions)
          ns.set(hazeStyles)
          nr.set(hazeRelativeCoords)
          hazePositions = np
          hazeStyles = ns
          hazeRelativeCoords = nr
          hazeCap = nextCap
        }

        hazeGrid.insert(isoX, isoY, hazeNodes.length)
        hazeNodes.push({ isoX, isoY })

        hazePositions[hazeCount * 3] = x
        hazePositions[hazeCount * 3 + 1] = y
        hazePositions[hazeCount * 3 + 2] = z
        hazeStyles[hazeCount * 2] = sizeJitter
        hazeStyles[hazeCount * 2 + 1] = alpha
        hazeRelativeCoords[hazeCount * 4] = u
        hazeRelativeCoords[hazeCount * 4 + 1] = v_funnel
        hazeRelativeCoords[hazeCount * 4 + 2] = w_depth
        hazeRelativeCoords[hazeCount * 4 + 3] = r_norm
        hazeCount++
        break
      }
    }
  }

  const hazeGeo = new GeometryBuffers(math)
  hazeGeo.setAttribute('position', new math.BufferAttribute(hazePositions.slice(0, hazeCount * 3), 3))
  hazeGeo.setAttribute('aHazeStyle', new math.BufferAttribute(hazeStyles.slice(0, hazeCount * 2), 2))
  hazeGeo.setAttribute('aRelativeCoord', new math.BufferAttribute(hazeRelativeCoords.slice(0, hazeCount * 4), 4))
  if (hazeCount > 0) {
    hazeGeo.computeBoundingBox()
    hazeGeo.computeBoundingSphere()
  }

  addStaticPocketMaskAttributes(pointsGeo, fillFourWaves, pointNodeIds, waveCache, false, pointCylMeta, pointPeerNodeIds, pointPeerCyl)
  addStaticPocketMaskAttributes(linesGeo, fillFourWaves, lineNodeIds, waveCache, true, lineCylMeta)
  addStaticPocketMaskAttributes(hazeGeo, fillFourWaves)

  return {
    linesGeo,
    pointsGeo,
    hazeGeo,
  }
}

/** Synchronous compatibility API for scripts and non-worker callers. */
export function generateRefinedNeuralField(...args) {
  const field = generateRefinedNeuralBuffers(getGeometryMath(), ...args)
  return reconstructFieldLayers({
    linesGeo: describeGeometry(field.linesGeo),
    pointsGeo: describeGeometry(field.pointsGeo),
    hazeGeo: describeGeometry(field.hazeGeo),
  })
}
