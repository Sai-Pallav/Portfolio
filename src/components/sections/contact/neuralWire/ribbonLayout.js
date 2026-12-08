import { MathUtils } from 'three'

export function calculateRibbonLayout(viewportWidth, canvasWidth, ribbonConfig) {
  const baseStart = MathUtils.mapLinear(MathUtils.clamp(viewportWidth, 5.5, 8.5), 5.5, 8.5, 1.65, 2.30)
  const innerExtension = (ribbonConfig.innerExtension ?? 0) - (ribbonConfig.innerGap ?? 0)
  const xStart = Math.max(0.05, baseStart - innerExtension)
  const baseEnd = Math.max(viewportWidth * 0.64, 7.2)
  const outerExtension = (ribbonConfig.outerExtension ?? 1.5) * 1.2 + (ribbonConfig.outerXOffset ?? 0)
  const xEnd = Math.max(xStart + 2, baseEnd + outerExtension)
  const span = (xEnd - xStart) * (ribbonConfig.lengthMultiplier ?? 1)

  // Fit more of the ribbon between the globe and screen edge on phones.
  const compactWidth = MathUtils.lerp(0.72, 1, MathUtils.smoothstep(canvasWidth, 390, 768))
  const scaleX = (span / 10) * compactWidth
  const scaleY = MathUtils.clamp(span * 0.18, 0.60, 1.35) * (ribbonConfig.breadthMultiplier ?? 1)
  const scaleZ = ribbonConfig.depthMultiplier ?? 1
  const nodeScale = MathUtils.clamp(scaleY, 0.65, 1.35) * (ribbonConfig.nodeScale ?? 1)

  return { xStart, scaleX, scaleY, scaleZ, nodeScale }
}
