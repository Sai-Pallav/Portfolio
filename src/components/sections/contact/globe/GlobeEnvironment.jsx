import { useCallback, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LERP, MOTION, lerpFI } from './globeConfig'

export function CameraRig({ distanceFactor, reducedMotion }) {
  const drift = MOTION.camera
  const camera = useThree(state => state.camera)
  const easedFactor = useRef(1.0)
  const timeAccum = useRef(0)
  const lastX = useRef(0)
  const lastY = useRef(0)

  useLayoutEffect(() => {
    if (!reducedMotion) return
    camera.position.set(0, 0, camera.position.z)
    camera.lookAt(0, 0, 0)
    lastX.current = lastY.current = timeAccum.current = 0
    easedFactor.current = 1
  }, [camera, reducedMotion])

  useFrame((state, delta) => {
    if (reducedMotion) return
    const safeDelta = Math.min(delta, MOTION.maxDelta)

    // Wrap time accumulator (Issue #4)
    timeAccum.current = (timeAccum.current + safeDelta) % MOTION.timeWrap
    const t = timeAccum.current

    easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
    const f = easedFactor.current

    const nextX = (Math.sin(t * drift.xSin) * drift.primary + Math.cos(t * drift.xCos) * drift.secondary) * f
    const nextY = (Math.cos(t * drift.yCos) * drift.primary + Math.sin(t * drift.ySin) * drift.secondary) * f

    state.camera.position.x = nextX
    state.camera.position.y = nextY

    // Issue #18: Clamp lookAt matrix calculations to subpixel offsets
    if (Math.abs(nextX - lastX.current) > 0.0001 || Math.abs(nextY - lastY.current) > 0.0001) {
      state.camera.lookAt(0, 0, 0)
      lastX.current = nextX
      lastY.current = nextY
    }
  })
  return null
}

export function Lights({ theme }) {
  const { palette } = theme
  const lightRef = useRef()
  const ambientRef = useRef()

  const syncLights = useCallback(() => {
    if (lightRef.current) {
      lightRef.current.color.set(palette.primary)
      lightRef.current.intensity = 2.2 * palette.lumComp
    }
    if (ambientRef.current) {
      ambientRef.current.color.set('#ffffff').lerp(new THREE.Color(palette.primary), 0.08)
      ambientRef.current.intensity = 0.25 * Math.min(1.15, Math.max(0.85, palette.lumComp))
    }
  }, [palette])

  useLayoutEffect(() => {
    syncLights()
    return theme.subscribe(syncLights)
  }, [theme, syncLights])

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.25} />
      <hemisphereLight args={['#ffffff', '#090913', 0.30]} />
      {/* Specular directional light creating subtle highlight on upper-right */}
      <directionalLight position={[5, 4, 4]} intensity={1.2} color="#ffffff" />
      {/* Deep back rim light */}
      <pointLight ref={lightRef} position={[-4, -1, -4]} intensity={2.2 * palette.lumComp} color={palette.primary} distance={12} decay={2.2} />
    </>
  )
}

export function MicroParticles({ resources, distanceFactor, reducedMotion }) {
  const pointsRef = useRef()
  const easedFactor = useRef(1.0)

  useLayoutEffect(() => {
    if (!reducedMotion) return
    pointsRef.current.rotation.set(0, 0, 0)
    easedFactor.current = 1
  }, [reducedMotion])

  useFrame((state, delta) => {
    if (reducedMotion) return
    const safeDelta = Math.min(delta, MOTION.maxDelta)
    easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
    const f = easedFactor.current
    pointsRef.current.rotation.y += safeDelta * (MOTION.particlesY * f)
    pointsRef.current.rotation.x += safeDelta * (MOTION.particlesX * f)
  })

  return (
    <points ref={pointsRef} dispose={null} geometry={resources.geometries.microParticles} material={resources.materials.microParticles} />
  )
}
