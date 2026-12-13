import { useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import { useStore, useThree } from '@react-three/fiber'
import { CONTACT_RINGS } from '../contactActions.js'
import { getGlobeScale, ORBIT_RING_ANGLES, ORBIT_RING_QUATERNIONS, RINGS } from './globeConfig'
import { createGlobeResources, disposeGlobeResources, syncGlobeResourceTheme } from './globeResources'
import { CameraRig, Lights, MicroParticles } from './GlobeEnvironment'
import GlobeBody from './GlobeBody'
import OrbitalRing from './OrbitalRing'
import SocialIconsCoordinator from './SocialIconsCoordinator'

// One subscription per mounted scene. React can discard speculative renders
// without allocating GPU objects, and replay creates a fresh snapshot.
function createResourceOwner(theme) {
  let current = null
  return {
    getSnapshot: () => current,
    subscribe(notify) {
      const owned = createGlobeResources(theme.palette)
      const unsubscribe = theme.subscribe(() => syncGlobeResourceTheme(owned, theme.palette))
      current = owned
      notify()
      return () => {
        unsubscribe()
        current = null
        disposeGlobeResources(owned)
      }
    },
  }
}

export default function GlobeScene({ theme, distanceFactor, iconRegistry, reducedMotion, isActive }) {
  const { size, invalidate } = useThree()
  const width = size.width
  const store = useStore()

  useLayoutEffect(() => {
    if (!isActive) {
      store.getState().internal.frames = 0
      return
    }
    if (reducedMotion) {
      // A resting scene needs one repaint on entry, resume or palette change.
      invalidate()
      return theme.subscribe(invalidate)
    }
  }, [isActive, reducedMotion, theme, invalidate, store])

  const scale = useMemo(() => getGlobeScale(width), [width])
  const owner = useMemo(() => createResourceOwner(theme), [theme])
  const resources = useSyncExternalStore(owner.subscribe, owner.getSnapshot)
  if (!resources || resources.disposed) return null

  return (
    <group scale={scale}>
      <Lights theme={theme} />
      <CameraRig distanceFactor={distanceFactor} reducedMotion={reducedMotion} />
      <GlobeBody resources={resources} distanceFactor={distanceFactor} reducedMotion={reducedMotion} />
      <MicroParticles resources={resources} distanceFactor={distanceFactor} reducedMotion={reducedMotion} />
      {RINGS.map((ring, index) => (
        <OrbitalRing
          key={ORBIT_RING_ANGLES[index]}
          quaternion={ORBIT_RING_QUATERNIONS[index]}
          {...ring}
          icons={CONTACT_RINGS[index]}
          resources={resources}
          distanceFactor={distanceFactor}
          iconRegistry={iconRegistry}
          reducedMotion={reducedMotion}
        />
      ))}
      {!reducedMotion && (
        <SocialIconsCoordinator iconRegistry={iconRegistry} palette={theme.palette} scale={scale} />
      )}
    </group>
  )
}
