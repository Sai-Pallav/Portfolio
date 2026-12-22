import { useLayoutEffect, useRef, useSyncExternalStore, memo } from 'react'
import { Canvas } from '@react-three/fiber'
import ContactCanvasBoundary from '../ContactCanvasBoundary'
import { useContactWebGL } from '../hooks/useContactWebGL'
import { DEFAULT_ANIMATION_SPEEDS, useWireframeConfig } from './WireframeConfigContext'
import NeuralScene from './NeuralScene'

const CANVAS_CAMERA_CONFIG = { position: [0, 0, 8], fov: 45 }
const CANVAS_STYLE = { pointerEvents: 'none', width: '100%', height: '100%' }

export default memo(function SideWireNetwork({ isActive, reducedMotion, baseThemeConfig }) {
  const {
    status, canvasKey, canRenderCanvas, createRenderer, handleCanvasCreated, handleBoundaryError,
  } = useContactWebGL({ enabled: true, label: 'side-wire' })
  const { animationSpeeds, clockStore } = useWireframeConfig()
  const { wavesPaused: isWavePaused, neuralPaused: isNeuralPaused } = useSyncExternalStore(
    clockStore.subscribeControls,
    clockStore.getControlSnapshot,
    clockStore.getControlSnapshot
  )
  const sceneStoreRef = useRef(null)

  const waveActive = !isWavePaused && (animationSpeeds?.waveSpeed ?? 1) > 0
  const neuralActive = !isNeuralPaused && (
    (animationSpeeds?.neuralSpeed ?? DEFAULT_ANIMATION_SPEEDS.neuralSpeed) > 0 ||
    (animationSpeeds?.nodeWanderSpeed ?? DEFAULT_ANIMATION_SPEEDS.nodeWanderSpeed) > 0
  )
  const needsContinuousFrames = !reducedMotion && (waveActive || neuralActive)

  useLayoutEffect(() => {
    const st = sceneStoreRef.current?.getState()
    if (st && !isActive) {
      st.internal.frames = 0
    }
  }, [isActive])

  if (!canRenderCanvas || !canvasKey) return null

  return (
    <div className="w-full h-full pointer-events-none relative flex items-center justify-center">
      <ContactCanvasBoundary resetKey={canvasKey} onError={handleBoundaryError}>
        <Canvas
          key={canvasKey}
          frameloop={isActive ? (needsContinuousFrames ? 'always' : 'demand') : 'never'}
          resize={{ offsetSize: true, scroll: false }}
          dpr={[1, 1.5]}
          gl={createRenderer}
          onCreated={handleCanvasCreated}
          camera={CANVAS_CAMERA_CONFIG}
          style={CANVAS_STYLE}
        >
          {status === 'ready' && (
            <NeuralScene
              baseThemeConfig={baseThemeConfig}
              isActive={isActive}
              reducedMotion={reducedMotion}
              sceneStoreRef={sceneStoreRef}
            />
          )}
        </Canvas>
      </ContactCanvasBoundary>
    </div>
  )
})
