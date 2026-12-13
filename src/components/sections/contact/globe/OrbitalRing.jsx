import { memo, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  DYNAMIC_RING_EDGE_GLIDE, ENABLE_ORBITING_ICONS, LERP, MOTION,
  SCENE_CONFIG, lerpFI,
} from './globeConfig'

const OrbitalRing = memo(function OrbitalRing({
  quaternion,
  ringSpeed,
  iconSpeed,
  icons,
  zOffset,
  distanceFactor,
  resources,
  reducedMotion,
  iconRegistry,
}) {
  const radius = SCENE_CONFIG.orbit.radius
  const { hoveredCountRef } = iconRegistry
  const orbitGroupRef = useRef()
  const pivotARef = useRef()
  const pivotBRef = useRef()

  const iconWrapperARef = useRef()
  const iconWrapperBRef = useRef()

  const orbitGroupPhase = useRef(0)
  const pivotAPhase = useRef(0)
  const pivotBPhase = useRef(Math.PI)

  const isHoveredARef = useRef(false)
  const isHoveredBRef = useRef(false)
  const easedDistance = useRef(1.0)
  const easedHoverDecel = useRef(1.0)

  const handleHoverA = useCallback((hovered) => {
    isHoveredARef.current = hovered
  }, [])

  const handleHoverB = useCallback((hovered) => {
    isHoveredBRef.current = hovered
  }, [])

  // Register pure 3D icon anchor groups with the shared coordinator registry
  useEffect(() => {
    if (!ENABLE_ORBITING_ICONS) return

    const registered = []
    const pairs = [
      [icons[0], iconWrapperARef.current, handleHoverA],
      [icons[1], iconWrapperBRef.current, handleHoverB],
    ]
    for (let i = 0; i < pairs.length; i++) {
      const [iconData, anchorObj, onHover] = pairs[i]
      if (!iconData || !anchorObj) continue
      const entry = iconRegistry.getEntry(iconData)
      entry.anchorObj = anchorObj
      entry.onHoverChange = onHover
      if (entry.hoverRef?.current) onHover(true)
      registered.push([entry, anchorObj, onHover])
    }

    return () => {
      for (let i = 0; i < registered.length; i++) {
        const [entry, anchorObj, onHover] = registered[i]
        if (entry.anchorObj === anchorObj) entry.anchorObj = null
        if (entry.onHoverChange === onHover) entry.onHoverChange = null
      }
    }
  }, [icons, iconRegistry, handleHoverA, handleHoverB])

  useLayoutEffect(() => {
    if (!reducedMotion) return
    orbitGroupRef.current.rotation.z = orbitGroupPhase.current = 0
    pivotAPhase.current = 0
    pivotBPhase.current = Math.PI
    if (pivotARef.current) pivotARef.current.rotation.z = 0
    if (pivotBRef.current) pivotBRef.current.rotation.z = Math.PI
    easedDistance.current = easedHoverDecel.current = 1
  }, [reducedMotion])

  useFrame((state, delta) => {
    if (reducedMotion) return
    // Delta spike protection (50ms ceiling prevents teleportation on tab switch / scroll return)
    const safeDelta = Math.min(delta, MOTION.maxDelta)

    // Eased distance factor (smooth deceleration as cursor moves closer)
    const targetDist = distanceFactor ? distanceFactor.current : 1.0
    easedDistance.current = lerpFI(easedDistance.current, targetDist, LERP.proximitySpeed, safeDelta)
    const proximitySpeedFactor = easedDistance.current

    // Buttery smooth hover deceleration: smoothly lerp the hover speed multiplier
    const isRingHovered = isHoveredARef.current || isHoveredBRef.current || (hoveredCountRef && hoveredCountRef.current > 0)
    const targetHoverDecel = isRingHovered ? MOTION.hoverSpeed : 1.0
    easedHoverDecel.current = lerpFI(easedHoverDecel.current, targetHoverDecel, LERP.hoverDecel, safeDelta)

    const activeIconSpeed = (iconSpeed * proximitySpeedFactor) * easedHoverDecel.current
    const activeRingSpeed = (ringSpeed * proximitySpeedFactor) * easedHoverDecel.current

    // 1. Monotonic continuous phase integration (immune to negative modulo jumps)
    orbitGroupPhase.current += safeDelta * activeRingSpeed
    if (orbitGroupRef.current) {
      orbitGroupRef.current.rotation.z = orbitGroupPhase.current
    }

    // 2. Monotonic continuous icon pivot integration
    pivotAPhase.current += safeDelta * activeIconSpeed
    pivotBPhase.current += safeDelta * activeIconSpeed

    if (pivotARef.current) {
      pivotARef.current.rotation.z = pivotAPhase.current
    }
    if (pivotBRef.current) {
      pivotBRef.current.rotation.z = pivotBPhase.current
    }

    // Dynamic edge glide: smoothly and dynamically shifts icons toward the outer edge of the
    // ring track as they revolve along the horizon crossing arcs (going behind and coming in front),
    // naturally and cleanly clearing the globe outer surface and atmospheric halo across all orbital rings.
    // Unified continuous C1-smooth trajectory with zero secondary sudden movement or wobble.

    // 1. Unified dynamic edge glide for Icon A
    const totalPhaseA = orbitGroupPhase.current + pivotAPhase.current
    const cosA = Math.abs(Math.cos(totalPhaseA))
    const tA = Math.max(0, Math.min(1, (cosA - 0.20) / 0.65))
    const smoothA = tA * tA * (3 - 2 * tA)
    const glideA = smoothA * DYNAMIC_RING_EDGE_GLIDE
    const currentRadiusA = radius + glideA

    // 2. Unified dynamic edge glide for Icon B
    const totalPhaseB = orbitGroupPhase.current + pivotBPhase.current
    const cosB = Math.abs(Math.cos(totalPhaseB))
    const tB = Math.max(0, Math.min(1, (cosB - 0.20) / 0.65))
    const smoothB = tB * tB * (3 - 2 * tB)
    const glideB = smoothB * DYNAMIC_RING_EDGE_GLIDE
    const currentRadiusB = radius + glideB

    if (iconWrapperARef.current) {
      iconWrapperARef.current.position.set(currentRadiusA, 0, zOffset)
    }
    if (iconWrapperBRef.current) {
      iconWrapperBRef.current.position.set(currentRadiusB, 0, zOffset)
    }
  })

  const ringGeom = resources.geometries.sharedRing

  return (
    <group quaternion={quaternion}>
      <group ref={orbitGroupRef}>
        {/* Pass 1: Background orbital ring portion - seamlessly renders behind the globe at renderOrder = 0 */}
        <mesh
          dispose={null}
          position={[0, 0, zOffset]}
          geometry={ringGeom}
          material={resources.materials.ringBack}
          renderOrder={0}
        />

        {/* Pass 2: Foreground orbital ring portion - crisp, prominent render in front of globe at renderOrder = 6 */}
        <mesh
          dispose={null}
          position={[0, 0, zOffset]}
          geometry={ringGeom}
          material={resources.materials.ringFront}
          renderOrder={6}
        />

        {/* IconPivot A (pure 3D anchor) */}
        {ENABLE_ORBITING_ICONS && (
          <group ref={pivotARef}>
            <group ref={iconWrapperARef} position={[radius, 0, zOffset]} />
          </group>
        )}

        {/* IconPivot B (pure 3D anchor) */}
        {ENABLE_ORBITING_ICONS && (
          <group ref={pivotBRef}>
            <group ref={iconWrapperBRef} position={[radius, 0, zOffset]} />
          </group>
        )}
      </group>
    </group>
  )
})

export default OrbitalRing
