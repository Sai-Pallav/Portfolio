import { memo, useEffect, useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { motion } from 'framer-motion'
import ContactActions from './ContactActions.jsx'
import ContactCanvasBoundary from './ContactCanvasBoundary'
import { useContactWebGL } from './hooks/useContactWebGL'
import { ENABLE_ORBITING_ICONS, NOOP_EVENTS, SCENE_CONFIG } from './globe/globeConfig'
import { useGlobeTheme } from './globe/globeTheme'
import { createGlobeIconRegistry } from './globe/iconRegistry'
import { useGlobeProximity } from './globe/useGlobeProximity'
import GlobeScene from './globe/GlobeScene'

const Contact3DObject = memo(function Contact3DObject({ isActive, reducedMotion, themeKey, wireTheme, clipboard }) {
  const containerRef = useRef(null)
  const theme = useGlobeTheme(themeKey, wireTheme)
  const iconRegistry = useMemo(createGlobeIconRegistry, [])
  useEffect(() => iconRegistry.clear, [iconRegistry])

  const {
    status, canvasKey, canRenderCanvas: webglSupported, isFallbackActive,
    createRenderer, handleCanvasCreated, handleBoundaryError,
  } = useContactWebGL({ enabled: true, label: 'globe' })
  const isCanvasActive = isActive && webglSupported
  const distanceFactor = useGlobeProximity(containerRef, isCanvasActive && !reducedMotion)
  const staticActions = reducedMotion || isFallbackActive

  return (
    <motion.div
      ref={containerRef}
      initial={staticActions ? false : { opacity: 0, scale: 0.92 }}
      animate={staticActions ? { opacity: 1, scale: 1 } : undefined}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={staticActions ? { duration: 0 } : { duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
      className="contact-globe relative w-full aspect-square max-w-[380px] lg:max-w-[420px] z-10 pointer-events-none flex items-center justify-center"
    >
      <div className="contact-globe-glow" />

      <div className="absolute inset-0 pointer-events-none">
        {webglSupported && canvasKey > 0 && (
          <ContactCanvasBoundary resetKey={canvasKey} onError={handleBoundaryError}>
            <Canvas
              key={canvasKey}
              frameloop={isCanvasActive ? (reducedMotion ? 'demand' : 'always') : 'never'}
              events={NOOP_EVENTS}
              resize={{ offsetSize: true, scroll: false }}
              dpr={SCENE_CONFIG.dpr}
              gl={createRenderer}
              onCreated={handleCanvasCreated}
              camera={SCENE_CONFIG.camera}
              style={{ pointerEvents: 'none', opacity: 1 }}
            >
              {status === 'ready' && (
                <GlobeScene
                  theme={theme}
                  distanceFactor={distanceFactor}
                  iconRegistry={iconRegistry}
                  reducedMotion={reducedMotion}
                  isActive={isCanvasActive}
                />
              )}
            </Canvas>
          </ContactCanvasBoundary>
        )}
        <ContactActions
          mode={staticActions || !ENABLE_ORBITING_ICONS ? 'static' : 'projected'}
          getEntry={iconRegistry.getEntry}
          hoveredCountRef={iconRegistry.hoveredCountRef}
          glowColor={theme.palette.primary}
          {...clipboard}
        />
      </div>
    </motion.div>
  )
})

export default Contact3DObject
