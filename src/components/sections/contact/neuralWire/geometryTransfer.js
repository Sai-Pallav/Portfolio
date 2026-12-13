import { Box3, BufferAttribute, BufferGeometry, Color, Euler, Matrix3, Matrix4, Quaternion, Sphere, Vector3 } from 'three'
import { NeuralWireGraph } from './neuralGraphModel.js'

// The synchronous path reuses the main renderer's Three.js classes. The worker
// supplies just the equivalent CPU modules, without the browser entry point.
export function getGeometryMath() {
  return { Box3, BufferAttribute, Color, Euler, Matrix3, Matrix4, Quaternion, Vector3 }
}

/**
 * @typedef {{array: Float32Array|Uint16Array|Uint32Array, itemSize: number, normalized: boolean, count: number}} Attribute
 * @typedef {{attributes: Record<string, Attribute>, index: Attribute|null, userData: object,
 *   boundingBox: {min: number[], max: number[]}|null, boundingSphere: {center: number[], radius: number}|null}} Geometry
 * @typedef {{geometries: Record<string, Geometry>, aliases: Record<string, string|null>,
 *   graph: {side: string, primaryFilamentPaths: object[], branchPaths: object[]}}} SideWirePayload
 * @typedef {{linesGeo: Geometry|null, pointsGeo: Geometry|null, hazeGeo: Geometry|null,
 *   leftXAxis: number[], leftFlowAxis: number[], rightXAxis: number[], rightFlowAxis: number[],
 *   signalRoutes: {left: number, right: number}, topology: {bridges: number[], clusters: number[]},
 *   wanderPx: number[], timings: {left: number, right: number, merge: number, total: number}}} NeuralPayload
 */

// CPU-only scratch storage. BufferAttribute supplies the same component accessors
// used by the hub selector. Only plain records and typed arrays cross the boundary.
export class GeometryBuffers {
  constructor(math) {
    this.math = math
  }

  attributes = {}
  index = null
  userData = {}
  boundingBox = null
  boundingSphere = null

  setAttribute(name, attribute) { this.attributes[name] = attribute }
  getAttribute(name) { return this.attributes[name] }
  setIndex(index) { this.index = index }

  computeBoundingBox() {
    this.boundingBox = new this.math.Box3().setFromBufferAttribute(this.attributes.position)
  }

  computeBoundingSphere() {
    const position = this.attributes.position
    const box = this.boundingBox ?? new this.math.Box3().setFromBufferAttribute(position)
    const center = box.getCenter(new this.math.Vector3())
    const point = new this.math.Vector3()
    let radiusSq = 0
    for (let i = 0; i < position.count; i++) {
      radiusSq = Math.max(radiusSq, center.distanceToSquared(point.fromBufferAttribute(position, i)))
    }
    this.boundingSphere = { center, radius: Math.sqrt(radiusSq) }
  }
}

function describeAttribute({ array, itemSize, normalized, count }) {
  return { array, itemSize, normalized, count }
}

/** @returns {Geometry|null} */
export function describeGeometry(geometry) {
  if (!geometry) return null
  const { attributes, index, userData, boundingBox, boundingSphere } = geometry
  return {
    attributes: Object.fromEntries(Object.entries(attributes).map(([k, a]) => [k, describeAttribute(a)])),
    index: index && describeAttribute(index),
    userData,
    boundingBox: boundingBox && { min: boundingBox.min.toArray(), max: boundingBox.max.toArray() },
    boundingSphere: boundingSphere && { center: boundingSphere.center.toArray(), radius: boundingSphere.radius },
  }
}

/** Preserve all legacy aliases by identity, including intentionally absent layers.
 * @returns {SideWirePayload} */
export function describeSideWireData({ graph, ...layers }) {
  const names = new Map()
  const geometries = {}
  const aliases = {}
  for (const [name, layer] of Object.entries(layers)) {
    if (layer && !names.has(layer)) {
      names.set(layer, name)
      geometries[name] = describeGeometry(layer)
    }
    aliases[name] = names.get(layer) ?? null
  }
  // Active wires register filament paths only. The canonical model is also
  // retained on primaryCoreGeo.userData for the verification scripts.
  const { side, primaryFilamentPaths, branchPaths } = graph
  return { geometries, aliases, graph: { side, primaryFilamentPaths, branchPaths } }
}

/** @param {SideWirePayload|NeuralPayload} payload @returns {ArrayBuffer[]} */
export function collectTransferableBuffers(payload) {
  const buffers = new Set()
  function visit(value) {
    if (!value || typeof value !== 'object') return
    if (ArrayBuffer.isView(value)) buffers.add(value.buffer)
    else if (value instanceof ArrayBuffer) buffers.add(value)
    else for (const child of Object.values(value)) visit(child)
  }
  visit(payload)
  return [...buffers]
}

function wrap({ array, itemSize, normalized }) {
  return new BufferAttribute(array, itemSize, normalized)
}

/** Main thread only. The attributes borrow the transferred views without a copy.
 * @param {Geometry|null} descriptor */
export function reconstructBufferGeometry(descriptor) {
  if (!descriptor) return null
  const geometry = new BufferGeometry()
  const { attributes, index, userData, boundingBox, boundingSphere } = descriptor
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, wrap(attribute))
  if (index) geometry.setIndex(wrap(index))
  geometry.userData = userData
  if (boundingBox) geometry.boundingBox = new Box3().setFromArray([...boundingBox.min, ...boundingBox.max])
  if (boundingSphere) geometry.boundingSphere = new Sphere(new Vector3().fromArray(boundingSphere.center), boundingSphere.radius)
  return geometry
}

/** @param {SideWirePayload} payload */
export function reconstructSideWireData({ geometries, aliases, graph }) {
  const canonical = Object.fromEntries(Object.entries(geometries).map(([k, g]) => [k, reconstructBufferGeometry(g)]))
  const data = {}
  for (const [name, target] of Object.entries(aliases)) data[name] = target ? canonical[target] : null
  data.graph = Object.assign(new NeuralWireGraph(graph.side), graph)
  return data
}

export function reconstructFieldLayers({ linesGeo, pointsGeo, hazeGeo }) {
  return {
    linesGeo: reconstructBufferGeometry(linesGeo),
    pointsGeo: reconstructBufferGeometry(pointsGeo),
    hazeGeo: reconstructBufferGeometry(hazeGeo),
  }
}

/** @param {NeuralPayload} payload */
export function reconstructMergedNeuralField(payload) {
  return {
    ...payload,
    ...reconstructFieldLayers(payload),
    leftXAxis: new Vector3().fromArray(payload.leftXAxis),
    leftFlowAxis: new Vector3().fromArray(payload.leftFlowAxis),
    rightXAxis: new Vector3().fromArray(payload.rightXAxis),
    rightFlowAxis: new Vector3().fromArray(payload.rightFlowAxis),
  }
}
