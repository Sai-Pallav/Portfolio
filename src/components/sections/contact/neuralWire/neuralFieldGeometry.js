import { getWaveProfileInput, H_VAL } from './generateWireGeometry.js'
import { GeometryBuffers, getGeometryMath, describeGeometry, reconstructFieldLayers, reconstructMergedNeuralField, trimToReach } from './geometryTransfer.js'
import { generateRefinedNeuralBuffers, MIN_NEURAL_LAYOUT_SCALE } from './neuralPocketBounds.js'
import { calculateRibbonLayout } from './ribbonLayout.js'
import { MathUtils } from './animationConstants.js'
import { arrangeHubBuffers } from './hubHighlights.js'

// Largest distance a node wanders from its rest position, in CSS pixels.
export const NEURAL_WANDER_PX = 18.0
// On-screen size of one layout unit at the reference 1920 px layout; the wander scales with it so stars
// keep the same relative freedom on narrower screens, where the wings are packed into fewer pixels.
const NEURAL_WANDER_REF_PX_PER_ISO = 72.4

const TRANSFORM_KEYS = [
  'xOffset',
  'yOffset',
  'zOffset',
  'tiltZ',
  'pitchX',
  'yawY',
  'lengthMultiplier',
  'breadthMultiplier',
  'depthMultiplier',
  'innerExtension',
  'innerGap',
  'outerExtension',
  'outerXOffset',
]

/** Immutable snapshots for the wave sampler and its screen-space projection. */
export function buildNeuralGeometryInput(config) {
  return JSON.stringify(getWaveProfileInput(config))
}

export function buildNeuralTransformInput(config) {
  return JSON.stringify(Object.fromEntries(TRANSFORM_KEYS.map(key => [key, config[key]])))
}

// How a wing's layout units map to world space; also what the field builders sample in.
function wingProjection(layout, ribbonConfig) {
  const worldX = layout.scaleX * Math.max(0.25, Math.abs(Math.cos(((ribbonConfig.yawY ?? 0) * Math.PI) / 180)))
  return {
    layout,
    worldX,
    aspect: layout.scaleY / worldX,
    xScale: MathUtils.clamp(worldX / 0.72, MIN_NEURAL_LAYOUT_SCALE, 2.2),
  }
}

// Helper to compute ribbon transformation matrix matching RibbonGroup
function getRibbonMatrix(math, ribbon, layout) {
  const isLeft = ribbon.side === 'left'

  const posX = isLeft
    ? -layout.xStart - (ribbon.xOffset ?? 0)
    : layout.xStart + (ribbon.xOffset ?? 0)

  const pos = new math.Vector3(
    posX,
    ribbon.yOffset ?? 0,
    ribbon.zOffset ?? 0
  )

  const rot = new math.Euler(
    ((ribbon.pitchX ?? 0) * Math.PI) / 180,
    isLeft
      ? ((ribbon.yawY ?? 0) * Math.PI) / 180
      : -((ribbon.yawY ?? 0) * Math.PI) / 180,
    isLeft
      ? -((ribbon.tiltZ ?? 0) * Math.PI) / 180
      : ((ribbon.tiltZ ?? 0) * Math.PI) / 180
  )

  const scale = new math.Vector3(layout.scaleX, layout.scaleY, layout.scaleZ)

  const mat = new math.Matrix4()
  mat.compose(pos, new math.Quaternion().setFromEuler(rot), scale)
  return mat
}

function buildWing(math, side, geometryInput, transformInput, projection, ribbonLayout) {
  const { viewport, canvasWidth, canvasHeight, camera } = projection
  const transform = JSON.parse(transformInput)
  const config = { ...JSON.parse(geometryInput), ...transform }
  const started = performance.now()
  const { layout, worldX, aspect, xScale } = wingProjection(ribbonLayout, config)
  const model = getRibbonMatrix(math, { ...config, side }, layout)
  const clipProjection = new math.Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(model)
  const pxPerWorldUnit = canvasHeight / Math.max(viewport.height, 1e-4)
  const pxPerLayoutUnit = (worldX / xScale) * pxPerWorldUnit
  const wanderPx = NEURAL_WANDER_PX * Math.min(pxPerLayoutUnit / NEURAL_WANDER_REF_PX_PER_ISO, 1.4)
  // Compare rest positions in the same projected units as screen-plane wander.
  const toLayoutUnits = 0.5 * xScale / worldX
  const wanderProjection = new math.Matrix4()
    .makeScale(viewport.width * toLayoutUnits, viewport.height * toLayoutUnits, 1)
    .multiply(camera.projectionMatrix)
    .multiply(camera.matrixWorldInverse)
    .multiply(model)
  const signalViewport = { projection: clipProjection, width: canvasWidth, height: canvasHeight, wanderPx }
  const field = generateRefinedNeuralBuffers(math, side, H_VAL, config, aspect, xScale, wanderProjection, signalViewport)
  return { field, transform, wanderPx, dt: performance.now() - started }
}

// Merge left and right wing BufferGeometries into a single draw call with full affine transforms
function mergeTransformedGeometries(math, geoA, matA, geoB, matB) {
  const vA = geoA?.attributes?.position ? geoA.attributes.position.count : 0
  const vB = geoB?.attributes?.position ? geoB.attributes.position.count : 0
  const total = vA + vB
  if (total === 0) return null

  const refGeo = vA > 0 ? geoA : geoB
  const merged = new GeometryBuffers(math)

  const mA = matA.elements
  const a0 = mA[0], a1 = mA[1], a2 = mA[2]
  const a4 = mA[4], a5 = mA[5], a6 = mA[6]
  const a8 = mA[8], a9 = mA[9], a10 = mA[10]
  const a12 = mA[12], a13 = mA[13], a14 = mA[14]

  const mB = matB.elements
  const b0 = mB[0], b1 = mB[1], b2 = mB[2]
  const b4 = mB[4], b5 = mB[5], b6 = mB[6]
  const b8 = mB[8], b9 = mB[9], b10 = mB[10]
  const b12 = mB[12], b13 = mB[13], b14 = mB[14]

  for (const attrName in refGeo.attributes) {
    const attrA = vA > 0 ? geoA.attributes[attrName] : null
    const attrB = vB > 0 ? geoB.attributes[attrName] : null
    if (vA > 0 && !attrA) continue
    if (vB > 0 && !attrB) continue

    const sampleAttr = attrA || attrB
    const itemSize = sampleAttr.itemSize
    const arr = new sampleAttr.array.constructor(total * itemSize)

    if (attrName === 'position' || attrName === 'aPeerPos' || attrName === 'aFlowAxis' || attrName === 'aFlowNormal') {
      const isDirection = attrName === 'aFlowAxis' || attrName === 'aFlowNormal'
      if (attrA) {
        const srcA = attrA.array
        for (let i = 0, j = 0; i < vA; i++, j += 3) {
          const x = srcA[j], y = srcA[j + 1], z = srcA[j + 2]
          arr[j] = a0 * x + a4 * y + a8 * z + (isDirection ? 0 : a12)
          arr[j + 1] = a1 * x + a5 * y + a9 * z + (isDirection ? 0 : a13)
          arr[j + 2] = a2 * x + a6 * y + a10 * z + (isDirection ? 0 : a14)
        }
      }
      if (attrB) {
        const srcB = attrB.array
        const offset = vA * 3
        for (let i = 0, j = 0; i < vB; i++, j += 3) {
          const x = srcB[j], y = srcB[j + 1], z = srcB[j + 2]
          arr[offset + j] = b0 * x + b4 * y + b8 * z + (isDirection ? 0 : b12)
          arr[offset + j + 1] = b1 * x + b5 * y + b9 * z + (isDirection ? 0 : b13)
          arr[offset + j + 2] = b2 * x + b6 * y + b10 * z + (isDirection ? 0 : b14)
        }
      }
    } else {
      if (attrA) arr.set(attrA.array, 0)
      if (attrB) arr.set(attrB.array, vA * itemSize)
      if (attrName === 'aPocketFrame' && itemSize === 4) {
        for (let i = 0; i < vA; i++) arr[i * 4 + 3] = 0.0
        for (let i = 0; i < vB; i++) arr[(vA + i) * 4 + 3] = 1.0
      }
    }

    merged.setAttribute(attrName, new math.BufferAttribute(arr, itemSize))
  }

  if (geoA?.index || geoB?.index) {
    const idxA = geoA?.index ? geoA.index.array : []
    const idxB = geoB?.index ? geoB.index.array : []
    const IndexArray = total > 65535 ? Uint32Array : Uint16Array
    const indices = new IndexArray(idxA.length + idxB.length)
    if (idxA.length > 0) indices.set(idxA, 0)
    for (let i = 0; i < idxB.length; i++) {
      indices[idxA.length + i] = idxB[i] + vA
    }
    merged.setIndex(new math.BufferAttribute(indices, 1))
  }

  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

/** Phones draw only what can reach the screen. The full network is still planned, so nothing visible moves. */
function trimField(math, linesGeo, pointsGeo, reach) {
  const coords = geometry => geometry.attributes.aRelativeCoord.array
  const pointU = vertex => {
    const u = coords(pointsGeo)[4 * vertex]
    // A signal is drawn between two nodes, so either end can bring it on screen.
    const isSignal = pointsGeo.attributes.aPointStyle.array[4 * vertex + 2] < -1.5
    return isSignal ? Math.min(u, pointsGeo.attributes.aPeerCyl.array[4 * vertex + 3]) : u
  }
  return [
    trimToReach(math, linesGeo, reach, vertex => coords(linesGeo)[4 * vertex], true),
    trimToReach(math, pointsGeo, reach, pointU, false),
  ]
}

/** Merge both projected wings into the root portal's three draw calls. */
function mergeFields(math, leftFieldData, rightFieldData, projection, linkSides, layoutLeft, layoutRight) {
  const { canvasWidth, canvasHeight, camera } = projection
  const leftConfig = leftFieldData.transform
  const rightConfig = rightFieldData.transform
  const mergeStarted = performance.now()
  const leftField = leftFieldData.field
  const rightField = rightFieldData.field

  const matLeft = getRibbonMatrix(math, { ...leftConfig, side: 'left' }, layoutLeft)
  const matRight = getRibbonMatrix(math, { ...rightConfig, side: 'right' }, layoutRight)

  const leftXAxis = new math.Vector3().setFromMatrixColumn(matLeft, 0)
  const leftFlowAxis = new math.Vector3().setFromMatrixColumn(matLeft, 1)
  const rightXAxis = new math.Vector3().setFromMatrixColumn(matRight, 0)
  const rightFlowAxis = new math.Vector3().setFromMatrixColumn(matRight, 1)

  const mergedLinesGeo = mergeTransformedGeometries(math, leftField.linesGeo, matLeft, rightField.linesGeo, matRight)
  const mergedPointsGeo = mergeTransformedGeometries(math, leftField.pointsGeo, matLeft, rightField.pointsGeo, matRight)
  // Use the same motion budget for placement and for the shaders.
  const wanderPx = [leftFieldData.wanderPx, rightFieldData.wanderPx]
  arrangeHubBuffers(math, mergedPointsGeo, mergedLinesGeo, camera, canvasWidth, canvasHeight, [leftFlowAxis, rightFlowAxis], { linkSides, wanderPx })
  const mergedHazeGeo = mergeTransformedGeometries(math, leftField.hazeGeo, matLeft, rightField.hazeGeo, matRight)
  const reach = layoutLeft.visibleReach === undefined || layoutRight.visibleReach === undefined
    ? undefined
    : Math.max(layoutLeft.visibleReach, layoutRight.visibleReach)
  const [visibleLinesGeo, visiblePointsGeo] = trimField(math, mergedLinesGeo, mergedPointsGeo, reach)
  const mergeDt = performance.now() - mergeStarted

  return {
    signalRoutes: {
      left: leftField.pointsGeo.userData.signalRouteCount ?? 0,
      right: rightField.pointsGeo.userData.signalRouteCount ?? 0,
    },
    topology: {
      bridges: [leftField.pointsGeo.userData.bridgeCount ?? 0, rightField.pointsGeo.userData.bridgeCount ?? 0],
      clusters: [leftField.pointsGeo.userData.clusterCount ?? 0, rightField.pointsGeo.userData.clusterCount ?? 0],
    },
    linesGeo: describeGeometry(visibleLinesGeo),
    pointsGeo: describeGeometry(visiblePointsGeo),
    hazeGeo: describeGeometry(mergedHazeGeo),
    wanderPx,
    leftXAxis: leftXAxis.toArray(),
    leftFlowAxis: leftFlowAxis.toArray(),
    rightXAxis: rightXAxis.toArray(),
    rightFlowAxis: rightFlowAxis.toArray(),
    timings: {
      left: leftFieldData.dt,
      right: rightFieldData.dt,
      merge: mergeDt,
      total: leftFieldData.dt + rightFieldData.dt + mergeDt,
    },
  }
}

/** Snapshot both camera matrices at full precision. No camera, renderer or store crosses threads. */
export function getNeuralGeometryKey(leftConfig, rightConfig, linkSides, projection) {
  const { camera, viewport, canvasWidth, canvasHeight } = projection
  const left = [buildNeuralGeometryInput(leftConfig), buildNeuralTransformInput(leftConfig)]
  const right = [buildNeuralGeometryInput(rightConfig), buildNeuralTransformInput(rightConfig)]
  const layout = ([, transform]) => calculateRibbonLayout(viewport.width, canvasWidth, JSON.parse(transform))
  return JSON.stringify({
    left,
    right,
    linkSides,
    layoutLeft: layout(left),
    layoutRight: layout(right),
    projection: {
      viewport: { width: viewport.width, height: viewport.height },
      canvasWidth, canvasHeight,
      camera: {
        projectionMatrix: { elements: camera.projectionMatrix.elements },
        matrixWorldInverse: { elements: camera.matrixWorldInverse.elements },
      },
    },
  })
}

/** Only the final three layers escape. Wing buffers are CPU scratch space. */
export function generateMergedNeuralFieldBuffers({ left, right, projection, linkSides, layoutLeft, layoutRight }, math) {
  const a = buildWing(math, 'left', ...left, projection, layoutLeft)
  const b = buildWing(math, 'right', ...right, projection, layoutRight)
  return mergeFields(math, a, b, projection, linkSides, layoutLeft, layoutRight)
}

// Keep the synchronous APIs for callers that own individual wing geometries.
export function generateWingField(side, geometryInput, transformInput, projection) {
  const layout = calculateRibbonLayout(projection.viewport.width, projection.canvasWidth, JSON.parse(transformInput))
  const wing = buildWing(getGeometryMath(), side, geometryInput, transformInput, projection, layout)
  const { linesGeo, pointsGeo, hazeGeo } = wing.field
  wing.field = reconstructFieldLayers({
    linesGeo: describeGeometry(linesGeo),
    pointsGeo: describeGeometry(pointsGeo),
    hazeGeo: describeGeometry(hazeGeo),
  })
  return wing
}

export function mergeNeuralFields(left, right, projection, linkSides) {
  const layout = wing => calculateRibbonLayout(projection.viewport.width, projection.canvasWidth, wing.transform)
  return reconstructMergedNeuralField(mergeFields(getGeometryMath(), left, right, projection, linkSides, layout(left), layout(right)))
}

/** Source wings and the merged portal own separate geometries. */
export function disposeNeuralField(data) {
  if (!data || data.disposed) return
  data.disposed = true
  const { linesGeo, pointsGeo, hazeGeo } = data.field ?? data
  for (const geometry of new Set([linesGeo, pointsGeo, hazeGeo])) geometry?.dispose()
}

export function disposeNeuralMaterials(materials) {
  if (!materials || materials.disposed) return
  materials.disposed = true
  materials.lineMat.dispose()
  materials.pointMat.dispose()
  materials.hazeMat.dispose()
}
