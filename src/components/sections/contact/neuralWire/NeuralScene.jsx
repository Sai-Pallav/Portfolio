import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree, useFrame, useStore } from '@react-three/fiber'
import { useWireframeConfig } from './WireframeConfigContext'
import { RibbonGroup } from './RibbonGroup'
import {
  FlowTimeContext,
  FlowTrigContext,
  NeuralTimeContext,
  FLOW_OMEGA,
} from './animationContract'

const REST = { waveTime: 0, neuralTime: 0, wanderTime: 0, ambientTime: 0 }

function syncUniforms(snapshot, timeUniform, flowTrigUniform, neuralClocks) {
  timeUniform.value = snapshot.waveTime
  const angle = FLOW_OMEGA * snapshot.waveTime
  flowTrigUniform.value.set(Math.cos(angle), Math.sin(angle))
  neuralClocks.signal.value = snapshot.neuralTime
  neuralClocks.wander.value = snapshot.wanderTime
  neuralClocks.ambient.value = snapshot.ambientTime
}

/** One frame loop supplies both wings and their merged neural portal. */
export default function NeuralScene({ baseThemeConfig, isActive, reducedMotion, sceneStoreRef }) {
  const { viewport, invalidate, size } = useThree()
  const store = useStore()
  const { ribbons, animationSpeeds, clockStore } = useWireframeConfig()
  const timeUniform = useMemo(() => ({ value: 0 }), [])
  const flowTrigUniform = useMemo(() => ({ value: new THREE.Vector2(1, 0) }), [])
  const neuralClocks = useMemo(() => ({ signal: { value: 0 }, wander: { value: 0 }, ambient: { value: 0 } }), [])
  const neuralMotion = useMemo(() => ({ ...neuralClocks, reducedMotion }), [neuralClocks, reducedMotion])

  useLayoutEffect(() => {
    if (sceneStoreRef) sceneStoreRef.current = store
    return () => {
      if (sceneStoreRef && sceneStoreRef.current === store) {
        sceneStoreRef.current = null
      }
    }
  }, [sceneStoreRef, store])

  // Render the resting pose without overwriting the user's paused phases or
  // advancing the clock. Recovery and live preference changes use the same path.
  useLayoutEffect(() => {
    const sync = () => {
      const snapshot = reducedMotion ? REST : clockStore.getSnapshot()
      syncUniforms(snapshot, timeUniform, flowTrigUniform, neuralClocks)
    }
    sync()
    return clockStore.subscribeControls(() => {
      sync()
      if (isActive) invalidate()
    })
  }, [clockStore, reducedMotion, isActive, timeUniform, flowTrigUniform, neuralClocks, invalidate])

  useLayoutEffect(() => {
    if (!isActive) {
      store.getState().internal.frames = 0
      return
    }
    // Demand scenes still repaint on explicit changes and viewport re-entry.
    invalidate()
  }, [isActive, reducedMotion, baseThemeConfig, viewport.width, viewport.height, ribbons, store, invalidate])

  useFrame((_, delta) => {
    if (!isActive || reducedMotion) return
    const snapshot = clockStore.advance(delta, animationSpeeds)
    syncUniforms(snapshot, timeUniform, flowTrigUniform, neuralClocks)
  })

  return (
    <FlowTimeContext.Provider value={timeUniform}>
      <FlowTrigContext.Provider value={flowTrigUniform}>
        <NeuralTimeContext.Provider value={neuralMotion}>
          <group>
            {ribbons.map(ribbon => (
              <RibbonGroup
                key={ribbon.id}
                ribbon={ribbon}
                viewportWidth={viewport.width}
                canvasWidth={size.width}
                baseThemeConfig={baseThemeConfig}
              />
            ))}
          </group>
        </NeuralTimeContext.Provider>
      </FlowTrigContext.Provider>
    </FlowTimeContext.Provider>
  )
}
