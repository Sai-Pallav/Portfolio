import { MathUtils } from 'three'

// World width of the 1600 x 812 desktop canvas. The camera's vertical view is fixed, so measuring wave
// height here gives it the same share of the canvas on every screen.
const HEIGHT_REFERENCE_WIDTH = 13.06
// Laptop canvases end right where the ribbons fade out. Lengthen the wings there so the tips leave the screen.
const LAPTOP_REACH = 0.14

const CAMERA_DISTANCE = 8
const PHONE_MAX_WIDTH = 768
// Spare length past the screen edge for node wander, glow and wave depth.
const REACH_MARGIN = 0.08

/**
 * How far along the wing (0 to 1) a phone can see. Undefined when the whole wing should be drawn.
 * Rounded up in steps so small width changes reuse the same geometry.
 */
function measureVisibleReach(viewportWidth, canvasWidth, ribbonConfig, xStart, scaleX) {
  if (canvasWidth >= PHONE_MAX_WIDTH || ribbonConfig.pitchX || ribbonConfig.tiltZ) return undefined
  const yaw = MathUtils.degToRad(ribbonConfig.yawY ?? 0)
  const edgeSlope = viewportWidth / 2 / CAMERA_DISTANCE
  const start = xStart + (ribbonConfig.xOffset ?? 0)
  const run = 10 * scaleX * (Math.cos(yaw) + edgeSlope * Math.sin(yaw))
  if (run <= 0) return undefined
  const edge = (edgeSlope * (CAMERA_DISTANCE - (ribbonConfig.zOffset ?? 0)) - start) / run
  const reach = Math.ceil((Math.max(0, edge) + REACH_MARGIN) * 20) / 20
  return reach < 1 ? reach : undefined
}

function measureSpan(viewportWidth, ribbonConfig) {
  const baseStart = MathUtils.mapLinear(MathUtils.clamp(viewportWidth, 5.5, 8.5), 5.5, 8.5, 1.65, 2.30)
  const innerExtension = (ribbonConfig.innerExtension ?? 0) - (ribbonConfig.innerGap ?? 0)
  const xStart = Math.max(0.05, baseStart - innerExtension)
  const baseEnd = Math.max(viewportWidth * 0.64, 7.2)
  const outerExtension = (ribbonConfig.outerExtension ?? 1.5) * 1.2 + (ribbonConfig.outerXOffset ?? 0)
  const xEnd = Math.max(xStart + 2, baseEnd + outerExtension)
  return { xStart, span: (xEnd - xStart) * (ribbonConfig.lengthMultiplier ?? 1) }
}

export function calculateRibbonLayout(viewportWidth, canvasWidth, ribbonConfig) {
  const { xStart, span } = measureSpan(viewportWidth, ribbonConfig)
  const { span: referenceSpan } = measureSpan(HEIGHT_REFERENCE_WIDTH, ribbonConfig)
  const breadth = ribbonConfig.breadthMultiplier ?? 1
  const breadthFor = length => MathUtils.clamp(length * 0.18, 0.60, 1.35) * breadth

  // Fit more of the ribbon between the globe and screen edge on phones.
  const compactWidth = MathUtils.lerp(0.72, 1, MathUtils.smoothstep(canvasWidth, 390, 768))
  const laptop = MathUtils.smoothstep(canvasWidth, 1100, 1366) * (1 - MathUtils.smoothstep(canvasWidth, 1440, 1760))
  const scaleX = (span / 10) * compactWidth * (1 + LAPTOP_REACH * laptop)
  const scaleY = breadthFor(referenceSpan)
  const scaleZ = ribbonConfig.depthMultiplier ?? 1
  // Stars still size with the visible wing, so wave height does not change them.
  const nodeScale = MathUtils.clamp(breadthFor(span), 0.65, 1.35) * (ribbonConfig.nodeScale ?? 1)

  const visibleReach = measureVisibleReach(viewportWidth, canvasWidth, ribbonConfig, xStart, scaleX)
  return { xStart, scaleX, scaleY, scaleZ, nodeScale, visibleReach }
}
