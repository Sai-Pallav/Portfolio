import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { LERP, MOTION, lerpFI } from './globeConfig'

export default function GlobeBody({ resources, distanceFactor, reducedMotion }) {
  const { geometries, materials } = resources
  const { pulse } = MOTION
  const wireRef = useRef()
  const innerWireRef = useRef()
  const pointsRef = useRef()
  const easedFactor = useRef(1.0)
  const timeAccum = useRef(0)

  useLayoutEffect(() => {
    if (!reducedMotion) return
    wireRef.current.rotation.set(0, 0, 0)
    innerWireRef.current.rotation.set(0, 0, 0)
    pointsRef.current.rotation.set(0, 0, 0)
    pointsRef.current.material.size = pulse.base
    timeAccum.current = 0
    easedFactor.current = 1
  }, [reducedMotion, pulse])

  useFrame((state, delta) => {
    if (reducedMotion) return
    const safeDelta = Math.min(delta, MOTION.maxDelta)
    timeAccum.current = (timeAccum.current + safeDelta) % MOTION.timeWrap
    const time = timeAccum.current

    easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
    const f = easedFactor.current

    wireRef.current.rotation.y += safeDelta * (MOTION.outerWireY * f)
    innerWireRef.current.rotation.y -= safeDelta * (MOTION.innerWireY * f)
    innerWireRef.current.rotation.x -= safeDelta * (MOTION.innerWireX * f)
    pointsRef.current.rotation.y += safeDelta * (MOTION.pointsY * f)
    pointsRef.current.rotation.x += safeDelta * (MOTION.pointsX * f)
    pointsRef.current.material.size = (pulse.base + Math.sin(time * pulse.speed) * pulse.amplitude) * (pulse.min + pulse.range * f)
  })

  return (
    <group>
      {/* 1. Translucent Cosmic Obsidian Glass Core - provides deep optical depth */}
      <mesh dispose={null} geometry={geometries.glass} material={materials.glass} name="glassCore" renderOrder={1} />

      {/* 2. Secondary Depth Grid Network */}
      <lineSegments ref={innerWireRef} dispose={null} geometry={geometries.innerWire} material={materials.innerWire} renderOrder={2} />

      {/* 3. Primary Outer Geodesic Wireframe Network */}
      <lineSegments ref={wireRef} dispose={null} geometry={geometries.outerWire} material={materials.outerWire} renderOrder={3} />

      {/* 4. Delicate Constellation Nodes at Vertices */}
      <points ref={pointsRef} dispose={null} geometry={geometries.points} material={materials.points} renderOrder={4} />

      {/* 5. Luminous Atmospheric Rim Glow (Halo) */}
      <mesh dispose={null} geometry={geometries.halo} material={materials.halo} renderOrder={5} />
    </group>
  )
}
