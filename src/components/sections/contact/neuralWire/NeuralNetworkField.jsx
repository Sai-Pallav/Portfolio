import { memo, useMemo, useEffect, useLayoutEffect, useContext, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { useThree, createPortal } from '@react-three/fiber'
import { H_VAL } from './generateWireGeometry'
import { generateRefinedNeuralField, NEURAL_DEPTH_CONTRAST } from './neuralPocketBounds'
import { useWireframeConfig } from './WireframeConfigContext'
import { NeuralTimeContext, FlowTrigContext, SIGNAL_CYCLE_SECONDS } from './animationContract'
import { getWireThemeConfig } from './wireThemeConfig'

// Largest distance a node wanders from its rest position, in CSS pixels.
const NEURAL_WANDER_PX = 17.0
// On-screen size of one layout unit at the reference 1920 px layout; the wander scales with it so stars
// keep the same relative freedom on narrower screens, where the wings are packed into fewer pixels.
const NEURAL_WANDER_REF_PX_PER_ISO = 72.4
const VIOLET_WIRE_CONFIG = getWireThemeConfig('midnight-violet')
const HUB_CLEARANCE_PHASES = Array.from({ length: 12 }, (_, index) => {
  const angle = index * Math.PI / 6
  return [Math.cos(angle), Math.sin(angle)]
})
const HUB_COMPOSITION = [
  { start: 0.54, end: 0.94, target: 0.76, bend: -0.52, size: 13.0, opacity: 0.98 },
  { start: 0.27, end: 0.57, target: 0.43, bend: 0.46, size: 10.4, opacity: 0.88 },
  { start: 0.03, end: 0.28, target: 0.15, bend: -0.10, size: 7.8, opacity: 0.75 },
]
const COMPACT_HUB_COMPOSITION = [
  { start: 0, end: 1, target: 0.52, bend: 0, size: 10.0, opacity: 0.87 },
]

function subscribeReducedMotion(callback) {
  if (typeof window === 'undefined') return () => { }
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function getReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function getServerReducedMotion() {
  return false
}

// Helper to compute responsive ribbon layout matching SideWireNetwork
function calculateRibbonLayout(viewportWidth, ribbonConfig) {
  const halfWidth = viewportWidth / 2

  let baseStart
  if (viewportWidth >= 8.5) {
    baseStart = 2.30
  } else if (viewportWidth <= 5.5) {
    baseStart = 1.65
  } else {
    baseStart = 1.65 + ((viewportWidth - 5.5) / 3.0) * 0.65
  }

  const innerExt = (ribbonConfig.innerExtension ?? 0.0) - (ribbonConfig.innerGap ?? 0.0)
  const xInner = Math.max(0.05, baseStart - innerExt)

  const baseEnd = Math.max(halfWidth * 1.28, 7.2)
  const outerExt = (ribbonConfig.outerExtension ?? 1.5) * 1.2 + (ribbonConfig.outerXOffset ?? 0.0)
  const xOuter = Math.max(xInner + 2.0, baseEnd + outerExt)

  const span = (xOuter - xInner) * (ribbonConfig.lengthMultiplier ?? 1.0)
  const scaleX = span / 10.0
  const scaleY = Math.max(0.60, Math.min(1.35, span * 0.18)) * (ribbonConfig.breadthMultiplier ?? 1.0)
  const scaleZ = ribbonConfig.depthMultiplier ?? 1.0
  const nodeScale = Math.max(0.65, Math.min(1.35, scaleY)) * (ribbonConfig.nodeScale ?? 1.0)

  return { xStart: xInner, xEnd: xOuter, span, scaleX, scaleY, scaleZ, nodeScale }
}

// How a wing's layout units map to world space; also what the field builders sample in.
function wingProjection(viewportWidth, ribbonConfig) {
  const layout = calculateRibbonLayout(viewportWidth, ribbonConfig)
  const worldX = layout.scaleX * Math.max(0.25, Math.abs(Math.cos(((ribbonConfig.yawY ?? 0) * Math.PI) / 180)))
  return {
    worldX,
    aspect: layout.scaleY / worldX,
    xScale: Math.max(0.85, Math.min(2.2, worldX / 0.591)),
  }
}

// Helper to compute ribbon transformation matrix matching RibbonGroup
function getRibbonMatrix(ribbon, layout) {
  const isLeft = ribbon.side === 'left'

  const posX = isLeft
    ? -layout.xStart - (ribbon.xOffset ?? 0)
    : layout.xStart + (ribbon.xOffset ?? 0)

  const pos = new THREE.Vector3(
    posX,
    ribbon.yOffset ?? 0,
    ribbon.zOffset ?? 0
  )

  const rot = new THREE.Euler(
    ((ribbon.pitchX ?? 0) * Math.PI) / 180,
    isLeft
      ? ((ribbon.yawY ?? 0) * Math.PI) / 180
      : -((ribbon.yawY ?? 0) * Math.PI) / 180,
    isLeft
      ? -((ribbon.tiltZ ?? 0) * Math.PI) / 180
      : ((ribbon.tiltZ ?? 0) * Math.PI) / 180
  )

  const scale = new THREE.Vector3(layout.scaleX, layout.scaleY, layout.scaleZ)

  const mat = new THREE.Matrix4()
  mat.compose(pos, new THREE.Quaternion().setFromEuler(rot), scale)
  return mat
}

// Merge left and right wing BufferGeometries into a single draw call with full affine transforms
function mergeTransformedGeometries(geoA, matA, geoB, matB) {
  const vA = geoA?.attributes?.position ? geoA.attributes.position.count : 0
  const vB = geoB?.attributes?.position ? geoB.attributes.position.count : 0
  const total = vA + vB
  if (total === 0) return null

  const refGeo = vA > 0 ? geoA : geoB
  const merged = new THREE.BufferGeometry()

  const mA = matA.elements
  const a0 = mA[0], a1 = mA[1], a2 = mA[2]
  const a4 = mA[4], a5 = mA[5], a6 = mA[6]
  const a8 = mA[8], a9 = mA[9], a10 = mA[10]
  const a12 = mA[12], a13 = mA[13], a14 = mA[14]

  const mB = matB.elements
  const b0 = mB[0], b1 = mB[1], b2 = mB[2]
  const b4 = mB[4], b5 = mB[5], b6 = mB[6]
  const b8 = mB[8], b9 = mB[9], b10 = mB[10]
  const b12 = mB[12], b13 = mB[13], b14 = mB[14]

  for (const attrName in refGeo.attributes) {
    const attrA = vA > 0 ? geoA.attributes[attrName] : null
    const attrB = vB > 0 ? geoB.attributes[attrName] : null
    if (vA > 0 && !attrA) continue
    if (vB > 0 && !attrB) continue

    const sampleAttr = attrA || attrB
    const itemSize = sampleAttr.itemSize
    const arr = new sampleAttr.array.constructor(total * itemSize)

    if (attrName === 'position' || attrName === 'aPeerPos' || attrName === 'aFlowAxis' || attrName === 'aFlowNormal') {
      const isDirection = attrName === 'aFlowAxis' || attrName === 'aFlowNormal'
      if (attrA) {
        const srcA = attrA.array
        for (let i = 0, j = 0; i < vA; i++, j += 3) {
          const x = srcA[j], y = srcA[j + 1], z = srcA[j + 2]
          arr[j] = a0 * x + a4 * y + a8 * z + (isDirection ? 0 : a12)
          arr[j + 1] = a1 * x + a5 * y + a9 * z + (isDirection ? 0 : a13)
          arr[j + 2] = a2 * x + a6 * y + a10 * z + (isDirection ? 0 : a14)
        }
      }
      if (attrB) {
        const srcB = attrB.array
        const offset = vA * 3
        for (let i = 0, j = 0; i < vB; i++, j += 3) {
          const x = srcB[j], y = srcB[j + 1], z = srcB[j + 2]
          arr[offset + j] = b0 * x + b4 * y + b8 * z + (isDirection ? 0 : b12)
          arr[offset + j + 1] = b1 * x + b5 * y + b9 * z + (isDirection ? 0 : b13)
          arr[offset + j + 2] = b2 * x + b6 * y + b10 * z + (isDirection ? 0 : b14)
        }
      }
    } else {
      if (attrA) arr.set(attrA.array, 0)
      if (attrB) arr.set(attrB.array, vA * itemSize)
      if (attrName === 'aPocketFrame' && itemSize === 4) {
        for (let i = 0; i < vA; i++) arr[i * 4 + 3] = 0.0
        for (let i = 0; i < vB; i++) arr[(vA + i) * 4 + 3] = 1.0
      }
    }

    merged.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize))
  }

  if (geoA?.index || geoB?.index) {
    const idxA = geoA?.index ? geoA.index.array : []
    const idxB = geoB?.index ? geoB.index.array : []
    const IndexArray = total > 65535 ? Uint32Array : Uint16Array
    const indices = new IndexArray(idxA.length + idxB.length)
    if (idxA.length > 0) indices.set(idxA, 0)
    for (let i = 0; i < idxB.length; i++) {
      indices[idxA.length + i] = idxB[i] + vA
    }
    merged.setIndex(new THREE.BufferAttribute(indices, 1))
  }

  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

// Measure the gap around the node between its immediate neighboring strands.
function hubPocketClearance({ aPocketFrame, aWaveBias, aWaveCos, aWaveSin }, index, pixelsPerLocalY) {
  const offset = index * 4
  const y = aPocketFrame.getX(index)
  let clearance = 0

  for (const [cos, sin] of HUB_CLEARANCE_PHASES) {
    let below = Infinity
    let above = Infinity
    for (let strand = offset; strand < offset + 4; strand++) {
      const distance = aWaveBias.array[strand] + cos * aWaveCos.array[strand] + sin * aWaveSin.array[strand] - y
      if (distance < 0) below = Math.min(below, -distance)
      else above = Math.min(above, distance)
    }
    if (!Number.isFinite(below + above)) continue
    const near = Math.min(below, above)
    const room = THREE.MathUtils.smoothstep(near * pixelsPerLocalY, 2, 16)
    const centered = 2 * near / Math.max(above + below, 1e-4)
    clearance += room * (0.55 + 0.45 * centered)
  }

  return clearance / HUB_CLEARANCE_PHASES.length
}

function addSupportingHighlights(candidates, highlights, styles, count, minSpacing) {
  for (let added = 0; added < count; added++) {
    let best
    let bestScore = -Infinity
    for (const candidate of candidates) {
      let gap = Infinity
      for (const highlight of highlights) {
        gap = Math.min(gap, Math.hypot(candidate.x - highlight.x, 0.8 * (candidate.y - highlight.y)))
      }
      if (gap < minSpacing) continue
      const score = candidate.preference + 0.48 * Math.min(gap / minSpacing, 2.8)
      if (score > bestScore) {
        best = candidate
        bestScore = score
      }
    }
    if (!best) break
    highlights.push(best)
    styles.setXYZ(best.index, 9.4, 0.82, 2)
  }
}

function arrangeHubHighlights(geometry, camera, width, height, flowAxes) {
  if (!geometry || width <= 0 || height <= 0) return

  const { position, aPointStyle: styles, aRelativeCoord: relative, aPocketFrame: frame } = geometry.attributes
  const rest = new THREE.Vector3()
  const projected = new THREE.Vector3()
  const wings = [[], []]

  for (let index = 0; index < styles.count; index++) {
    const tier = styles.getZ(index)
    if (tier < 1) continue
    // The render tier is independent of the node's role in the graph or any signal route.
    if (tier === 2) styles.setXYZ(index, Math.min(styles.getX(index), 6.6), Math.min(styles.getY(index), 0.82), 1)

    rest.fromBufferAttribute(position, index)
    projected.copy(rest).project(camera)
    const x = projected.x * width * 0.5
    const y = projected.y * height * 0.5
    if (!Number.isFinite(projected.z) || Math.abs(projected.z) > 1 || Math.abs(x) > width * 0.5 - 8 || Math.abs(y) > height * 0.5 - 8) continue
    const u = relative.getX(index)
    if (u < 0.15 || u > 0.92) continue
    const side = frame.getW(index)
    projected.copy(rest).add(flowAxes[side]).project(camera)
    const pixelsPerLocalY = Math.hypot(projected.x * width * 0.5 - x, projected.y * height * 0.5 - y)
    const clearance = hubPocketClearance(geometry.attributes, index, pixelsPerLocalY)
    if (clearance < 0.14) continue

    const distance = side === 0 ? -x : x
    const preference = 1.26 * clearance + 0.20 * relative.getZ(index) + (tier === 2 ? 0.06 : 0)
    wings[side].push({ index, x, y, distance, preference })
  }

  const highlights = []
  const minSpacing = THREE.MathUtils.clamp(width * 0.044, 28, 66)
  const supportingSpacing = THREE.MathUtils.clamp(width * 0.025, 22, 38)
  const supportingWings = []
  for (const [side, candidates] of wings.entries()) {
    if (candidates.length === 0) continue
    candidates.sort((a, b) => a.distance - b.distance)
    const start = candidates[0].distance
    const span = Math.max(1, candidates.at(-1).distance - start)
    const composition = span < 100
      ? COMPACT_HUB_COMPOSITION
      : (span < 235 ? HUB_COMPOSITION.slice(0, 2) : HUB_COMPOSITION)

    for (const anchor of composition) {
      const bend = side === 0 ? anchor.bend : -anchor.bend
      const band = candidates.filter(candidate => {
        const progress = (candidate.distance - start) / span
        return progress >= anchor.start && progress <= anchor.end
      })
      if (band.length === 0) continue
      const heights = band.map(candidate => candidate.y).sort((a, b) => a - b)
      const last = heights.length - 1
      const low = heights[Math.floor(last * 0.12)]
      const high = heights[Math.ceil(last * 0.88)]
      const halfHeight = Math.max(10, (high - low) * 0.5)
      const targetY = (low + high) * 0.5 + bend * halfHeight

      let best
      let bestScore = -Infinity
      for (const candidate of band) {
        const progress = (candidate.distance - start) / span
        if (highlights.some(hub => Math.hypot(candidate.x - hub.x, candidate.y - hub.y) < minSpacing)) continue
        const yOffset = Math.abs(candidate.y - targetY) / halfHeight
        const score = candidate.preference - 1.35 * Math.abs(progress - anchor.target) - 1.9 * yOffset
        if (score > bestScore) {
          best = candidate
          bestScore = score
        }
      }
      if (!best) continue
      highlights.push(best)
      styles.setXYZ(best.index, anchor.size, anchor.opacity, 2)
    }
    supportingWings.push({ candidates, count: THREE.MathUtils.clamp(Math.round(span / 80), 1, 5) })
  }

  // Fill the remaining open areas after reserving the main focal points on both wings.
  for (const { candidates, count } of supportingWings) {
    addSupportingHighlights(candidates, highlights, styles, count, supportingSpacing)
  }
}

function disposeNeuralField(field) {
  field.linesGeo?.dispose()
  field.pointsGeo?.dispose()
  field.hazeGeo?.dispose()
}

// Compute 3-stop luminous ramp cleanly from active themeConfig
const _cPrimary = new THREE.Color()
const _cSecondary = new THREE.Color()
const _cNode = new THREE.Color()
const _cParticle = new THREE.Color()
const _cHighlight = new THREE.Color()
const _cWhite = new THREE.Color('#ffffff')
const _hslScratch = { h: 0, s: 0, l: 0 }

function computeThemeRamp(themeConfig, outBase, outMid, outHot) {
  if (themeConfig.neuralBaseColor && themeConfig.neuralMidColor && themeConfig.neuralHotColor) {
    outBase.set(themeConfig.neuralBaseColor)
    outMid.set(themeConfig.neuralMidColor)
    outHot.set(themeConfig.neuralHotColor)
    return
  }

  _cPrimary.set(themeConfig.primaryWire || '#2563eb')
  _cSecondary.set(themeConfig.secondaryWire || themeConfig.primaryWire || '#6366f1')
  _cNode.set(themeConfig.connectionNode || themeConfig.primaryWire || '#3b82f6')
  _cParticle.set(themeConfig.particle || themeConfig.connectionNode || '#60a5fa')
  _cHighlight.set(themeConfig.highlightNode || '#ffffff')

  // Inverse perceived-luminance weighting keeps deeper base hues dominant over bright cyan
  const lum1 = 0.2126 * _cPrimary.r + 0.7152 * _cPrimary.g + 0.0722 * _cPrimary.b
  const lum2 = 0.2126 * _cSecondary.r + 0.7152 * _cSecondary.g + 0.0722 * _cSecondary.b
  const w1 = 1.0 / (lum1 + 0.15)
  const w2 = 1.0 / (lum2 + 0.15)
  const wSum = w1 + w2

  outBase.setRGB(
    (_cPrimary.r * w1 + _cSecondary.r * w2) / wSum,
    (_cPrimary.g * w1 + _cSecondary.g * w2) / wSum,
    (_cPrimary.b * w1 + _cSecondary.b * w2) / wSum
  )
  outBase.getHSL(_hslScratch)
  const isNeutral = _hslScratch.s < 0.18
  // Keep linear saturation vibrant while normalizing perceived luminance across all hues
  if (!isNeutral && _hslScratch.s < 0.85) {
    outBase.setHSL(_hslScratch.h, 0.85, _hslScratch.l)
  }
  const baseLum = Math.max(1e-4, 0.2126 * outBase.r + 0.7152 * outBase.g + 0.0722 * outBase.b)
  const targetBaseLum = isNeutral ? 0.048 : 0.062
  const maxBaseChan = Math.max(outBase.r, outBase.g, outBase.b, 1e-4)
  const baseScale = Math.min(targetBaseLum / baseLum, 0.36 / maxBaseChan)
  outBase.multiplyScalar(baseScale)

  // Rich muted theme mid-tint (preserves deep cobalt/violet/emerald without haze or washout)
  outMid.copy(_cNode).lerp(_cParticle, 0.24)
  const dR = _cNode.r - _cParticle.r
  const dG = _cNode.g - _cParticle.g
  const dB = _cNode.b - _cParticle.b
  const nodeSameAsParticle = (dR * dR + dG * dG + dB * dB) < 1e-4
  if (nodeSameAsParticle) {
    outMid.lerp(_cPrimary, 0.28)
  }
  if (!isNeutral) {
    outMid.getHSL(_hslScratch)
    if (_hslScratch.s < 0.80) {
      outMid.setHSL(_hslScratch.h, 0.80, _hslScratch.l)
    }
  }
  const midLum = Math.max(1e-4, 0.2126 * outMid.r + 0.7152 * outMid.g + 0.0722 * outMid.b)
  const maxMidLum = isNeutral ? 0.24 : 0.28
  if (midLum > maxMidLum) {
    outMid.multiplyScalar(maxMidLum / midLum)
  }

  // Crisp near-white hot core reserved strictly for Tier-1 pinpoint star centers and signals
  outHot.copy(_cHighlight).lerp(_cWhite, 0.82)
}

// Compact attribute interface: lines and points each stay at <= 13 of the 16 WebGL vertex attributes.
// Motion is a shared divergence-free flow field plus graph-routed signals, driven by uTime only.
const SAFE_MAX_GLSL = `
  float safeMax(float a, float b) {
    float diff = a - b;
    return 0.5 * (a + b + sqrt(diff * diff + 1e-8) - 1e-4);
  }
`

// Signals and node flashes share this clock; 240 s / 24 s keeps it seamless in the precision window.
const SIGNAL_TIMING_GLSL = `
  const float SIGNAL_CYCLE = ${SIGNAL_CYCLE_SECONDS.toFixed(1)};

  float signalClock(float timeVal) {
    return mod(mod(timeVal, 240.0), SIGNAL_CYCLE);
  }

  // Seconds since an event in the looping cycle, wrapped to [0, cycle).
  float signalSince(float clock, float eventTime) {
    return mod(clock - eventTime + SIGNAL_CYCLE, SIGNAL_CYCLE);
  }

  // Four slots per node: signal arrivals (a time in the cycle) and ripples (time + 32), which are fainter
  // and fade more slowly as the glow spreads to neighbours.
  float nodeFlash(float clock, vec4 arrivals) {
    float flash = 0.0;
    for (int i = 0; i < 4; i++) {
      float arrival = i == 0 ? arrivals.x : (i == 1 ? arrivals.y : (i == 2 ? arrivals.z : arrivals.w));
      if (arrival < 0.0) continue;
      bool ripple = arrival >= 30.0;
      float since = signalSince(clock, ripple ? arrival - 32.0 : arrival);
      float strength = ripple ? 0.38 : 1.0;
      float decay = ripple ? 1.1 : 0.8;
      flash = max(flash, strength * smoothstep(0.0, ripple ? 0.2 : 0.12, since) * exp(-since / decay) * step(since, 3.5));
    }
    return flash;
  }
`

const POCKET_MASK_GLSL = `
  attribute vec4 aRelativeCoord;
  attribute vec4 aWaveBias;
  attribute vec4 aWaveCos;
  attribute vec4 aWaveSin;
  attribute vec4 aPocketFrame;
  uniform vec2 uFlowTrig;
  uniform vec2 uInnerFadePair;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  uniform vec3 uFlowAxisLeft;
  uniform vec3 uFlowAxisRight;

  ${SAFE_MAX_GLSL}

  float pocketEase(float x) {
    x = clamp(x, 0.0, 1.0);
    return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
  }

  // Fit whole cycles into the precision window so wrapping cannot snap the motion.
  float loopedNeuralPhase(float timeVal, float rate) {
    const float radiansPerSecond = 6.28318530718 / 240.0;
    return mod(timeVal, 240.0) * radiansPerSecond * floor(rate / radiansPerSecond + 0.5);
  }

  #ifdef NEURAL_VIOLET_POLISH
  float neuralWallFeatherPx(float halfHeightPx) {
    float tallCrest = smoothstep(30.0, 92.0, halfHeightPx);
    return clamp(0.068 * halfHeightPx, 1e-4, mix(3.6, 1.85, tallCrest));
  }
  #endif

  float flowPocketVisibility() {
    float innerFade = mix(uInnerFadePair.x, uInnerFadePair.y, aPocketFrame.w);
    float innerStart = clamp(innerFade * 0.28, 0.035, 0.09);
    float innerSpan = max(0.11, innerFade * 0.52);
    float innerMask = pocketEase((aRelativeCoord.x - innerStart) / innerSpan);
    #ifdef NEURAL_VIOLET_POLISH
    float outerMask = 1.0 - pocketEase((aRelativeCoord.x - 0.935) / 0.060);
    #else
    float outerMask = 1.0 - pocketEase((aRelativeCoord.x - 0.945) / 0.055);
    #endif
    return innerMask * outerMask;
  }

  struct PocketMaskEval {
    vec4 view;
    vec4 strandY;
    float lo;
    float hi;
    float radius;
    float minStrandDist;
    float distInsidePx;
    float halfHeightPx;
    float pxPerLocalY;
    vec2 axisScreenDir;
  };

  PocketMaskEval evalPocketMaskWaves(
    vec3 worldPos,
    float yLocal,
    vec4 waveBias,
    vec4 waveCos,
    vec4 waveSin,
    float wingSide
  ) {
    vec4 strandY = waveBias + waveCos * uFlowTrig.x + waveSin * uFlowTrig.y;
    float lo = -safeMax(safeMax(-strandY.x, -strandY.y), safeMax(-strandY.z, -strandY.w));
    float hi =  safeMax(safeMax( strandY.x,  strandY.y), safeMax( strandY.z,  strandY.w));
    float radius = max(0.5 * (hi - lo), 1e-5);

    float minStrandDist = min(
      min(abs(yLocal - strandY.x), abs(yLocal - strandY.y)),
      min(abs(yLocal - strandY.z), abs(yLocal - strandY.w))
    );

    vec3 flowAxis = mix(uFlowAxisLeft, uFlowAxisRight, wingSide);
    vec4 view = modelViewMatrix * vec4(worldPos, 1.0);
    float viewDepth = max(-view.z, 1e-4);
    vec2 axisViewXY = (modelViewMatrix * vec4(flowAxis, 0.0)).xy;
    float axisLen = length(axisViewXY);
    float safeAxisLen = max(axisLen, 1e-5);
    vec2 axisScreenDir = axisLen > 1e-5 ? (axisViewXY / axisLen) : vec2(0.0, 1.0);
    float pxPerLocalY = safeAxisLen * projectionMatrix[1][1] * 0.5 * max(uViewportHeight, 1.0) / viewDepth;
    float halfHeightPx = radius * pxPerLocalY;
    float distInsidePx = min(yLocal - lo, hi - yLocal) * pxPerLocalY;

    PocketMaskEval res;
    res.view = view;
    res.strandY = strandY;
    res.lo = lo;
    res.hi = hi;
    res.radius = radius;
    res.minStrandDist = minStrandDist;
    res.distInsidePx = distInsidePx;
    res.halfHeightPx = halfHeightPx;
    res.pxPerLocalY = pxPerLocalY;
    res.axisScreenDir = axisScreenDir;
    return res;
  }

  PocketMaskEval evalStaticPocketMask(vec3 fixedPos, float yLocal) {
    return evalPocketMaskWaves(fixedPos, yLocal, aWaveBias, aWaveCos, aWaveSin, aPocketFrame.w);
  }

  // The same pocket with its strands re-evaluated dPhase radians later in the wave cycle. Masks that
  // average a few of these (about +/-0.3 s) fade as a strand sweeps past instead of flipping on or off.
  const int ENVELOPE_SAMPLES = 5;
  const float ENVELOPE_STEP = 0.25;

  PocketMaskEval shiftPocketPhase(PocketMaskEval p, vec4 waveBias, vec4 waveCos, vec4 waveSin, float yLocal, float dPhase) {
    float c = cos(dPhase);
    float s = sin(dPhase);
    vec2 trig = vec2(uFlowTrig.x * c - uFlowTrig.y * s, uFlowTrig.y * c + uFlowTrig.x * s);
    PocketMaskEval q = p;
    q.strandY = waveBias + waveCos * trig.x + waveSin * trig.y;
    q.lo = -safeMax(safeMax(-q.strandY.x, -q.strandY.y), safeMax(-q.strandY.z, -q.strandY.w));
    q.hi =  safeMax(safeMax( q.strandY.x,  q.strandY.y), safeMax( q.strandY.z,  q.strandY.w));
    q.radius = max(0.5 * (q.hi - q.lo), 1e-5);
    q.minStrandDist = min(
      min(abs(yLocal - q.strandY.x), abs(yLocal - q.strandY.y)),
      min(abs(yLocal - q.strandY.z), abs(yLocal - q.strandY.w))
    );
    q.halfHeightPx = q.radius * p.pxPerLocalY;
    q.distInsidePx = min(yLocal - q.lo, q.hi - yLocal) * p.pxPerLocalY;
    return q;
  }

  float envelopeSamplePhase(int k) {
    return ENVELOPE_STEP * (float(k) - 0.5 * float(ENVELOPE_SAMPLES - 1));
  }
`


const NEURAL_3D_TRANSFORM_GLSL = `
  uniform float uWanderPx;
  // Deterministic per-node random numbers from the REST world position. Every caller (the star, both
  // ends of each edge, a signal riding the edge) passes the same rest position, so all agree exactly.
  vec4 nodeHash(vec3 p) {
    vec4 p4 = fract(p.xyzx * 37.0 * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    p4 += dot(p4, p4.wzxy + 33.33);
    return fract((p4.xxyz + p4.yzzw) * p4.zywx);
  }

  // Wander: every node orbits its own home, but neighbours sit in three phase groups 120 degrees apart
  // (assigned at build time), so at any moment nearby nodes head in different directions while each small
  // neighbourhood's motion sums to about zero: as one node leaves a patch, its neighbours move in, and the
  // moving web never opens holes. The orbit turns slowly and differently across the wing (smooth in
  // position, so neighbours still cancel), giving each region its own direction of travel.
  vec2 nodeWanderDirection(vec3 restPos, float timeVal, float phaseGroup) {
    const float TAU = 6.28318530718;
    vec4 h = nodeHash(restPos);
    float offset = phaseGroup * (TAU / 3.0) + 0.30 * (h.z - 0.5);
    float a = loopedNeuralPhase(timeVal, 0.4712) + offset;
    float b = loopedNeuralPhase(timeVal, 0.3665) + offset + 1.1;
    float turn = loopedNeuralPhase(timeVal, 0.2094) + 0.9 * dot(restPos.xy, vec2(0.62, 0.38));
    vec2 orbit = vec2(cos(a), 0.85 * sin(b)) * 0.78;
    float ct = cos(turn);
    float st = sin(turn);
    return vec2(ct * orbit.x - st * orbit.y, st * orbit.x + ct * orbit.y);
  }

  vec3 computeFlowField(
    vec3 restPos,
    float uCoord,
    float wanderCode,
    float viewZ,
    float proj11,
    float vpHeight,
    float timeVal,
    float driftScale
  ) {
    if (driftScale <= 0.001) return vec3(0.0);

    // Keep the converging inner tip and the far outer edge still. The damping must depend only on rest
    // data: tying it to the live ribbon walls made nodes snap back every time a strand swept past.
    float tipDamp = smoothstep(0.08, 0.14, uCoord);
    float outerDamp = 1.0 - smoothstep(0.94, 0.985, uCoord);
    // Baked per node as group * 2 + scale: the phase group, and a smaller wander in sparse areas.
    float phaseGroup = floor(wanderCode * 0.5);
    float wanderScale = clamp(wanderCode - 2.0 * phaseGroup, 0.0, 1.0);
    float flowDamp = tipDamp * outerDamp * wanderScale;
    if (flowDamp <= 0.001) return vec3(0.0);

    // Screen-plane motion only, so the depth cue (and brightness) never flickers.
    float worldPerPx = max(-viewZ, 1e-4) / (proj11 * 0.5 * max(vpHeight, 1.0));
    vec2 dir = nodeWanderDirection(restPos, timeVal, phaseGroup);
    return vec3(dir * (uWanderPx * worldPerPx * flowDamp * driftScale), 0.0);
  }

  struct NeuralTransformResult {
    vec3 worldPos;
    float liveY;
    float depth01;
    PocketMaskEval pocket;
  };

  // Shared endpoint-locked flow transform used by the point, line and signal vertices. Every caller
  // passes the same rest world position for a node, so stars, edges and signals stay welded.
  NeuralTransformResult applyNeural3DTransform(
    vec3 baseWorldPos,
    float yRestLocal,
    float z0,
    float localRadius,
    float uCoord,
    float wanderScale,
    vec4 waveBias,
    vec4 waveCos,
    vec4 waveSin,
    float wingSide,
    float timeVal,
    float driftScale
  ) {
    PocketMaskEval p = evalPocketMaskWaves(baseWorldPos, yRestLocal, waveBias, waveCos, waveSin, wingSide);

    vec3 flowOffset = computeFlowField(
      baseWorldPos,
      uCoord,
      wanderScale,
      p.view.z,
      projectionMatrix[1][1],
      uViewportHeight,
      timeVal,
      driftScale
    );

    vec3 flowAxis = mix(uFlowAxisLeft, uFlowAxisRight, wingSide);
    vec3 finalWorldPos = baseWorldPos + flowOffset;
    float flowLen2 = max(dot(flowAxis, flowAxis), 1e-6);
    float liveY = yRestLocal + dot(flowOffset, flowAxis) / flowLen2;
    p.view = modelViewMatrix * vec4(finalWorldPos, 1.0);
    p.distInsidePx = min(liveY - p.lo, p.hi - liveY) * p.pxPerLocalY;
    p.minStrandDist = min(
      min(abs(liveY - p.strandY.x), abs(liveY - p.strandY.y)),
      min(abs(liveY - p.strandY.z), abs(liveY - p.strandY.w))
    );

    float safeR = max(localRadius, 0.002);
    float depth01 = smoothstep(-safeR, safeR, z0);
    #ifdef NEURAL_VIOLET_POLISH
    // Keep back-facing lattice recessed below the front shell while still readable as volumetric depth.
    depth01 = mix(0.28, 1.0, depth01);
    #endif

    NeuralTransformResult res;
    res.worldPos = finalWorldPos;
    res.liveY = liveY;
    res.depth01 = depth01;
    res.pocket = p;
    return res;
  }
`;

const NeuralLineShader = {
  vertexShader: `
    attribute vec3 aPeerPos;
    attribute vec4 aLineStyle;
    attribute vec4 aPartnerBias;
    attribute vec4 aPartnerCos;
    attribute vec4 aPartnerSin;
    // Signal hop on this edge: [start time in cycle, duration, travel coord of this end (0 or 1), active]
    attribute vec4 aDriftParams;
    uniform vec2 uLineOpacityPair;
    uniform vec3 uXAxisLeft;
    uniform vec3 uXAxisRight;
    uniform float uTime;
    uniform float uDriftScale;
    varying float vAlpha;
    varying float vHubAccent;
    varying vec4 vStrandY;
    varying float vLocalY;
    varying float vPxPerLocalY;
    #ifdef NEURAL_VIOLET_POLISH
    varying float vLongitudinal;
    #endif
    varying float vEndpointWallMask;
    varying float vFeatherPx;
    varying float vLineBreath;
    varying float vDepth01;
    varying float vEdgeS;
    varying float vSignalHead;
    varying float vSignalHeat;
    varying float vSignalGain;
    varying float vAfterglow;
    varying float vEdgeLenPx;
    ${POCKET_MASK_GLSL}
    ${NEURAL_3D_TRANSFORM_GLSL}
    ${SIGNAL_TIMING_GLSL}

    float lineWallFeatherPx(float halfHPx) {
      #ifdef NEURAL_VIOLET_POLISH
      return neuralWallFeatherPx(halfHPx);
      #else
      return clamp(0.036 * halfHPx, 1e-4, 5.85);
      #endif
    }

    void main() {
      float wingSide = aPocketFrame.w;
      float z0A = aRelativeCoord.z * aPocketFrame.z;

      NeuralTransformResult resA = applyNeural3DTransform(
        position,
        aPocketFrame.x,
        z0A,
        aPocketFrame.z,
        aRelativeCoord.x,
        aRelativeCoord.w,
        aWaveBias,
        aWaveCos,
        aWaveSin,
        wingSide,
        uTime,
        uDriftScale
      );

      float featherSelf = lineWallFeatherPx(resA.pocket.halfHeightPx);
      float lineOpacity = mix(uLineOpacityPair.x, uLineOpacityPair.y, wingSide);
      #ifdef NEURAL_VIOLET_POLISH
      float tipT = clamp((aRelativeCoord.x - 0.024) / 0.105, 0.0, 1.0);
      float tipVis = mix(pocketEase(tipT), tipT * (2.0 - tipT), 0.45) * (1.0 - step(0.5, aRelativeCoord.x));
      float pocketMask = lineOpacity * max(flowPocketVisibility(), tipVis);
      #else
      float pocketMask = lineOpacity * flowPocketVisibility();
      #endif
      vec3 xAxis = mix(uXAxisLeft, uXAxisRight, wingSide);
      float signWing = mix(-1.0, 1.0, wingSide);
      float xLen2 = max(dot(xAxis, xAxis), 1e-6);
      float uB = clamp(aRelativeCoord.x + signWing * 0.1 * dot(aPeerPos - position, xAxis) / xLen2, 0.0, 1.0);

      vec4 absAmpB = sqrt(aPartnerCos * aPartnerCos + aPartnerSin * aPartnerSin);
      float fMinB = min(
        min(aPartnerBias.x - absAmpB.x, aPartnerBias.y - absAmpB.y),
        min(aPartnerBias.z - absAmpB.z, aPartnerBias.w - absAmpB.w)
      );
      float fMaxB = max(
        max(aPartnerBias.x + absAmpB.x, aPartnerBias.y + absAmpB.y),
        max(aPartnerBias.z + absAmpB.z, aPartnerBias.w + absAmpB.w)
      );
      float rB = max(0.5 * (fMaxB - fMinB), 1e-5);

      NeuralTransformResult resB = applyNeural3DTransform(
        aPeerPos,
        aPocketFrame.y,
        aLineStyle.w,
        rB,
        uB,
        aLineStyle.z,
        aPartnerBias,
        aPartnerCos,
        aPartnerSin,
        wingSide,
        uTime,
        uDriftScale
      );

      float featherPartner = lineWallFeatherPx(resB.pocket.halfHeightPx);
      // Whole-edge visibility, averaged over the same short wave-cycle window as the stars so an edge fades
      // instead of blinking when a strand sweeps past an endpoint; fragments are still clipped at the wall.
      float maskSelf = 0.0;
      float maskPartner = 0.0;
      #ifndef NEURAL_VIOLET_POLISH
      float strandYield = 0.0;
      #endif
      for (int k = 0; k < ENVELOPE_SAMPLES; k++) {
        float dPhase = envelopeSamplePhase(k);
        PocketMaskEval pa = shiftPocketPhase(resA.pocket, aWaveBias, aWaveCos, aWaveSin, resA.liveY, dPhase);
        PocketMaskEval pb = shiftPocketPhase(resB.pocket, aPartnerBias, aPartnerCos, aPartnerSin, resB.liveY, dPhase);
        #ifdef NEURAL_VIOLET_POLISH
        maskSelf += smoothstep(-0.25 * featherSelf, 0.90 * featherSelf, pa.distInsidePx);
        maskPartner += smoothstep(-0.25 * featherPartner, 0.90 * featherPartner, pb.distInsidePx);
        #else
        maskSelf += smoothstep(0.0, featherSelf, pa.distInsidePx);
        maskPartner += smoothstep(0.0, featherPartner, pb.distInsidePx);
        strandYield += mix(0.68, 1.0, smoothstep(0.0, 0.052 * pa.radius + 0.010, pa.minStrandDist));
        #endif
      }
      float envelopeWeight = 1.0 / float(ENVELOPE_SAMPLES);
      maskSelf *= envelopeWeight;
      maskPartner *= envelopeWeight;
      #ifdef NEURAL_VIOLET_POLISH
      // Keep an edge while either end is inside the live pocket; the fragment pass clips it at the wall.
      vEndpointWallMask = max(maskSelf, maskPartner);
      #else
      pocketMask *= strandYield * envelopeWeight;
      vEndpointWallMask = min(maskSelf, maskPartner);
      #endif

      // One shared, very slow breath for the whole web (no per-edge flicker).
      bool animated = uDriftScale > 0.5;
      vLineBreath = animated ? 1.0 + 0.05 * sin(loopedNeuralPhase(uTime, 6.28318530718 / 11.4)) : 1.0;

      // Signal comet: head position along this edge in travel coordinates (0 = entry, 1 = exit).
      // aDriftParams.z = travel coord (0 or 1) + 2 * brightness in tenths; .w = 1 + heat (0 cool, 1 hot).
      float travelCoord = mod(aDriftParams.z, 2.0);
      vEdgeS = travelCoord;
      vSignalHead = -1.0;
      vSignalHeat = 0.0;
      vSignalGain = 0.0;
      vAfterglow = 0.0;
      if (animated && aDriftParams.w > 0.5) {
        float since = signalSince(signalClock(uTime), aDriftParams.x);
        float hopDur = max(aDriftParams.y, 1e-3);
        vSignalHead = since / hopDur;
        vSignalHeat = clamp(aDriftParams.w - 1.0, 0.0, 1.0);
        vSignalGain = (aDriftParams.z - travelCoord) * 0.05;
        // Faint glow that lingers on the whole edge for a moment after the signal has left it.
        vAfterglow = since > hopDur ? exp(-(since - hopDur) / 0.9) * step(since, hopDur + 3.5) : 0.0;
      }
      vec4 clipA = projectionMatrix * resA.pocket.view;
      vec4 clipB = projectionMatrix * resB.pocket.view;
      vec2 ndcDelta = clipB.xy / max(clipB.w, 1e-4) - clipA.xy / max(clipA.w, 1e-4);
      float aspect = projectionMatrix[1][1] / max(projectionMatrix[0][0], 1e-4);
      vEdgeLenPx = max(length(vec2(ndcDelta.x * aspect, ndcDelta.y)) * 0.5 * max(uViewportHeight, 1.0), 1.0);

      // Edge tension: an edge that its two stars have pulled longer than at rest thins out, one they have
      // pushed together brightens a little, so the wandering web reads as elastic rather than sliding.
      float restLen = max(length(aPeerPos - position), 1e-4);
      float liveLen = length(resB.worldPos - resA.worldPos);
      float tension = animated ? clamp(1.0 - 0.45 * (liveLen / restLen - 1.0), 0.78, 1.14) : 1.0;

      vAlpha = aLineStyle.x * pocketMask * tension;
      vHubAccent = aLineStyle.y;
      vStrandY = resA.pocket.strandY;
      vLocalY = resA.liveY;
      vPxPerLocalY = resA.pocket.pxPerLocalY;
      #ifdef NEURAL_VIOLET_POLISH
      vLongitudinal = aRelativeCoord.x;
      #endif
      vFeatherPx = featherSelf;
      vDepth01 = resA.depth01;

      gl_Position = clipA;
    }
  `,
  fragmentShader: `
    uniform float uRestingLineScale;
    uniform vec3 uBaseColor;
    uniform vec3 uMidColor;
    uniform vec3 uHotColor;
    varying float vAlpha;
    varying float vHubAccent;
    varying vec4 vStrandY;
    varying float vLocalY;
    varying float vPxPerLocalY;
    #ifdef NEURAL_VIOLET_POLISH
    varying float vLongitudinal;
    #endif
    varying float vEndpointWallMask;
    varying float vFeatherPx;
    varying float vLineBreath;
    varying float vDepth01;
    varying float vEdgeS;
    varying float vSignalHead;
    varying float vSignalHeat;
    varying float vSignalGain;
    varying float vAfterglow;
    varying float vEdgeLenPx;
    ${SAFE_MAX_GLSL}

    void main() {
      if (vAlpha <= 0.001) discard;

      float lo = -safeMax(safeMax(-vStrandY.x, -vStrandY.y), safeMax(-vStrandY.z, -vStrandY.w));
      float hi =  safeMax(safeMax( vStrandY.x,  vStrandY.y), safeMax( vStrandY.z,  vStrandY.w));
      if (vLocalY <= lo || vLocalY >= hi) discard;
      float fragDistInPx = min(vLocalY - lo, hi - vLocalY) * vPxPerLocalY;
      float fragWallMask = smoothstep(0.0, max(vFeatherPx, 1e-4), fragDistInPx);
      float alphaMask = vAlpha * min(vEndpointWallMask, fragWallMask) * uRestingLineScale;
      if (alphaMask <= 0.001) discard;

      float depth01 = clamp(vDepth01, 0.0, 1.0);
      float frontLift = smoothstep(0.50, 1.0, depth01);
      float depthOpacity = mix(0.45, 1.32, depth01) * (1.0 + 0.20 * frontLift);
      #ifdef NEURAL_VIOLET_POLISH
      float backShell = 1.0 - smoothstep(0.28, 0.64, depth01);
      depthOpacity *= mix(0.80, 1.0, smoothstep(0.24, 0.56, depth01));
      float radius = max(0.5 * (hi - lo), 1e-5);
      float wallNorm = fragDistInPx / max(radius * vPxPerLocalY, 1e-4);
      vec4 strandDist = abs(vLocalY - vStrandY);
      float nearestStrand = min(min(strandDist.x, strandDist.y), min(strandDist.z, strandDist.w));
      float strandPad = 0.052 * radius + 0.010 * smoothstep(0.04, 0.16, vLongitudinal);
      float ribbonClearance = smoothstep(0.0, max(strandPad, 1e-4), nearestStrand);
      // Tighten inward wall margin along tall outer arch crests while keeping inner X-crossing clearance intact.
      float crestWallReach = (1.0 - smoothstep(0.04, 0.14, wallNorm)) * smoothstep(0.42, 0.72, vLongitudinal);
      ribbonClearance = mix(ribbonClearance, 1.0, 0.72 * crestWallReach);
      float pairCross = min(max(strandDist.x, strandDist.y), max(strandDist.z, strandDist.w));
      float crossing = (1.0 - smoothstep(0.025, 0.16, pairCross / radius))
        * smoothstep(0.16, 0.24, vLongitudinal)
        * smoothstep(0.12, 0.35, wallNorm);
      alphaMask *= mix(mix(0.68, 0.88, depth01), 1.0, ribbonClearance)
        * (1.0 - crossing * mix(0.15, 0.05, depth01));
      #endif

      // Short glowing tail just behind the travelling signal (about 30 px), fading after it leaves the edge.
      float trail = 0.0;
      if (vSignalHead >= 0.0) {
        float behindPx = (vSignalHead - vEdgeS) * vEdgeLenPx;
        trail = step(0.0, behindPx) * exp(-behindPx / 30.0) * (1.0 - smoothstep(0.0, 1.2, vSignalHead - 1.0));
      }
      float signalGain = clamp(vSignalGain, 0.0, 1.4);
      trail *= signalGain;
      float afterglow = vAfterglow * signalGain;

      float accent = clamp(vHubAccent, 0.0, 1.0);
      #ifdef NEURAL_VIOLET_POLISH
      float pathway = smoothstep(0.04, 0.31, accent);
      float restBoost = mix(0.95, 1.18, pathway);
      vec3 deepViolet = uBaseColor * 0.94;
      vec3 mutedRoyal = mix(deepViolet, uMidColor, 0.72);
      vec3 backMid = mix(deepViolet, mutedRoyal, mix(0.24, 0.82, depth01) + 0.16 * pathway);
      vec3 lineCol = mix(backMid, deepViolet, 0.34 * backShell);
      vec3 frontTint = mix(uMidColor, uHotColor, 0.28);
      float alphaCap = mix(0.26, 0.38, frontLift);
      #else
      float restBoost = 0.98 + 0.16 * accent;
      vec3 deepShadow = uBaseColor * 0.95;
      vec3 mutedMid = mix(deepShadow, uMidColor, 0.74);
      vec3 lineCol = mix(deepShadow, mutedMid, mix(0.24, 0.82, depth01) + 0.16 * accent);
      float alphaCap = mix(0.27, 0.40, frontLift);
      #endif

      #ifdef NEURAL_VIOLET_POLISH
      vec3 signalHot = mix(uHotColor, frontTint, 0.20);
      lineCol = mix(lineCol, mix(uMidColor, signalHot, vSignalHeat), 0.72 * trail);
      lineCol = mix(lineCol, mix(uBaseColor, uMidColor, 0.55 + 0.45 * vSignalHeat), 0.40 * afterglow);
      alphaCap = mix(mix(alphaCap, 0.45, min(afterglow, 1.0)), 0.74, min(trail, 1.0));
      #else
      lineCol = mix(lineCol, mix(uMidColor, uHotColor, vSignalHeat), 0.75 * trail);
      lineCol = mix(lineCol, mix(uBaseColor, uMidColor, 0.55 + 0.45 * vSignalHeat), 0.40 * afterglow);
      alphaCap = mix(mix(alphaCap, 0.46, min(afterglow, 1.0)), 0.76, min(trail, 1.0));
      #endif
      float restingVisibility = mix(0.76, 0.96, smoothstep(0.06, 0.88, depth01));
      float lineVisibility = restingVisibility + 4.2 * trail + 1.6 * afterglow;
      float outAlpha = clamp(alphaMask * depthOpacity * restBoost * vLineBreath * lineVisibility, 0.0, alphaCap);
      if (outAlpha <= 0.001) discard;
      gl_FragColor = vec4(lineCol, outAlpha);
    }
  `,
};

const NeuralPointShader = {
  vertexShader: `
    attribute vec4 aPointStyle;
    // Nodes: [arrival 1, arrival 2, -, -] in the signal cycle (-1 = none).
    // Signals: [hop start, hop duration, first-hop flag, last-hop flag].
    attribute vec4 aDriftParams;
    // Signal sprites only: hop end rest position, [rest local y, z0, radius, u] and wave strands.
    attribute vec3 aPeerPos;
    attribute vec4 aPeerCyl;
    attribute vec4 aPartnerBias;
    attribute vec4 aPartnerCos;
    attribute vec4 aPartnerSin;
    uniform vec2 uGlowIntensityPair;
    uniform vec2 uNodeScalePair;
    uniform float uTime;
    uniform float uDriftScale;
    varying float vAlpha;
    varying float vTier;
    varying float vTwinkle;
    varying float vBreath;
    varying float vFlash;
    varying float vHeat;
    varying float vDepth01;
    #ifdef NEURAL_VIOLET_POLISH
    varying vec4 vPointWall;
    varying float vHubStrandDamp;
    #endif
    ${POCKET_MASK_GLSL}
    ${NEURAL_3D_TRANSFORM_GLSL}
    ${SIGNAL_TIMING_GLSL}

    void hidePoint() {
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }

    void main() {
      float wingSide = aPocketFrame.w;
      bool animated = uDriftScale > 0.5;
      float glowIntensity = mix(uGlowIntensityPair.x, uGlowIntensityPair.y, wingSide);
      float nodeScale = mix(uNodeScalePair.x, uNodeScalePair.y, wingSide);
      float safeDpr = clamp(uPixelRatio, 1.0, 2.5);
      vTier = aPointStyle.z;
      vBreath = 0.5;
      vFlash = 0.0;
      vHeat = 0.0;
      #ifdef NEURAL_VIOLET_POLISH
      vPointWall = vec4(0.0, 1.0, 1e3, 1e3);
      vHubStrandDamp = 0.0;
      #endif

      NeuralTransformResult res = applyNeural3DTransform(
        position,
        aPocketFrame.x,
        aRelativeCoord.z * aPocketFrame.z,
        aPocketFrame.z,
        aRelativeCoord.x,
        aRelativeCoord.w,
        aWaveBias,
        aWaveCos,
        aWaveSin,
        wingSide,
        uTime,
        uDriftScale
      );

      if (vTier < -1.5) {
        // Travelling signal: rides the hop edge between its two flowing endpoints.
        if (!animated) { hidePoint(); return; }
        float since = signalSince(signalClock(uTime), aDriftParams.x);
        float hopDur = max(aDriftParams.y, 1e-3);
        if (since >= hopDur) { hidePoint(); return; }
        float s = since / hopDur;
        NeuralTransformResult resB = applyNeural3DTransform(
          aPeerPos,
          aPeerCyl.x,
          aPeerCyl.y,
          aPeerCyl.z,
          aPeerCyl.w,
          aPointStyle.w,
          aPartnerBias,
          aPartnerCos,
          aPartnerSin,
          wingSide,
          uTime,
          uDriftScale
        );
        vec4 strandY = mix(res.pocket.strandY, resB.pocket.strandY, s);
        float lo = -safeMax(safeMax(-strandY.x, -strandY.y), safeMax(-strandY.z, -strandY.w));
        float hi =  safeMax(safeMax( strandY.x,  strandY.y), safeMax( strandY.z,  strandY.w));
        float liveY = mix(res.liveY, resB.liveY, s);
        float insidePx = min(liveY - lo, hi - liveY) * mix(res.pocket.pxPerLocalY, resB.pocket.pxPerLocalY, s);
        if (insidePx <= 0.0) { hidePoint(); return; }
        vec4 view = mix(res.pocket.view, resB.pocket.view, s);
        float depth01 = mix(res.depth01, resB.depth01, s);
        float fadeIn = aDriftParams.z > 0.5 ? smoothstep(0.0, 0.35, s) : 1.0;
        float fadeOut = aDriftParams.w > 0.5 ? 1.0 - smoothstep(0.65, 1.0, s) : 1.0;
        float persp = clamp(8.0 / max(-view.z, 1e-4), 0.75, 1.25);
        // aPointStyle.x = size in quarter pixels with the heat in its fraction; .y = brightness.
        float sizeCode = aPointStyle.x;
      float signalCss = floor(sizeCode) * 0.25 * nodeScale * persp * mix(0.80, 1.10, depth01);
        vHeat = clamp(fract(sizeCode) / 0.99, 0.0, 1.0);
        vDepth01 = depth01;
        vTwinkle = 1.0;
        vAlpha = 1.12 * aPointStyle.y * glowIntensity * mix(0.45, 1.0, depth01) * fadeIn * fadeOut
          * smoothstep(0.0, 4.0, insidePx) * flowPocketVisibility();
        if (vAlpha <= 0.001) { hidePoint(); return; }
        gl_PointSize = min(signalCss * safeDpr, 24.0);
        gl_Position = projectionMatrix * view;
        return;
      }

      float depth01 = res.depth01;
      float depthCue = vTier > 1.5
        ? mix(0.47, 1.08, depth01)
        : mix(0.44, 1.06, depth01);
      #ifdef NEURAL_VIOLET_POLISH
      depthCue *= mix(0.95, 1.04, smoothstep(0.26, 0.72, depth01));
      if (vTier >= -0.5 && vTier < 0.5) depthCue *= mix(0.90, 1.06, smoothstep(0.28, 0.76, depth01));
      else if (vTier < -0.5) depthCue *= mix(0.74, 1.06, smoothstep(0.28, 0.76, depth01));
      #endif
      float depthSize = vTier > 1.5
        ? mix(0.78, 1.12, depth01)
        : mix(0.72, 1.12, depth01);
      float funnel = vTier > 1.5
        ? mix(0.58, 1.0, pocketEase((aRelativeCoord.x - 0.14) / 0.24))
        : mix(0.76, 1.0, pocketEase((aRelativeCoord.x - 0.06) / 0.20));
      float persp = clamp(8.0 / max(-res.pocket.view.z, 1e-4), 0.75, 1.25);
      float minFloor = vTier < 1.5 ? (vTier < 0.5 ? 1.0 : 1.15) : 0.0;
      // Sky-like depth: stars on the near side of the shell are bigger and brighter, far ones small and faint.
      // Hubs keep most of their presence and the faint dust is eased so it never disappears.
      #ifdef NEURAL_VIOLET_POLISH
      float depthN = clamp((depth01 - 0.28) / 0.72, 0.0, 1.0);
      #else
      float depthN = depth01;
      #endif
      float depthNear = pow(depthN, 1.5);
      float tierContrast = ${NEURAL_DEPTH_CONTRAST.toFixed(3)} * (vTier > 1.5 ? 0.6 : (vTier < 0.0 ? 0.5 : 1.0));
      float depthBrightX = mix(1.0 - 0.32 * tierContrast, 1.0 + 0.42 * tierContrast, depthNear);
      float depthSizeX = mix(1.0 - 0.18 * tierContrast, 1.0 + 0.30 * tierContrast, depthNear);
      float tierSizeScale = vTier > 1.5 ? 0.96 : (vTier > 0.5 ? 0.72 : 0.74);
      float targetCss = max(minFloor, aPointStyle.x * tierSizeScale * nodeScale * funnel * persp * depthSize * depthSizeX);
      #ifdef NEURAL_VIOLET_POLISH
      float maxTierCss = vTier > 1.5 ? 12.8 : (vTier < 0.0 ? 2.0 : (vTier < 0.5 ? 2.8 : 5.4));
      #else
      float maxTierCss = vTier > 1.5 ? 13.2 : (vTier < 0.5 ? 2.8 : 5.6);
      #endif
      float pointCss = clamp(targetCss, 0.0, maxTierCss);

      // The wall mask and strand damping follow the sweeping ribbon strands. Evaluated at a single instant
      // they flip stars on and off every time a strand passes; averaged over a short window of the wave
      // cycle (about +/-0.3 s) the same masks fade stars in and out, and the fragment wall clip still keeps
      // the sprite edge crisp against the ribbon.
      float pocketMask = 0.0;
      float strandYield = 0.0;
      #ifdef NEURAL_VIOLET_POLISH
      float hubOverlapSum = 0.0;
      #endif
      for (int k = 0; k < ENVELOPE_SAMPLES; k++) {
        PocketMaskEval pk = shiftPocketPhase(res.pocket, aWaveBias, aWaveCos, aWaveSin, res.liveY, envelopeSamplePhase(k));
        float wallEdgePx = vTier > 1.5
          ? (0.24 * pointCss + 0.8)
          : (0.14 * pointCss - min(1.2, 0.015 * pk.halfHeightPx));
        float featherPx = vTier > 1.5
          ? clamp(0.08 * pk.halfHeightPx, 5.0, 11.0)
          : clamp(0.065 * pk.halfHeightPx, 4.0, 9.5);
        #ifdef NEURAL_VIOLET_POLISH
        // Clip the sprite in the fragment shader and fade junction centers with their wires.
        wallEdgePx = vTier > 1.5 ? min(0.45, 0.025 * pk.halfHeightPx) : 0.0;
        featherPx = neuralWallFeatherPx(pk.halfHeightPx);
        #endif
        pocketMask += smoothstep(wallEdgePx, wallEdgePx + featherPx, pk.distInsidePx);
        #ifdef NEURAL_VIOLET_POLISH
        vec4 ptStrandDist = abs(res.liveY - pk.strandY);
        float ptPairCross = min(max(ptStrandDist.x, ptStrandDist.y), max(ptStrandDist.z, ptStrandDist.w));
        float ptWallNorm = pk.distInsidePx / max(pk.halfHeightPx, 1e-4);
        float ptCrestReach = (1.0 - smoothstep(0.04, 0.14, ptWallNorm)) * smoothstep(0.42, 0.72, aRelativeCoord.x);
        if (vTier > 1.5) {
          float strandBand = 0.115 * pk.radius + 0.018;
          float strandProx = 1.0 - smoothstep(0.0, strandBand, pk.minStrandDist);
          float crossProx = (1.0 - smoothstep(0.03, 0.22, ptPairCross / max(pk.radius, 1e-4)))
            * smoothstep(0.14, 0.24, aRelativeCoord.x)
            * smoothstep(0.10, 0.32, ptWallNorm);
          float hubOverlap = clamp(max(strandProx, 0.88 * crossProx) * (1.0 - 0.45 * ptCrestReach), 0.0, 1.0);
          hubOverlapSum += hubOverlap;
          strandYield += mix(1.0, 0.34, hubOverlap);
        } else {
          strandYield += mix(
            mix(0.72, 1.0, smoothstep(0.0, 0.058 * pk.radius + 0.012, pk.minStrandDist)),
            1.0,
            0.65 * ptCrestReach
          );
        }
        #else
        strandYield += vTier > 1.5
          ? mix(0.80, 1.0, smoothstep(0.0, 0.055 * pk.radius + 0.012, pk.minStrandDist))
          : mix(0.72, 1.0, smoothstep(0.0, 0.058 * pk.radius + 0.012, pk.minStrandDist));
        #endif
      }
      float envelopeWeight = 1.0 / float(ENVELOPE_SAMPLES);
      pocketMask *= envelopeWeight;
      strandYield *= envelopeWeight;
      #ifdef NEURAL_VIOLET_POLISH
      vHubStrandDamp = hubOverlapSum * envelopeWeight;
      #endif

      // One shared slow breath for the whole web, plus a flash when a signal passes through this node.
      vTwinkle = animated ? 1.0 + 0.05 * sin(loopedNeuralPhase(uTime, 6.28318530718 / 9.6)) : 1.0;
      float flash = (animated && vTier > -0.5) ? nodeFlash(signalClock(uTime), aDriftParams) : 0.0;
      vFlash = flash;
      vDepth01 = depth01;

      vAlpha = aPointStyle.y * glowIntensity * depthCue * flowPocketVisibility() * pocketMask * strandYield;
      if (vTier < -0.5) vAlpha *= mix(0.23, 0.51, depth01);
      else if (vTier <= 0.5) vAlpha *= mix(0.34, 0.74, depth01);
      else if (vTier <= 1.5) vAlpha *= mix(0.56, 0.98, smoothstep(0.30, 0.95, depth01));
      else vAlpha *= mix(1.10, 1.85, smoothstep(0.36, 0.95, depth01));
      vAlpha *= depthBrightX;
      vAlpha *= 1.0 + 0.85 * flash;

      if (pointCss <= 0.05 || vAlpha <= 0.001) {
        gl_PointSize = 0.0;
        vAlpha = 0.0;
      } else {
        gl_PointSize = min(pointCss * (1.0 + 0.25 * flash) * safeDpr, 40.0);
      }
      #ifdef NEURAL_VIOLET_POLISH
      float spriteCss = max(gl_PointSize / safeDpr, 1e-4);
      vec2 wallDistance = vec2(res.liveY - res.pocket.lo, res.pocket.hi - res.liveY);
      vPointWall = vec4(res.pocket.axisScreenDir, wallDistance * res.pocket.pxPerLocalY / spriteCss);
      #endif

      gl_Position = projectionMatrix * res.pocket.view;
    }
  `,
  fragmentShader: `
    uniform vec3 uBaseColor;
    uniform vec3 uMidColor;
    uniform vec3 uHotColor;
    varying float vAlpha;
    varying float vTier;
    varying float vTwinkle;
    varying float vBreath;
    varying float vFlash;
    varying float vHeat;
    varying float vDepth01;
    #ifdef NEURAL_VIOLET_POLISH
    varying vec4 vPointWall;
    varying float vHubStrandDamp;
    #endif

    void main() {
      if (vAlpha <= 0.001) discard;
      vec2 p = gl_PointCoord - 0.5;
      float r2 = dot(p, p);
      if (r2 >= 0.25) discard;
      float cutoff = 1.0 - smoothstep(0.11, 0.25, r2);

      if (vTier < -1.5) {
        // Travelling signal: crisp hot core with a tight halo, popping cleanly out of the dark pocket.
        float core = exp(-72.0 * r2);
        float halo = exp(-22.0 * r2) * 0.24 * cutoff;
        #ifdef NEURAL_VIOLET_POLISH
        vec3 sigHot = mix(uHotColor, vec3(1.0), 0.20);
        vec3 col = mix(mix(uMidColor, sigHot, 0.85 * vHeat), sigHot, clamp(0.20 + 0.80 * core, 0.0, 1.0));
        float signalCap = 0.82;
        #else
        vec3 col = mix(mix(uMidColor, uHotColor, 0.85 * vHeat), uHotColor, clamp(0.20 + 0.80 * core, 0.0, 1.0));
        float signalCap = 0.84;
        #endif
        gl_FragColor = vec4(col, clamp(vAlpha * (1.05 * core + halo), 0.0, signalCap));
        return;
      }

      #ifdef NEURAL_VIOLET_POLISH
      float wallOffset = dot(vec2(p.x, -p.y), vPointWall.xy);
      float wallClearance = min(vPointWall.z + wallOffset, vPointWall.w - wallOffset);
      if (wallClearance <= 0.0) discard;
      float wallMask = smoothstep(0.0, 0.08, wallClearance);
      #endif
      float breath = clamp(vBreath, 0.0, 1.0);
      float peakCool = smoothstep(0.50, 1.0, breath);
      float troughDeep = 1.0 - smoothstep(0.0, 0.50, breath);
      float flash = clamp(vFlash, 0.0, 1.0);
      float wakeLift = 1.0 + 0.30 * flash;
      float wakeTint = flash * 0.30;
      float depth01 = clamp(vDepth01, 0.0, 1.0);
      #ifdef NEURAL_VIOLET_POLISH
      float frontFocus = smoothstep(0.42, 0.96, depth01);
      float backDeep = 1.0 - smoothstep(0.24, 0.72, depth01);
      float frontSpec = smoothstep(0.58, 1.0, depth01);
      float depthHotScale = mix(0.40, 1.12, frontFocus);
      if (vTier < 1.5) depthHotScale *= vTier > 0.5 ? 0.76 : 0.42;
      vec3 nodeDeepViolet = uBaseColor * mix(0.92, 0.68, backDeep);
      vec3 nodeMidViolet = mix(nodeDeepViolet, uMidColor, 0.82);
      vec3 nodeFrontTint = mix(uHotColor, vec3(0.92, 0.86, 1.0), 0.25);
      #else
      float frontFocus = smoothstep(0.25, 0.92, depth01);
      float backDeep = 1.0 - smoothstep(0.05, 0.65, depth01);
      float depthHotScale = mix(0.45, 1.10, frontFocus);
      #endif

      if (vTier > 1.5) {
        // Tier 1: Razor-sharp pinpoint core with tight, disciplined theme-tinted halo
        float core = exp(-135.0 * r2);
        float bloom = exp(-42.0 * r2) * 0.58;
        float halo = exp(-18.0 * r2) * 0.17 * cutoff;
        float glint = (exp(-980.0 * p.x * p.x - 52.0 * p.y * p.y)
          + exp(-980.0 * p.y * p.y - 52.0 * p.x * p.x)) * 0.24 * cutoff;
        #ifdef NEURAL_VIOLET_POLISH
        float strandDamp = clamp(vHubStrandDamp, 0.0, 1.0);
        bloom *= mix(1.0, 0.52, strandDamp);
        halo *= mix(1.0, 0.38, strandDamp);
        glint *= mix(1.0, 0.35, strandDamp);
        vec3 hubHaloViolet = mix(uBaseColor, uMidColor, 0.82);
        vec3 hubVioletWhite = mix(uHotColor, vec3(0.99, 0.98, 1.0), 0.55);
        float midMix = clamp(bloom * 1.15 + halo * 0.65 + 0.30 - 0.18 * troughDeep - 0.34 * backDeep, 0.0, 1.0);
        vec3 col = mix(nodeDeepViolet, hubHaloViolet, midMix);
        col = mix(col, mix(hubHaloViolet, hubVioletWhite, 0.30), 0.22 * frontSpec);
        float hotWeight = clamp(
          ((core * 1.95 + glint * 0.72) * (1.0 - 0.20 * troughDeep) + (core * 0.45 + bloom * 0.16) * peakCool + core * wakeTint) * depthHotScale,
          0.0,
          mix(0.62, 0.98, frontFocus) + 0.06 * flash
        ) * mix(1.0, 0.64, strandDamp);
        col = mix(col, hubVioletWhite, hotWeight);
        float light = (core * 1.32 + bloom * 0.68 + halo * 0.78 + glint * 0.75) * vTwinkle * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, (mix(0.62, 0.98, frontFocus) + 0.06 * flash) * mix(1.0, 0.68, strandDamp)));
        #else
        float midMix = clamp(bloom * 1.15 + halo * 0.65 + 0.30 - 0.18 * troughDeep - 0.32 * backDeep, 0.0, 1.0);
        vec3 col = mix(uBaseColor, uMidColor, midMix);
        float hotWeight = clamp(
          ((core * 1.95 + glint * 0.72) * (1.0 - 0.20 * troughDeep) + (core * 0.45 + bloom * 0.16) * peakCool + core * wakeTint) * depthHotScale,
          0.0,
          0.98
        );
        col = mix(col, uHotColor, hotWeight);
        float light = (core * 1.30 + bloom * 0.64 + halo * 0.76 + glint * 0.72) * vTwinkle * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, 0.98));
        #endif
      } else if (vTier > 0.5) {
        // Tier 2: Crisp micro-pinpoint junction (tight falloff, legible web anchor)
        #ifdef NEURAL_VIOLET_POLISH
        float core = exp(-88.0 * r2) * 0.96;
        float bloom = exp(-34.0 * r2) * 0.11 * cutoff;
        vec3 col = mix(nodeDeepViolet, nodeMidViolet, clamp(0.54 + core * 0.44 - 0.18 * troughDeep - 0.30 * backDeep, 0.0, 1.0));
        col = mix(col, nodeFrontTint, 0.18 * frontSpec);
        col = mix(col, nodeFrontTint, clamp((core * (0.28 + 0.22 * peakCool - 0.10 * troughDeep) + core * wakeTint) * depthHotScale, 0.0, 0.46 + 0.25 * flash));
        float light = (core * 1.18 + bloom * 0.58) * vTwinkle * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, 0.76 + 0.20 * flash));
        #else
        float core = exp(-88.0 * r2) * 0.96;
        float bloom = exp(-34.0 * r2) * 0.11 * cutoff;
        vec3 col = mix(uBaseColor, uMidColor, clamp(0.54 + core * 0.44 - 0.20 * troughDeep - 0.28 * backDeep, 0.0, 1.0));
        col = mix(col, uHotColor, clamp((core * (0.28 + 0.22 * peakCool - 0.10 * troughDeep) + core * wakeTint) * depthHotScale, 0.0, 0.46 + 0.25 * flash));
        float light = (core * 1.18 + bloom * 0.58) * vTwinkle * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, 0.76 + 0.20 * flash));
        #endif
      } else {
        // Tier 3: Crisp micro-pinpoint dust (clear dot, zero fuzzy orb bloom)
        #ifdef NEURAL_VIOLET_POLISH
        float core = exp(-54.0 * r2) * 0.94 * cutoff;
        vec3 col = mix(nodeDeepViolet, nodeMidViolet, clamp(0.50 + core * 0.46 - 0.16 * troughDeep - 0.30 * backDeep, 0.0, 1.0));
        if (vTier > -0.5) col = mix(col, nodeFrontTint, 0.14 * frontSpec);
        col = mix(col, nodeFrontTint, clamp(core * (0.18 * peakCool + wakeTint) * depthHotScale, 0.0, 0.26 + 0.20 * flash));
        float light = core * mix(0.92, 1.48, (vTwinkle - 0.55) / 0.70) * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, 0.62 + 0.18 * flash));
        #else
        float core = exp(-54.0 * r2) * 0.94 * cutoff;
        vec3 col = mix(uBaseColor, uMidColor, clamp(0.50 + core * 0.46 - 0.16 * troughDeep - 0.28 * backDeep, 0.0, 1.0));
        col = mix(col, uHotColor, clamp(core * (0.18 * peakCool + wakeTint) * depthHotScale, 0.0, 0.26 + 0.20 * flash));
        float light = core * mix(0.92, 1.48, (vTwinkle - 0.55) / 0.70) * wakeLift;
        gl_FragColor = vec4(col, clamp(vAlpha * light, 0.0, 0.62 + 0.18 * flash));
        #endif
      }
      // Atmospheric perspective: far stars desaturate into native shadow hue (no blue shift), near stars warm to white.
      #ifdef NEURAL_VIOLET_POLISH
      float depthN = clamp((depth01 - 0.28) / 0.72, 0.0, 1.0);
      #else
      float depthN = depth01;
      #endif
      float depthContrast = ${NEURAL_DEPTH_CONTRAST.toFixed(3)};
      float farAmt = (1.0 - smoothstep(0.0, 0.7, depthN)) * depthContrast * 0.55;
      float starLum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(starLum), uBaseColor, 0.45) * 0.88, farAmt);
      float nearAmt = smoothstep(0.55, 1.0, depthN) * depthContrast * (vTier > 1.5 ? 0.22 : 0.10);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.98, 0.96, 1.0), nearAmt);
      #ifdef NEURAL_VIOLET_POLISH
      gl_FragColor.a *= wallMask;
      #endif
    }
  `,
};
const NeuralHazeShader = {
  vertexShader: `
    attribute vec2 aHazeStyle;
    uniform vec2 uHazeGlowPair;
    uniform vec2 uNodeScalePair;
    uniform float uTime;
    uniform float uDriftScale;
    varying float vAlpha;
    varying vec2 vLoHiLocal;
    varying float vCenterYLocal;
    varying float vHazeCss;
    varying float vLocalYPerCss;
    varying vec2 vAxisScreenDir;
    varying float vWallPadLocal;
    varying float vFeatherLocal;
    ${POCKET_MASK_GLSL}
    void main() {
      float wingSide = aPocketFrame.w;
      PocketMaskEval p = evalStaticPocketMask(position, aPocketFrame.x);
      float hazeGlow = mix(uHazeGlowPair.x, uHazeGlowPair.y, wingSide);
      float nodeScale = mix(uNodeScalePair.x, uNodeScalePair.y, wingSide);
      #ifdef NEURAL_VIOLET_POLISH
      float outerFadeHaze = 1.0 - pocketEase((aRelativeCoord.x - 0.925) / 0.070);
      float outerArchMask = 1.0 - 0.14 * smoothstep(0.82, 0.98, abs(aRelativeCoord.y));
      #else
      float outerFadeHaze = 1.0 - pocketEase((aRelativeCoord.x - 0.88) / 0.11);
      float outerArchMask = 1.0 - 0.22 * smoothstep(0.78, 0.98, abs(aRelativeCoord.y));
      #endif
      float persp = clamp(8.0 / max(-p.view.z, 1e-4), 0.75, 1.25);
      float funnelHalfHeightPx = aPocketFrame.z * p.pxPerLocalY;
      float targetHazeCss = clamp(funnelHalfHeightPx * 1.06, 18.0, 74.0) * aHazeStyle.x * nodeScale * persp;
      float hazeCss = clamp(targetHazeCss, 0.0, 76.0);
      float tipMask = smoothstep(0.025, 0.11, p.radius);
      vAlpha = aHazeStyle.y * hazeGlow * flowPocketVisibility() * outerFadeHaze * outerArchMask * tipMask;
      #ifdef NEURAL_VIOLET_POLISH
      vAlpha *= mix(0.96, 0.86, smoothstep(0.52, 0.94, aRelativeCoord.x));
      #endif

      // Ultra-slow buoyant mist drift (~2-3 CSS px over 10-14s cycles), strictly bounded by live [lo, hi] wall mask
      vec2 mistOffsetCss = vec2(0.0);
      if (uDriftScale > 0.5) {
        float tipMistDamp = smoothstep(0.08, 0.16, aRelativeCoord.x);
        float outerMistDamp = 1.0 - smoothstep(0.90, 0.96, aRelativeCoord.x);
        float mistDamp = tipMistDamp * outerMistDamp;
        if (mistDamp > 0.001) {
          float phaseX = aRelativeCoord.x * 19.7 + aRelativeCoord.y * 7.3 + wingSide * 2.3;
          float phaseY = aRelativeCoord.y * 17.1 + aRelativeCoord.z * 11.3 + aHazeStyle.x * 14.2;
          float freqScale = 0.86 + 0.28 * fract(aRelativeCoord.x * 37.0 + aRelativeCoord.y * 19.0);
          #ifdef NEURAL_VIOLET_POLISH
          float thetaX = loopedNeuralPhase(uTime, 0.49 * freqScale) + phaseX;
          float thetaY = loopedNeuralPhase(uTime, 0.56 * freqScale) + phaseY;
          float swayX = loopedNeuralPhase(uTime, 0.56 * 0.65 * freqScale) + 0.65 * phaseY;
          float swayY = loopedNeuralPhase(uTime, 0.49 * 0.55 * freqScale) + 0.55 * phaseX;
          #else
          float tMist = mod(uTime, 240.0);
          float thetaX = tMist * (0.49 * freqScale) + phaseX;
          float thetaY = tMist * (0.56 * freqScale) + phaseY;
          float swayX = thetaY * 0.65;
          float swayY = thetaX * 0.55;
          #endif
          float dx = sin(thetaX) * 0.72 + cos(swayX) * 0.28;
          float dy = cos(thetaY) * 0.76 + sin(swayY) * 0.24;
          mistOffsetCss = vec2(dx, dy) * (2.6 * mistDamp);
        }
      }

      float viewDepth = max(-p.view.z, 1e-4);
      float worldPerPx = viewDepth / (projectionMatrix[1][1] * 0.5 * max(uViewportHeight, 1.0));
      float localYPerCss = 1.0 / max(p.pxPerLocalY, 1e-4);
      float driftedCenterY = aPocketFrame.x + dot(mistOffsetCss, p.axisScreenDir) * localYPerCss;
      float driftedDistInsidePx = min(driftedCenterY - p.lo, p.hi - driftedCenterY) * p.pxPerLocalY;

      vLoHiLocal = vec2(p.lo, p.hi);
      vCenterYLocal = driftedCenterY;
      vHazeCss = hazeCss;
      vLocalYPerCss = localYPerCss;
      vAxisScreenDir = p.axisScreenDir;
      #ifdef NEURAL_VIOLET_POLISH
      vWallPadLocal = 0.0;
      vFeatherLocal = clamp(0.055 * p.radius, 0.010, 0.048);
      #else
      vWallPadLocal = -min(0.018, 0.032 * p.radius);
      vFeatherLocal = clamp(0.075 * p.radius, 0.014, 0.068);
      #endif

      float safeDpr = clamp(uPixelRatio, 1.0, 2.5);
      if (hazeCss <= 0.05 || vAlpha <= 0.0005 || driftedDistInsidePx + 0.5 * hazeCss <= -6.0) {
        gl_PointSize = 0.0;
        vAlpha = 0.0;
      } else {
        gl_PointSize = min(hazeCss * safeDpr, 160.0);
      }
      #ifdef NEURAL_VIOLET_POLISH
      vHazeCss = gl_PointSize / safeDpr;
      #endif
      vec4 mistView = p.view + vec4(mistOffsetCss * worldPerPx, 0.0, 0.0);
      gl_Position = projectionMatrix * mistView;
    }
  `,
  fragmentShader: `
    uniform vec3 uHazeColor;
    uniform float uHazeAlphaCap;
    varying float vAlpha;
    varying vec2 vLoHiLocal;
    varying float vCenterYLocal;
    varying float vHazeCss;
    varying float vLocalYPerCss;
    varying vec2 vAxisScreenDir;
    varying float vWallPadLocal;
    varying float vFeatherLocal;
    void main() {
      if (vAlpha <= 0.0005) discard;
      vec2 p = gl_PointCoord - 0.5;
      float r2 = dot(p, p);
      if (r2 >= 0.25) discard;
      vec2 offsetCss = vec2(p.x, -p.y) * vHazeCss;
      float fragYLocal = vCenterYLocal + dot(offsetCss, vAxisScreenDir) * vLocalYPerCss;
      float distInLocal = min(fragYLocal - vLoHiLocal.x, vLoHiLocal.y - fragYLocal);
      float lensMask = smoothstep(vWallPadLocal, vWallPadLocal + max(vFeatherLocal, 1e-4), distInLocal);
      if (lensMask <= 0.001) discard;
      float falloff = exp(-8.5 * r2) * (1.0 - smoothstep(0.05, 0.25, r2));
      gl_FragColor = vec4(uHazeColor, min(vAlpha * falloff * lensMask, uHazeAlphaCap));
      #include <colorspace_fragment>
    }
  `,
}

/**
 * NeuralNetworkField:
 * Merges both left/right wings and all depth tiers into at most 3 total draw calls
 * (1 Localized Haze Points, 1 Non-Indexed LineSegments, 1 Star Constellation Points) with
 * zero per-frame CPU rasterization, zero DataTexture cutouts, and in-place uniform updates.
 */
export const NeuralNetworkField = memo(function NeuralNetworkField({
  themeConfig = {},
  baseGlowIntensity,
  nodeScale = 1.0,
  innerFade = 0.04,
  side = 'left',
}) {
  if (side === 'right') {
    return null
  }

  return (
    <MergedNeuralNetworkField
      themeConfig={themeConfig}
      baseGlowIntensity={baseGlowIntensity}
      nodeScale={nodeScale}
      innerFade={innerFade}
    />
  )
})

// Uniform-only and rigid-transform keys never alter local-space neural geometry
const GEOMETRY_EXCLUDED_KEYS = new Set([
  'glowIntensity',
  'wireOpacity',
  'nodeScale',
  'innerFade',
  'xOffset',
  'yOffset',
  'zOffset',
  'tiltZ',
  'pitchX',
])

const TRANSFORM_KEYS = [
  'xOffset',
  'yOffset',
  'zOffset',
  'tiltZ',
  'pitchX',
  'yawY',
  'lengthMultiplier',
  'breadthMultiplier',
  'depthMultiplier',
  'innerExtension',
  'innerGap',
  'outerExtension',
  'outerXOffset',
]

function buildGeometryKey(config) {
  return JSON.stringify(
    Object.entries(config)
      .filter(([key]) => !GEOMETRY_EXCLUDED_KEYS.has(key))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  )
}

function buildTransformKey(config) {
  return TRANSFORM_KEYS.map((k) => config[k] ?? '').join(':')
}

const MergedNeuralNetworkField = memo(function MergedNeuralNetworkField({
  themeConfig = {},
  baseGlowIntensity,
  nodeScale = 1.0,
  innerFade = 0.04,
}) {
  const { viewport, scene, gl, camera, size: canvasSize } = useThree()
  const flowTrigUniform = useContext(FlowTrigContext)
  const timeUniform = useContext(NeuralTimeContext)
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getServerReducedMotion
  )
  const glow = themeConfig.glowIntensity ?? 1.0
  const primaryWire = themeConfig.primaryWire || '#2563eb'
  const secondaryWire = themeConfig.secondaryWire || primaryWire
  const connectionNode = themeConfig.connectionNode || primaryWire
  const particleColor = themeConfig.particle || connectionNode
  const highlightNode = themeConfig.highlightNode || '#ffffff'
  const neuralHazeColor = themeConfig.neuralHazeColor || ''
  const neuralBaseColor = themeConfig.neuralBaseColor || ''
  const neuralMidColor = themeConfig.neuralMidColor || ''
  const neuralHotColor = themeConfig.neuralHotColor || ''
  const isViolet = neuralBaseColor === VIOLET_WIRE_CONFIG.neuralBaseColor
    && neuralMidColor === VIOLET_WIRE_CONFIG.neuralMidColor
    && neuralHotColor === VIOLET_WIRE_CONFIG.neuralHotColor
  const neuralHazeScale = themeConfig.neuralHazeScale ?? 0.30
  const neuralHazeAlphaCap = themeConfig.neuralHazeAlphaCap ?? 0.012
  const neuralLineScale = themeConfig.neuralLineScale ?? 0.66
  const neuralPointScale = themeConfig.neuralPointScale ?? 0.68

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.__neuralRenderer = gl
    return () => {
      if (window.__neuralRenderer === gl) delete window.__neuralRenderer
    }
  }, [gl])

  const wireframeCtx = useWireframeConfig()
  const leftConfig = wireframeCtx.leftConfig
  const rightConfig = wireframeCtx.rightConfig

  const leftKey = buildGeometryKey(leftConfig)
  const rightKey = buildGeometryKey(rightConfig)
  const leftTransformKey = buildTransformKey(leftConfig)
  const rightTransformKey = buildTransformKey(rightConfig)
  const vpWidth = viewport.width
  const { width: canvasWidth, height: canvasHeight } = canvasSize

  // 1. Generate left wing independently (nodeScale & innerFade are uniform-only!)
  const leftFieldData = useMemo(() => {
    const t0 = performance.now()
    const { aspect, xScale } = wingProjection(vpWidth, leftConfig)
    const field = generateRefinedNeuralField('left', H_VAL, leftConfig, aspect, xScale, isViolet)
    return {
      field,
      dt: performance.now() - t0,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftKey, vpWidth, isViolet])

  // 2. Generate right wing independently
  const rightFieldData = useMemo(() => {
    const t0 = performance.now()
    const { aspect, xScale } = wingProjection(vpWidth, rightConfig)
    const field = generateRefinedNeuralField('right', H_VAL, rightConfig, aspect, xScale, isViolet)
    return {
      field,
      dt: performance.now() - t0,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rightKey, vpWidth, isViolet])

  useEffect(() => () => disposeNeuralField(leftFieldData.field), [leftFieldData])
  useEffect(() => () => disposeNeuralField(rightFieldData.field), [rightFieldData])

  // 3. Merge both wings into 3 single draw-call BufferGeometries
  const mergedGeometries = useMemo(() => {
    const mergeStarted = performance.now()
    const leftField = leftFieldData.field
    const rightField = rightFieldData.field

    const layoutLeft = calculateRibbonLayout(vpWidth, leftConfig)
    const layoutRight = calculateRibbonLayout(vpWidth, rightConfig)

    const matLeft = getRibbonMatrix({ ...leftConfig, side: 'left' }, layoutLeft)
    const matRight = getRibbonMatrix({ ...rightConfig, side: 'right' }, layoutRight)

    const leftXAxis = new THREE.Vector3().setFromMatrixColumn(matLeft, 0)
    const leftFlowAxis = new THREE.Vector3().setFromMatrixColumn(matLeft, 1)
    const rightXAxis = new THREE.Vector3().setFromMatrixColumn(matRight, 0)
    const rightFlowAxis = new THREE.Vector3().setFromMatrixColumn(matRight, 1)

    const mergedLinesGeo = mergeTransformedGeometries(leftField.linesGeo, matLeft, rightField.linesGeo, matRight)
    const mergedPointsGeo = mergeTransformedGeometries(leftField.pointsGeo, matLeft, rightField.pointsGeo, matRight)
    arrangeHubHighlights(mergedPointsGeo, camera, canvasWidth, canvasHeight, [leftFlowAxis, rightFlowAxis])
    const mergedHazeGeo = mergeTransformedGeometries(leftField.hazeGeo, matLeft, rightField.hazeGeo, matRight)
    const mergeDt = performance.now() - mergeStarted

    return {
      signalRoutes: {
        left: leftField.pointsGeo.userData.signalRouteCount ?? 0,
        right: rightField.pointsGeo.userData.signalRouteCount ?? 0,
      },
      topology: {
        bridges: [leftField.pointsGeo.userData.bridgeCount ?? 0, rightField.pointsGeo.userData.bridgeCount ?? 0],
        clusters: [leftField.pointsGeo.userData.clusterCount ?? 0, rightField.pointsGeo.userData.clusterCount ?? 0],
      },
      linesGeo: mergedLinesGeo,
      pointsGeo: mergedPointsGeo,
      hazeGeo: mergedHazeGeo,
      leftXAxis,
      leftFlowAxis,
      rightXAxis,
      rightFlowAxis,
      timings: {
        left: leftFieldData.dt,
        right: rightFieldData.dt,
        merge: mergeDt,
        total: leftFieldData.dt + rightFieldData.dt + mergeDt,
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftFieldData, rightFieldData, vpWidth, leftKey, rightKey, leftTransformKey, rightTransformKey, camera, canvasWidth, canvasHeight])

  useEffect(() => () => disposeNeuralField(mergedGeometries), [mergedGeometries])

  useLayoutEffect(() => {
    if (typeof window !== 'undefined') {
      window.__neuralBuildTimes = {
        ...mergedGeometries.timings,
      }
    }
  }, [mergedGeometries])

  // 4. Create the 3 ShaderMaterials once per mount (uniforms updated in-place via useLayoutEffect)
  const lineMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uLineOpacityPair: { value: new THREE.Vector2(0.9, 0.9) },
        uInnerFadePair: { value: new THREE.Vector2(0.04, 0.04) },
        uXAxisLeft: { value: new THREE.Vector3(1, 0, 0) },
        uXAxisRight: { value: new THREE.Vector3(1, 0, 0) },
        uFlowAxisLeft: { value: new THREE.Vector3(0, 1, 0) },
        uFlowAxisRight: { value: new THREE.Vector3(0, 1, 0) },
        uFlowTrig: flowTrigUniform,
        uTime: timeUniform,
        uDriftScale: { value: 1.0 },
        uWanderPx: { value: NEURAL_WANDER_PX },
        uRestingLineScale: { value: 1 },
        uBaseColor: { value: new THREE.Color() },
        uMidColor: { value: new THREE.Color() },
        uHotColor: { value: new THREE.Color() },
        uPixelRatio: { value: 1 },
        uViewportHeight: { value: 800 },
      },
      vertexShader: NeuralLineShader.vertexShader,
      fragmentShader: NeuralLineShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    })
  }, [flowTrigUniform, timeUniform])

  const pointMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uGlowIntensityPair: { value: new THREE.Vector2(1, 1) },
        uNodeScalePair: { value: new THREE.Vector2(1, 1) },
        uInnerFadePair: { value: new THREE.Vector2(0.04, 0.04) },
        uFlowAxisLeft: { value: new THREE.Vector3(0, 1, 0) },
        uFlowAxisRight: { value: new THREE.Vector3(0, 1, 0) },
        uFlowTrig: flowTrigUniform,
        uTime: timeUniform,
        uDriftScale: { value: 1.0 },
        uWanderPx: { value: NEURAL_WANDER_PX },
        uBaseColor: { value: new THREE.Color() },
        uMidColor: { value: new THREE.Color() },
        uHotColor: { value: new THREE.Color() },
        uPixelRatio: { value: 1 },
        uViewportHeight: { value: 800 },
      },
      vertexShader: NeuralPointShader.vertexShader,
      fragmentShader: NeuralPointShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    })
  }, [flowTrigUniform, timeUniform])

  const hazeMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uHazeGlowPair: { value: new THREE.Vector2(1, 1) },
        uNodeScalePair: { value: new THREE.Vector2(1, 1) },
        uInnerFadePair: { value: new THREE.Vector2(0.04, 0.04) },
        uFlowAxisLeft: { value: new THREE.Vector3(0, 1, 0) },
        uFlowAxisRight: { value: new THREE.Vector3(0, 1, 0) },
        uFlowTrig: flowTrigUniform,
        uTime: timeUniform,
        uDriftScale: { value: 1.0 },
        uHazeColor: { value: new THREE.Color() },
        uHazeAlphaCap: { value: 0.088 },
        uBaseColor: { value: new THREE.Color() },
        uMidColor: { value: new THREE.Color() },
        uHotColor: { value: new THREE.Color() },
        uPixelRatio: { value: 1 },
        uViewportHeight: { value: 800 },
      },
      vertexShader: NeuralHazeShader.vertexShader,
      fragmentShader: NeuralHazeShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    })
  }, [flowTrigUniform, timeUniform])

  const rightGlowMult = rightConfig.glowIntensity ?? 1.0
  const leftGlowMult = leftConfig.glowIntensity ?? 1.0
  const rightNodeScaleParam = rightConfig.nodeScale ?? 1.0
  const leftNodeScaleParam = leftConfig.nodeScale ?? 1.0
  const rightInnerFadeParam = rightConfig.innerFade ?? 0.04
  const leftInnerFadeParam = leftConfig.innerFade ?? 0.04
  const rightBreadth = rightConfig.breadthMultiplier ?? 1.0
  const rightLength = rightConfig.lengthMultiplier ?? 1.0
  const rightInnerExt = rightConfig.innerExtension ?? 0.0
  const rightInnerGap = rightConfig.innerGap ?? 0.0
  const rightOuterExt = rightConfig.outerExtension ?? 1.5
  const rightOuterX = rightConfig.outerXOffset ?? 0.0

  useLayoutEffect(() => {
    for (const material of [lineMat, pointMat, hazeMat]) {
      if (Boolean(material.defines.NEURAL_VIOLET_POLISH) === isViolet) continue
      if (isViolet) material.defines.NEURAL_VIOLET_POLISH = 1
      else delete material.defines.NEURAL_VIOLET_POLISH
      material.needsUpdate = true
    }
    const rampBase = lineMat.uniforms.uBaseColor.value
    const rampMid = lineMat.uniforms.uMidColor.value
    const rampHot = lineMat.uniforms.uHotColor.value
    computeThemeRamp(
      {
        primaryWire,
        secondaryWire,
        connectionNode,
        particle: particleColor,
        highlightNode,
        neuralBaseColor,
        neuralMidColor,
        neuralHotColor,
      },
      rampBase,
      rampMid,
      rampHot
    )

    // Derive independent left/right wing glow, nodeScale, and innerFade
    // while keeping symmetric prop overrides working seamlessly.
    let baseGlow = baseGlowIntensity ?? 1.0
    if (leftGlowMult > 1e-4) {
      baseGlow = glow / leftGlowMult
    } else if (baseGlowIntensity === undefined && typeof document !== 'undefined') {
      const docTheme = document.documentElement.getAttribute('data-theme')
      baseGlow = getWireThemeConfig(docTheme)?.glowIntensity || 1.0
    }
    const leftGlow = glow
    const rightGlow = baseGlow * rightGlowMult

    const layoutLeft = calculateRibbonLayout(vpWidth, leftConfig)
    const layoutRight = calculateRibbonLayout(vpWidth, rightConfig)
    const leftNS = nodeScale
    const rightNS = layoutLeft.nodeScale > 1e-4
      ? layoutRight.nodeScale * (nodeScale / layoutLeft.nodeScale)
      : (leftNodeScaleParam === rightNodeScaleParam && Math.abs(layoutLeft.scaleY - layoutRight.scaleY) < 1e-4
        ? nodeScale
        : layoutRight.nodeScale)

    const leftFade = innerFade
    const rightFade = Math.abs(leftInnerFadeParam - innerFade) < 1e-4
      ? rightInnerFadeParam
      : innerFade

    for (const material of [lineMat, pointMat, hazeMat]) {
      material.uniforms.uBaseColor.value.copy(rampBase)
      material.uniforms.uMidColor.value.copy(rampMid)
      material.uniforms.uHotColor.value.copy(rampHot)
      material.uniforms.uPixelRatio.value = viewport.dpr
      material.uniforms.uViewportHeight.value = Math.max(1, canvasSize.height)
      // Bring the violet web in a little sooner under the restored ribbon taper.
      const innerFadeScale = isViolet && material !== hazeMat ? 0.50 : 1.0
      material.uniforms.uInnerFadePair.value.set(leftFade * innerFadeScale, rightFade * innerFadeScale)
      material.uniforms.uFlowAxisLeft.value.copy(mergedGeometries.leftFlowAxis)
      material.uniforms.uFlowAxisRight.value.copy(mergedGeometries.rightFlowAxis)
    }

    lineMat.uniforms.uLineOpacityPair.value.set(
      Math.min(1.12, leftGlow * 0.80),
      Math.min(1.12, rightGlow * 0.80)
    )
    lineMat.uniforms.uXAxisLeft.value.copy(mergedGeometries.leftXAxis)
    lineMat.uniforms.uXAxisRight.value.copy(mergedGeometries.rightXAxis)
    const driftActive = prefersReducedMotion ? 0.0 : 1.0
    // Wander radius follows the on-screen size of a layout unit, so stars keep the same freedom relative
    // to their spacing on narrower screens (the wings are packed into fewer pixels there).
    const leftProjection = wingProjection(vpWidth, leftConfig)
    const pxPerLayoutUnit = (leftProjection.worldX / leftProjection.xScale) * (canvasSize.height / Math.max(viewport.height, 1e-4))
    const wanderPx = NEURAL_WANDER_PX * THREE.MathUtils.clamp(pxPerLayoutUnit / NEURAL_WANDER_REF_PX_PER_ISO, 0.4, 1.4)
    lineMat.uniforms.uWanderPx.value = wanderPx
    pointMat.uniforms.uWanderPx.value = wanderPx
    lineMat.uniforms.uDriftScale.value = driftActive
    lineMat.uniforms.uRestingLineScale.value = neuralLineScale
    pointMat.uniforms.uGlowIntensityPair.value.set(
      Math.min(1.32, leftGlow * 0.96 * neuralPointScale),
      Math.min(1.32, rightGlow * 0.96 * neuralPointScale)
    )
    pointMat.uniforms.uNodeScalePair.value.set(leftNS, rightNS)
    pointMat.uniforms.uDriftScale.value = driftActive
    hazeMat.uniforms.uDriftScale.value = driftActive
    if (typeof window !== 'undefined') {
      window.__neuralMotionState = {
        driftActive,
        peakWanderPx: NEURAL_WANDER_PX,
        signalCycleSeconds: SIGNAL_CYCLE_SECONDS,
        signalRoutes: mergedGeometries.signalRoutes,
        topology: mergedGeometries.topology,
        timeUniform,
        pointMat,
        lineMat,
        hazeMat,
      }
    }
    const hazeStrength = 0.64 * neuralHazeScale
    hazeMat.uniforms.uHazeGlowPair.value.set(
      Math.min(0.40, leftGlow * hazeStrength),
      Math.min(0.40, rightGlow * hazeStrength)
    )
    if (neuralHazeColor) {
      hazeMat.uniforms.uHazeColor.value.set(neuralHazeColor)
    } else {
      hazeMat.uniforms.uHazeColor.value.copy(rampBase).lerp(rampMid, 0.18).multiplyScalar(0.60)
    }
    hazeMat.uniforms.uHazeAlphaCap.value = neuralHazeAlphaCap
    hazeMat.uniforms.uNodeScalePair.value.set(leftNS, rightNS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lineMat,
    pointMat,
    hazeMat,
    timeUniform,
    prefersReducedMotion,
    glow,
    baseGlowIntensity,
    innerFade,
    nodeScale,
    vpWidth,
    leftGlowMult,
    rightGlowMult,
    leftNodeScaleParam,
    rightNodeScaleParam,
    leftInnerFadeParam,
    rightInnerFadeParam,
    rightBreadth,
    rightLength,
    rightInnerExt,
    rightInnerGap,
    rightOuterExt,
    rightOuterX,
    primaryWire,
    secondaryWire,
    connectionNode,
    particleColor,
    highlightNode,
    neuralHazeColor,
    neuralBaseColor,
    neuralMidColor,
    neuralHotColor,
    isViolet,
    neuralHazeScale,
    neuralHazeAlphaCap,
    neuralLineScale,
    neuralPointScale,
    viewport.dpr,
    viewport.height,
    canvasSize.height,
    mergedGeometries,
  ])

  useEffect(() => () => lineMat.dispose(), [lineMat])
  useEffect(() => () => pointMat.dispose(), [pointMat])
  useEffect(() => () => hazeMat.dispose(), [hazeMat])

  return createPortal(
    <group matrixAutoUpdate={false} dispose={null}>
      {/* 1. Velvety Interior Pocket Nebula (1 draw call) */}
      {mergedGeometries.hazeGeo && (
        <points
          geometry={mergedGeometries.hazeGeo}
          material={hazeMat}
          matrixAutoUpdate={false}
          frustumCulled={false}
        />
      )}

      {/* 2. Triangulated Synaptic Spiderweb (1 indexed draw call) */}
      {mergedGeometries.linesGeo && (
        <lineSegments
          geometry={mergedGeometries.linesGeo}
          material={lineMat}
          matrixAutoUpdate={false}
          frustumCulled={false}
        />
      )}

      {/* 3. 3-Tier Star Constellation: Micro-Dust + Mid Vertices + Hero Hubs (1 draw call) */}
      {mergedGeometries.pointsGeo && (
        <points
          geometry={mergedGeometries.pointsGeo}
          material={pointMat}
          matrixAutoUpdate={false}
          frustumCulled={false}
        />
      )}
    </group>,
    scene
  )
})

export default NeuralNetworkField
