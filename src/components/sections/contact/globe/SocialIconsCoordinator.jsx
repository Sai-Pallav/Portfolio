import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CONTACT_ACTIONS } from '../contactActions.js'
import { LERP, MOTION, PROJECTION, SCENE_CONFIG, lerpFI } from './globeConfig'
import { compareIconsByDepth } from './iconRegistry'

// Match toFixed(1) even when multiplication rounds a radius onto a half-step.
function radiusTenths(radius) {
  const scaled = radius * 10
  return scaled % 1 === 0.5 ? Math.round(Number(radius.toFixed(1)) * 10) : Math.round(scaled)
}

export default function SocialIconsCoordinator({ iconRegistry, scale, palette }) {
  const lastColorVersion = useRef(-1)

  useFrame((state, delta) => {
    projectIcons(state, delta, iconRegistry, scale, palette, lastColorVersion)
  })
  return null
}

function projectIcons(state, delta, iconRegistry, scale, palette, lastColorVersion) {
  const { entries: registry, scratch } = iconRegistry
  const {
    _tempIconWorld, _tempCamWorld, _tempIconCam, _tempGlobeProj,
    _tempRimWorld, _tempRimProj, _tempIconProj, _tempGlobeCam, _vGlobeWorld, _activeIcons,
  } = scratch

  if (registry.size === 0) return

  const safeDelta = Math.min(delta, MOTION.maxDelta)
  _activeIcons.length = 0

  // Collect valid active icons without allocating a Map iterator
  for (let i = 0; i < CONTACT_ACTIONS.length; i++) {
    const entry = registry.get(CONTACT_ACTIONS[i].key)
    if (entry && entry.anchorObj && entry.rootRef?.current && entry.containerRef?.current) {
      _activeIcons.push(entry)
    }
  }

  if (_activeIcons.length === 0) return

  // getWorldPosition refreshes the camera (including its inverse) after CameraRig.
  state.camera.getWorldPosition(_tempCamWorld)

  _tempGlobeProj.set(0, 0, 0).project(state.camera)
  const globeScreenX = (_tempGlobeProj.x * 0.5 + 0.5) * state.size.width
  const globeScreenY = (-_tempGlobeProj.y * 0.5 + 0.5) * state.size.height
  _tempGlobeCam.copy(_vGlobeWorld).applyMatrix4(state.camera.matrixWorldInverse)

  // Projected globe boundary radius (where icon converts fully to 20% opacity at globe limb)
  _tempRimWorld.set(PROJECTION.coreRadius * scale, 0, 0)
  _tempRimProj.copy(_tempRimWorld).project(state.camera)
  const rCoreScreen = Math.abs((_tempRimProj.x - _tempGlobeProj.x) * (state.size.width * 0.5))

  // Projected outer dim atmospheric radius (where dynamic mask begins softening before reaching globe dim)
  // Calibrated to PROJECTION.outerRadius * scale: begins masking smoothly just before reaching the globe's outer dimming halo
  _tempRimWorld.set(PROJECTION.outerRadius * scale, 0, 0)
  _tempRimProj.copy(_tempRimWorld).project(state.camera)
  const rOuterDimScreen = Math.abs((_tempRimProj.x - _tempGlobeProj.x) * (state.size.width * 0.5))

  // Camera drift can change the projected radii within the same viewport.
  const inner = radiusTenths(rCoreScreen)
  const outer = radiusTenths(rOuterDimScreen)
  if (inner !== scratch.maskInner || outer !== scratch.maskOuter) {
    scratch.maskInner = inner
    scratch.maskOuter = outer
    scratch.innerPx = rCoreScreen.toFixed(1)
    scratch.outerPx = rOuterDimScreen.toFixed(1)
  }

  // 2. Compute 3D occlusion, screen projection, and depth for each icon independently
  for (let i = 0; i < _activeIcons.length; i++) {
    const entry = _activeIcons[i]
    const anchor = entry.anchorObj

    // This includes the parent transforms just advanced by OrbitalRing.
    anchor.getWorldPosition(_tempIconWorld)
    entry.camDist = _tempIconWorld.distanceTo(_tempCamWorld)

    // Camera-space position of icon
    _tempIconCam.copy(_tempIconWorld).applyMatrix4(state.camera.matrixWorldInverse)

    // Physical camera-space line-of-sight check
    const zDepthFromCenter = (_tempIconCam.z - _tempGlobeCam.z) / scale
    const isBehindGlobe = zDepthFromCenter < PROJECTION.frontLimb
    entry.isBehindGlobe = isBehindGlobe
    entry.zDepthFromCenter = zDepthFromCenter

    // Screen-space projected coordinates
    _tempIconProj.copy(_tempIconWorld).project(state.camera)
    entry.screenX = (_tempIconProj.x * 0.5 + 0.5) * state.size.width
    entry.screenY = (-_tempIconProj.y * 0.5 + 0.5) * state.size.height
    entry.dScreen = Math.hypot(entry.screenX - globeScreenX, entry.screenY - globeScreenY)

    // Normalized depth across orbital space (-2.45 to +2.45) for perspective scale
    const camZ = state.camera.position.z || SCENE_CONFIG.camera.position[2]
    const zRel = (_tempIconCam.z + camZ) / scale
    entry.normalizedDepth = THREE.MathUtils.clamp((zRel + SCENE_CONFIG.orbit.radius) / (2 * SCENE_CONFIG.orbit.radius), 0, 1)

    // Crossing & deep behind zones: calibrated 34px band covers 40px icon box + outer shadow falloff
    const ICON_HALF_SIZE = PROJECTION.iconHalfSize
    entry.isDeeplyBehind = isBehindGlobe && (entry.dScreen <= rCoreScreen - ICON_HALF_SIZE)
    entry.isCrossingLimb = isBehindGlobe && !entry.isDeeplyBehind && (entry.dScreen < rOuterDimScreen + ICON_HALF_SIZE)
  }

  // 3. Stable Depth Ordering with Hysteresis (zero-allocation comparator & index loop)
  _activeIcons.sort(compareIconsByDepth)

  for (let rank = 0; rank < _activeIcons.length; rank++) {
    const entry = _activeIcons[rank]
    entry.prevDepthRank = rank
    entry.stableZIndex = (entry.hoverRef?.current ? PROJECTION.activeZ : PROJECTION.normalZ) + rank * PROJECTION.rankStep
  }

  // 4. Frame-Rate Independent Interpolation and Strictly Dirty-Checked DOM Updates
  const isThemeChanged = lastColorVersion.current !== palette.version

  for (let i = 0; i < _activeIcons.length; i++) {
    const entry = _activeIcons[i]
    const hovered = Boolean(entry.hoverRef?.current)

    // Hover glow factor
    const targetGlow = hovered ? 1.0 : 0.0
    const glowSpeed = hovered ? LERP.hoverGlowIn : LERP.hoverGlowOut
    entry.hoverGlowFactor = lerpFI(entry.hoverGlowFactor, targetGlow, glowSpeed, safeDelta)

    // Perspective scale (0.94 in back to 1.02 in front, slightly boosted on hover)
    const baseScale = PROJECTION.minScale + entry.normalizedDepth * PROJECTION.scaleRange
    const targetScale = baseScale * (1.0 + entry.hoverGlowFactor * PROJECTION.hoverScale)

    if (!entry.isInitialized) {
      entry.lastMaskActive = false
      entry.currentScale = targetScale
      entry.isInitialized = true
    } else {
      entry.currentScale = lerpFI(entry.currentScale, targetScale, LERP.iconScale, safeDelta)
    }

    // Position & z-index on root overlay element (0.1px quantization)
    const rootEl = entry.rootRef.current
    if (rootEl) {
      const qx = Math.round(entry.screenX * PROJECTION.positionSteps) / PROJECTION.positionSteps
      const qy = Math.round(entry.screenY * PROJECTION.positionSteps) / PROJECTION.positionSteps
      if (entry.lastPosX !== qx || entry.lastPosY !== qy) {
        rootEl.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -50%)`
        entry.lastPosX = qx
        entry.lastPosY = qy
      }

      if (entry.lastZIndex !== entry.stableZIndex) {
        rootEl.style.zIndex = entry.stableZIndex
        entry.lastZIndex = entry.stableZIndex
      }

      if (!entry.isRootVisible) {
        rootEl.style.opacity = '1'
        rootEl.style.visibility = 'visible'
        entry.isRootVisible = true
      }
    }

    // Apply opacity, maskImage, willChange, and pointerEvents to container DOM
    const container = entry.containerRef.current
    if (container) {
      const masked = !hovered && entry.isCrossingLimb
      // Icons sink into the dark as they travel away, then the globe hides them further.
      const near = THREE.MathUtils.smoothstep(entry.normalizedDepth, PROJECTION.farDepth, PROJECTION.nearDepth)
      const air = PROJECTION.farOpacity + (1 - PROJECTION.farOpacity) * near
      const visibility = air + (1 - air) * entry.hoverGlowFactor
      const occlusion = !hovered && entry.isDeeplyBehind ? PROJECTION.rearOpacity : 1
      const targetOpacity = (Math.round(visibility * PROJECTION.opacitySteps) / PROJECTION.opacitySteps * occlusion).toFixed(3)
      if (masked) {
        const zFrontLimb = PROJECTION.frontLimb
        const zBackLimb = PROJECTION.backLimb
        const depthT = Math.max(0, Math.min(1, (entry.zDepthFromCenter - zBackLimb) / (zFrontLimb - zBackLimb)))
        const smoothDepth = depthT * depthT * (3 - 2 * depthT)
        const alpha = Math.round((PROJECTION.rearOpacity + (1 - PROJECTION.rearOpacity) * smoothDepth) * 50)
        const cx = Math.round(40.0 + (globeScreenX - entry.screenX))
        const cy = Math.round(40.0 + (globeScreenY - entry.screenY))

        if (!entry.lastMaskActive || entry.lastMaskCx !== cx || entry.lastMaskCy !== cy ||
          entry.lastMaskAlpha !== alpha || entry.lastMaskInner !== inner || entry.lastMaskOuter !== outer) {
          const coreAlpha = (alpha / 50).toFixed(2)
          const mask = `radial-gradient(circle at ${cx}px ${cy}px, rgba(0,0,0,${coreAlpha}) 0px, rgba(0,0,0,${coreAlpha}) ${scratch.innerPx}px, rgba(0,0,0,1.0) ${scratch.outerPx}px)`
          container.style.webkitMaskImage = mask
          container.style.maskImage = mask
          entry.lastMaskActive = true
          entry.lastMaskCx = cx
          entry.lastMaskCy = cy
          entry.lastMaskAlpha = alpha
          entry.lastMaskInner = inner
          entry.lastMaskOuter = outer
        }
      } else if (entry.lastMaskActive) {
        container.style.webkitMaskImage = ''
        container.style.maskImage = ''
        entry.lastMaskActive = false
      }

      if (entry.lastOpacity !== targetOpacity) {
        container.style.opacity = targetOpacity
        entry.lastOpacity = targetOpacity
      }

      const targetWillChange = masked ? 'opacity, mask-image' : 'opacity'
      if (entry.lastWillChange !== targetWillChange) {
        container.style.willChange = targetWillChange
        entry.lastWillChange = targetWillChange
      }

      const targetPointer = entry.isDeeplyBehind && !entry.keyboardFocused ? 'none' : 'auto'
      if (entry.htmlRef?.current && entry.currentPointerEvents !== targetPointer) {
        entry.htmlRef.current.style.pointerEvents = targetPointer
        entry.currentPointerEvents = targetPointer
      }
    }

    // Apply perspective + hover scale to inner button / link element (0.002 quantization)
    const htmlEl = entry.htmlRef?.current
    if (htmlEl) {
      const qScale = Math.round(entry.currentScale * PROJECTION.scaleSteps) / PROJECTION.scaleSteps
      if (entry.lastScale !== qScale) {
        htmlEl.style.transform = `scale(${qScale.toFixed(3)})`
        entry.lastScale = qScale
      }

      // Light the side facing the globe. In front of it, the light sits behind the tile.
      const reach = Math.max(entry.dScreen, rCoreScreen)
      const lightX = Math.round((0.5 + 0.5 * (globeScreenX - entry.screenX) / reach) * PROJECTION.lightSteps)
      const lightY = Math.round((0.5 + 0.5 * (globeScreenY - entry.screenY) / reach) * PROJECTION.lightSteps)
      if (entry.lastLightX !== lightX) {
        htmlEl.style.setProperty('--tile-light-x', `${lightX * 100 / PROJECTION.lightSteps}%`)
        entry.lastLightX = lightX
      }
      if (entry.lastLightY !== lightY) {
        htmlEl.style.setProperty('--tile-light-y', `${lightY * 100 / PROJECTION.lightSteps}%`)
        entry.lastLightY = lightY
      }
    }

    // Apply to glow element (0.01 quantization)
    const glow = entry.glowRef?.current
    if (glow) {
      const qGlow = Math.round(entry.hoverGlowFactor * (entry.isBehindGlobe ? 0.30 : 1.0) * PROJECTION.glowSteps) / PROJECTION.glowSteps
      if (entry.lastGlowOpacity !== qGlow) {
        glow.style.opacity = qGlow.toFixed(2)
        entry.lastGlowOpacity = qGlow
      }
      if (isThemeChanged) {
        glow.style.boxShadow = `0 0 16px ${palette.primary}`
      }
    }
  }

  if (isThemeChanged) {
    lastColorVersion.current = palette.version
  }
}
