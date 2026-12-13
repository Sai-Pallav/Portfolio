import { memo, useMemo } from 'react'
import { calculateRibbonLayout } from './ribbonLayout'
import { useSideWireData } from './wireResources'
import { WirePaths } from './WirePaths'
import { BeadedStreams } from './BeadedStreams'
import { NeuralNetworkField } from './NeuralNetworkField'
import { NetworkParticles } from './NetworkParticles'

const SHOW_NEURAL_NETWORK = true

/**
 * A single ribbon group with responsive layout, transform & positioning.
 */
export const RibbonGroup = memo(function RibbonGroup({ ribbon, viewportWidth, canvasWidth, baseThemeConfig }) {
  const wireData = useSideWireData(ribbon.side, ribbon, baseThemeConfig)
  const layout = useMemo(
    () => calculateRibbonLayout(viewportWidth, canvasWidth, ribbon),
    [viewportWidth, canvasWidth, ribbon]
  )
  const themeConfig = useMemo(() => ({
    ...baseThemeConfig,
    glowIntensity: (baseThemeConfig.glowIntensity ?? 1.0) * (ribbon.glowIntensity ?? 1.0),
    wireOpacity: (baseThemeConfig.wireOpacity ?? 0.94) * (ribbon.wireOpacity ?? 1.0),
  }), [baseThemeConfig, ribbon])
  const isLeft = ribbon.side === 'left'

  const posX = isLeft
    ? -layout.xStart - (ribbon.xOffset ?? 0)
    : layout.xStart + (ribbon.xOffset ?? 0)
  const yOffset = ribbon.yOffset ?? 0
  const zOffset = ribbon.zOffset ?? 0
  const pitchX = ribbon.pitchX ?? 0
  const yawY = ribbon.yawY ?? 0
  const tiltZ = ribbon.tiltZ ?? 0

  const position = useMemo(() => [posX, yOffset, zOffset], [posX, yOffset, zOffset])
  const scale = useMemo(
    () => [layout.scaleX, layout.scaleY, layout.scaleZ],
    [layout.scaleX, layout.scaleY, layout.scaleZ]
  )
  const rotation = useMemo(
    () => [
      (pitchX * Math.PI) / 180,
      isLeft ? (yawY * Math.PI) / 180 : -(yawY * Math.PI) / 180,
      isLeft ? -(tiltZ * Math.PI) / 180 : (tiltZ * Math.PI) / 180,
    ],
    [pitchX, yawY, tiltZ, isLeft]
  )

  return (
    <group position={position} scale={scale} rotation={rotation} dispose={null}>
      <WirePaths
        mergedLineGeo={wireData?.mergedLineGeo}
        themeConfig={themeConfig}
        innerFade={ribbon.innerFade ?? 0.04}
      />
      <BeadedStreams
        beadedStreamsGeo={wireData?.beadedStreamsGeo}
        themeConfig={themeConfig}
        nodeScale={layout.nodeScale}
      />
      {SHOW_NEURAL_NETWORK && (
        <NeuralNetworkField
          themeConfig={themeConfig}
          baseGlowIntensity={baseThemeConfig.glowIntensity ?? 1.0}
          nodeScale={layout.nodeScale}
          innerFade={ribbon.innerFade ?? 0.04}
          side={ribbon.side}
        />
      )}
      <NetworkParticles
        stardustGeo={wireData?.stardustGeo}
        bokehGeo={wireData?.bokehGeo}
        themeConfig={themeConfig}
      />
    </group>
  )
})
