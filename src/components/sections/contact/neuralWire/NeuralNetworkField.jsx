import { memo, useCallback, useEffect, useLayoutEffect, useContext } from 'react'
import { useThree, createPortal } from '@react-three/fiber'
import { MathUtils } from 'three'
import { useWireframeConfig } from './WireframeConfigContext'
import { NeuralTimeContext, FlowTrigContext, SIGNAL_CYCLE_SECONDS } from './animationContract'
import { getWireThemeConfig } from './wireThemeConfig'
import { calculateRibbonLayout } from './ribbonLayout'
import { useCommittedResource, useMergedNeuralField } from './wireResources'
import { computeThemeRamp, createNeuralMaterials } from './neuralFieldShaders'
import {
  NEURAL_WANDER_PX,
  getNeuralGeometryKey,
  disposeNeuralMaterials,
} from './neuralFieldGeometry'

// Wide screens spread the same web over more pixels, so its links need more light to hold together.
// The theme palettes are already matched to each other, so every theme shares this lift.
const WIDE_LINK_LIFT = 1.4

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

const MergedNeuralNetworkField = memo(function MergedNeuralNetworkField({
  themeConfig = {},
  baseGlowIntensity,
  nodeScale = 1.0,
  innerFade = 0.04,
}) {
  const { viewport, scene, gl, camera, size: canvasSize } = useThree()
  const flowTrigUniform = useContext(FlowTrigContext)
  const { signal: timeUniform, wander: wanderTimeUniform, ambient: ambientTimeUniform, reducedMotion } = useContext(NeuralTimeContext)
  const glow = themeConfig.glowIntensity ?? 0.72
  const primaryWire = themeConfig.primaryWire || '#2563eb'
  const secondaryWire = themeConfig.secondaryWire || primaryWire
  const connectionNode = themeConfig.connectionNode || primaryWire
  const particleColor = themeConfig.particle || connectionNode
  const highlightNode = themeConfig.highlightNode || '#ffffff'
  const neuralHazeColor = themeConfig.neuralHazeColor || ''
  const neuralBaseColor = themeConfig.neuralBaseColor || ''
  const neuralMidColor = themeConfig.neuralMidColor || ''
  const neuralHotColor = themeConfig.neuralHotColor || ''
  const neuralNodeFrontTint = themeConfig.neuralNodeFrontTint
  const neuralHubWhite = themeConfig.neuralHubWhite
  const neuralNearStarTint = themeConfig.neuralNearStarTint
  const neuralHazeScale = themeConfig.neuralHazeScale ?? 0.34
  const neuralHazeAlphaCap = themeConfig.neuralHazeAlphaCap ?? 0.014
  const neuralLineScale = themeConfig.neuralLineScale ?? 0.92
  const neuralPointScale = themeConfig.neuralPointScale ?? 0.96

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.__neuralRenderer = gl
    return () => {
      if (window.__neuralRenderer === gl) delete window.__neuralRenderer
    }
  }, [gl])

  const { linkSides, leftConfig, rightConfig } = useWireframeConfig()
  const vpWidth = viewport.width
  const { width: canvasWidth, height: canvasHeight } = canvasSize
  const linkLift = MathUtils.lerp(1, WIDE_LINK_LIFT, MathUtils.smoothstep(canvasWidth, 1024, 1920))
  const key = getNeuralGeometryKey(leftConfig, rightConfig, linkSides, {
    viewport, canvasWidth, canvasHeight, camera,
  })
  const mergedGeometries = useMergedNeuralField(key)

  const createMaterials = useCallback(
    () => createNeuralMaterials(flowTrigUniform, timeUniform, wanderTimeUniform, ambientTimeUniform),
    [flowTrigUniform, timeUniform, wanderTimeUniform, ambientTimeUniform]
  )
  const materials = useCommittedResource(createMaterials, disposeNeuralMaterials)
  const { lineMat, pointMat, hazeMat } = materials ?? {}
  const driftActive = reducedMotion ? 0.0 : 1.0

  useEffect(() => {
    if (typeof window === 'undefined' || !mergedGeometries) return
    const timings = { ...mergedGeometries.timings }
    window.__neuralBuildTimes = timings
    return () => {
      if (window.__neuralBuildTimes === timings) delete window.__neuralBuildTimes
    }
  }, [mergedGeometries])

  // Resolve both sides' uniform inputs separately from the projected geometry.
  const rightGlowMult = rightConfig.glowIntensity ?? 1.0
  const leftGlowMult = leftConfig.glowIntensity ?? 1.0
  const rightNodeScaleParam = rightConfig.nodeScale ?? 1.0
  const leftNodeScaleParam = leftConfig.nodeScale ?? 1.0
  const rightInnerFadeParam = rightConfig.innerFade ?? 0.04
  const leftInnerFadeParam = leftConfig.innerFade ?? 0.04
  const layoutLeft = calculateRibbonLayout(vpWidth, canvasWidth, leftConfig)
  const layoutRight = calculateRibbonLayout(vpWidth, canvasWidth, rightConfig)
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

  useLayoutEffect(() => {
    if (!mergedGeometries || !lineMat) return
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
      baseGlow = getWireThemeConfig(docTheme)?.glowIntensity || 0.72
    }
    const leftGlow = glow
    const rightGlow = baseGlow * rightGlowMult

    for (const material of [lineMat, pointMat]) {
      material.uniforms.uBaseColor.value.copy(rampBase)
      material.uniforms.uMidColor.value.copy(rampMid)
      material.uniforms.uHotColor.value.copy(rampHot)
    }

    for (const material of [lineMat, pointMat, hazeMat]) {
      material.uniforms.uPixelRatio.value = viewport.dpr
      material.uniforms.uViewportHeight.value = Math.max(1, canvasSize.height)
      // Bring all webs in closer under the ribbon taper, matching midnight-violet.
      const innerFadeScale = material !== hazeMat ? 0.50 : 1.0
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
    lineMat.uniforms.uWanderPxPair.value.set(...mergedGeometries.wanderPx)
    pointMat.uniforms.uWanderPxPair.value.copy(lineMat.uniforms.uWanderPxPair.value)
    lineMat.uniforms.uDriftScale.value = driftActive
    lineMat.uniforms.uRestingLineScale.value = neuralLineScale
    lineMat.uniforms.uLinkLift.value = linkLift
    pointMat.uniforms.uGlowIntensityPair.value.set(
      Math.min(1.32, leftGlow * 0.96 * neuralPointScale),
      Math.min(1.32, rightGlow * 0.96 * neuralPointScale)
    )
    pointMat.uniforms.uNodeScalePair.value.set(leftNS, rightNS)
    pointMat.uniforms.uDriftScale.value = driftActive
    if (neuralNodeFrontTint) {
      pointMat.uniforms.uNodeFrontTint.value.set(...neuralNodeFrontTint)
    } else {
      pointMat.uniforms.uNodeFrontTint.value.set(
        rampHot.r * 0.94 + rampMid.r * 0.06,
        rampHot.g * 0.94 + rampMid.g * 0.06,
        rampHot.b * 0.94 + rampMid.b * 0.06
      )
    }
    if (neuralHubWhite) {
      pointMat.uniforms.uHubWhite.value.set(...neuralHubWhite)
    } else {
      pointMat.uniforms.uHubWhite.value.set(0.99, 0.99, 1.0)
    }
    if (neuralNearStarTint) {
      pointMat.uniforms.uNearStarTint.value.set(...neuralNearStarTint)
    } else {
      pointMat.uniforms.uNearStarTint.value.set(
        0.97 + 0.03 * rampHot.r,
        0.97 + 0.03 * rampHot.g,
        0.97 + 0.03 * rampHot.b
      )
    }
    hazeMat.uniforms.uDriftScale.value = driftActive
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
  }, [
    lineMat,
    pointMat,
    hazeMat,
    driftActive,
    glow,
    baseGlowIntensity,
    leftNS,
    rightNS,
    leftGlowMult,
    rightGlowMult,
    leftFade,
    rightFade,
    primaryWire,
    secondaryWire,
    connectionNode,
    particleColor,
    highlightNode,
    neuralHazeColor,
    neuralBaseColor,
    neuralMidColor,
    neuralHotColor,
    neuralNodeFrontTint,
    neuralHubWhite,
    neuralNearStarTint,
    neuralHazeScale,
    neuralHazeAlphaCap,
    neuralLineScale,
    linkLift,
    neuralPointScale,
    viewport.dpr,
    canvasSize.height,
    mergedGeometries,
  ])

  useEffect(() => {
    if (typeof window === 'undefined' || !mergedGeometries || !lineMat) return
    const motion = {
      driftActive,
      peakWanderPx: NEURAL_WANDER_PX,
      signalCycleSeconds: SIGNAL_CYCLE_SECONDS,
      signalRoutes: mergedGeometries.signalRoutes,
      topology: mergedGeometries.topology,
      timeUniform,
      wanderTimeUniform,
      ambientTimeUniform,
      pointMat,
      lineMat,
      hazeMat,
    }
    window.__neuralMotionState = motion
    return () => {
      if (window.__neuralMotionState === motion) delete window.__neuralMotionState
    }
  }, [driftActive, mergedGeometries, timeUniform, wanderTimeUniform, ambientTimeUniform, pointMat, lineMat, hazeMat])

  if (!mergedGeometries || !materials) return null

  return createPortal(
    <group matrixAutoUpdate={false} dispose={null}>
      {/* 1. Velvety Interior Pocket Nebula (1 draw call) */}
      {mergedGeometries.hazeGeo && (
        <points
          dispose={null}
          geometry={mergedGeometries.hazeGeo}
          material={hazeMat}
          matrixAutoUpdate={false}
          frustumCulled={false}
        />
      )}

      {/* 2. Triangulated Synaptic Spiderweb (1 indexed draw call) */}
      {mergedGeometries.linesGeo && (
        <lineSegments
          dispose={null}
          geometry={mergedGeometries.linesGeo}
          material={lineMat}
          matrixAutoUpdate={false}
          frustumCulled={false}
        />
      )}

      {/* 3. 3-Tier Star Constellation: Micro-Dust + Mid Vertices + Hero Hubs (1 draw call) */}
      {mergedGeometries.pointsGeo && (
        <points
          dispose={null}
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
