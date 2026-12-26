import * as THREE from 'three'
import { PROJECTION } from './globeConfig'

/** One wrapper owns both the DOM registration and the canvas projection workspace. */
export function createGlobeIconRegistry() {
  const entries = new Map()
  const hoveredCountRef = { current: 0 }
  const scratch = {
    _tempIconWorld: new THREE.Vector3(),
    _tempCamWorld: new THREE.Vector3(),
    _tempIconCam: new THREE.Vector3(),
    _tempGlobeProj: new THREE.Vector3(),
    _tempRimWorld: new THREE.Vector3(),
    _tempRimProj: new THREE.Vector3(),
    _tempIconProj: new THREE.Vector3(),
    _tempGlobeCam: new THREE.Vector3(),
    _vGlobeWorld: new THREE.Vector3(0, 0, 0),
    _activeIcons: [],
    innerPx: '',
    outerPx: '',
    maskInner: null,
    maskOuter: null,
  }

  function clear() {
    scratch._activeIcons.length = 0
    hoveredCountRef.current = 0
    entries.clear()
  }

  return {
    entries,
    scratch,
    hoveredCountRef,
    getEntry: action => getOrCreateIconEntry(entries, action),
    clear,
  }
}

export function compareIconsByDepth(a, b) {
  if (a.keyboardFocused !== b.keyboardFocused) return a.keyboardFocused ? 1 : -1
  const aHovered = a.hoverRef?.current
  const bHovered = b.hoverRef?.current
  if (aHovered && !bHovered) return 1
  if (!aHovered && bHovered) return -1

  const distDiff = a.camDist - b.camDist
  const HYSTERESIS = PROJECTION.hysteresis // ~4cm in scene space

  if (Math.abs(distDiff) < HYSTERESIS && a.prevDepthRank !== undefined && b.prevDepthRank !== undefined) {
    return a.prevDepthRank - b.prevDepthRank
  }

  return b.camDist - a.camDist
}

function getOrCreateIconEntry(registry, iconData) {
  let entry = registry.get(iconData.key)
  if (!entry) {
    entry = {
      anchorObj: null,
      onHoverChange: null,
      rootRef: null,
      containerRef: null,
      htmlRef: null,
      glowRef: null,
      hoverRef: null,
      keyboardFocused: false,
      currentScale: 1.0,
      currentPointerEvents: 'auto',
      camDist: 8.0,
      hoverGlowFactor: 0.0,
      normalizedDepth: 0.5,
      stableZIndex: 10,
      prevDepthRank: undefined,
      lastPosX: null,
      lastPosY: null,
      lastScale: null,
      lastOpacity: null,
      lastGlowOpacity: null,
      lastZIndex: null,
      lastLightX: null,
      lastLightY: null,
      lastMaskActive: false,
      lastMaskInner: null,
      lastMaskOuter: null,
      lastMaskCx: null,
      lastMaskCy: null,
      lastMaskAlpha: null,
      lastWillChange: 'opacity',
      isRootVisible: false,
      isInitialized: false,
    }
    registry.set(iconData.key, entry)
  }
  return entry
}
