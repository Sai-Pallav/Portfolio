import Contact3DObject from './Contact3DObject'
import SideWireNetwork from './neuralWire/SideWireNetwork'
import { WireframeConfigProvider } from './neuralWire/WireframeConfigContext'
import WireframeController from './neuralWire/WireframeController'

export default function ContactSceneLayer({
  SceneFrame, sceneRef, isInView, isControllerInView = isInView, isDocumentVisible, reducedMotion, themeKey, wireTheme, clipboard,
}) {
  const isActive = isInView && isDocumentVisible

  return (
    <WireframeConfigProvider>
      <SceneFrame
        sceneRef={sceneRef}
        wire={<SideWireNetwork isActive={isActive} reducedMotion={reducedMotion} baseThemeConfig={wireTheme} />}
      >
        <Contact3DObject
          isActive={isActive}
          reducedMotion={reducedMotion}
          themeKey={themeKey}
          wireTheme={wireTheme}
          clipboard={clipboard}
        />
      </SceneFrame>
      <WireframeController isInView={isControllerInView} />
    </WireframeConfigProvider>
  )
}
