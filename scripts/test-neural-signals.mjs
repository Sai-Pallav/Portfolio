import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import {
  currentNeuralAnimationTime,
  currentWaveAnimationTime,
  getNeuralScrubberPhase,
  seekNeuralAnimationTime,
  SIGNAL_CYCLE_SECONDS,
  SIGNAL_FEATURE_FLASH_OFFSET,
  SIGNAL_FLASH_ATTACK_SECONDS,
} from '../src/components/sections/contact/neuralWire/animationContract.js'
import {
  generateRefinedNeuralField,
  MIN_NEURAL_LAYOUT_SCALE,
} from '../src/components/sections/contact/neuralWire/neuralPocketBounds.js'
import { calculateRibbonLayout } from '../src/components/sections/contact/neuralWire/ribbonLayout.js'
import { generateSideWireBuffers } from '../src/components/sections/contact/neuralWire/generateWireGeometry.js'
import { getGeometryMath } from '../src/components/sections/contact/neuralWire/geometryTransfer.js'
import { generateMergedNeuralFieldBuffers, getNeuralGeometryKey } from '../src/components/sections/contact/neuralWire/neuralFieldGeometry.js'

const layoutConfig = {
  breadthMultiplier: 1.7,
  depthMultiplier: 0.6,
  innerExtension: 0.8,
  outerExtension: -2,
  outerFlexibility: 0,
  outerFlare: 0,
  amplitude: 1.8,
  frequency: 0.85,
  zAmplitude: 1.5,
  wingSweep: 0,
  ribbon1Amp: 1.05,
  ribbon2Amp: 1.05,
  ribbon3Amp: 1.05,
  ribbon4Amp: 1.05,
  ribbon3YOffset: 0,
  innerGap: -0.42,
  outerXOffset: -0.4,
  outerZOffset: -0.3,
  xOffset: 0.5,
  zOffset: 0.15,
  yawY: 16,
}

function makeField(side, width, height, config, violet, useViewport = true) {
  const sign = side === 'left' ? -1 : 1
  const camera = new PerspectiveCamera(45, width / height, 0.1, 1000)
  camera.position.z = 8
  camera.updateMatrixWorld()
  const worldHeight = 16 * Math.tan(Math.PI / 8)
  const worldWidth = worldHeight * width / height
  const layout = calculateRibbonLayout(worldWidth, width, config)
  const yaw = config.yawY * Math.PI / 180
  const worldX = layout.scaleX * Math.max(0.25, Math.abs(Math.cos(yaw)))
  const xScale = MathUtils.clamp(worldX / 0.72, MIN_NEURAL_LAYOUT_SCALE, 2.2)
  const model = new Matrix4().compose(
    new Vector3(sign * (layout.xStart + config.xOffset), 0, config.zOffset),
    new Quaternion().setFromEuler(new Euler(0, -sign * yaw, 0)),
    new Vector3(layout.scaleX, layout.scaleY, layout.scaleZ),
  )
  const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(model)
  const layoutUnits = 0.5 * xScale / worldX
  const wanderProjection = new Matrix4()
    .makeScale(worldWidth * layoutUnits, worldHeight * layoutUnits, 1)
    .multiply(camera.projectionMatrix)
    .multiply(camera.matrixWorldInverse)
    .multiply(model)
  const wanderPx = 18 * Math.min((worldX / xScale) * (height / worldHeight) / 72.4, 1.4)
  const viewport = { projection, width, height, wanderPx }
  const field = generateRefinedNeuralField(
    side, undefined, config, layout.scaleY / worldX, xScale, violet, wanderProjection, useViewport ? viewport : undefined,
  )
  return { ...field, viewport }
}

const positionKey = (attribute, index) => [attribute.getX(index), attribute.getY(index), attribute.getZ(index)].join(',')
const samePhase = (a, b) => {
  const delta = a - b
  return Math.abs(delta - SIGNAL_CYCLE_SECONDS * Math.round(delta / SIGNAL_CYCLE_SECONDS)) < 0.00005
}

function checkPocketCoverage(attributes, vertex) {
  const { position, aPeerPos, aWaveBias, aWaveCos, aWaveSin, aPartnerBias, aPartnerCos, aPartnerSin } = attributes
  let clearPhases = 0
  for (let i = 0; i < 24; i++) {
    const phase = i * Math.PI / 12
    const cos = Math.cos(phase)
    const sin = Math.sin(phase)
    const own = Array.from({ length: 4 }, (_, j) =>
      aWaveBias.getComponent(vertex, j) + aWaveCos.getComponent(vertex, j) * cos + aWaveSin.getComponent(vertex, j) * sin)
    const peer = Array.from({ length: 4 }, (_, j) =>
      aPartnerBias.getComponent(vertex, j) + aPartnerCos.getComponent(vertex, j) * cos + aPartnerSin.getComponent(vertex, j) * sin)
    const visible = [0, 0.25, 0.5, 0.75, 1].every(t => {
      const y = MathUtils.lerp(position.getY(vertex), aPeerPos.getY(vertex), t)
      const wall = own.map((value, j) => MathUtils.lerp(value, peer[j], t))
      return y > Math.min(...wall) && y < Math.max(...wall)
    })
    if (visible) clearPhases++
  }
  assert.ok(clearPhases >= 21, `featured hop clears only ${clearPhases} of 24 ribbon phases`)
}

function readFeaturedRoutes({ pointsGeo, linesGeo, viewport }) {
  const { position, aPeerPos, aDriftParams, aPointStyle, aRelativeCoord } = pointsGeo.attributes
  const lineTimes = linesGeo.getAttribute('aDriftParams')
  const linePositions = linesGeo.getAttribute('position')
  const edges = new Map()
  for (let i = 0; i < linePositions.count; i += 2) {
    if (lineTimes.getW(i) === 0) continue
    const [from, to] = lineTimes.getZ(i) % 2 === 0 ? [i, i + 1] : [i + 1, i]
    edges.set(`${positionKey(linePositions, from)}>${positionKey(linePositions, to)}`, [lineTimes.getX(i), lineTimes.getY(i)])
  }

  const nodes = new Map()
  const featuredRoutes = []
  const projected = new Vector3()
  for (let i = 0; i < position.count; i++) {
    const from = positionKey(position, i)
    if (aPointStyle.getZ(i) >= -1.5) {
      const slots = Array.from({ length: 4 }, (_, j) => aDriftParams.getComponent(i, j))
      nodes.set(from, { tier: aPointStyle.getZ(i), slots })
      continue
    }
    const to = positionKey(aPeerPos, i)
    const start = aDriftParams.getX(i)
    const duration = aDriftParams.getY(i)
    assert.deepEqual(edges.get(`${from}>${to}`), [start, duration], 'signal head and wire must share their schedule')
    edges.delete(`${from}>${to}`)
    if (aPointStyle.getY(i) <= 1) continue

    for (const [attribute, code] of [[position, aRelativeCoord.getW(i)], [aPeerPos, aPointStyle.getW(i)]]) {
      projected.fromBufferAttribute(attribute, i).applyMatrix4(viewport.projection)
      const margin = 5 + 1.03 * viewport.wanderPx * (code % 2)
      assert.ok(Math.abs(projected.x) * viewport.width * 0.5 <= viewport.width * 0.5 - margin)
      assert.ok(Math.abs(projected.y) * viewport.height * 0.5 <= viewport.height * 0.5 - margin)
      assert.ok(Math.abs(projected.z) <= 1)
    }
    checkPocketCoverage(pointsGeo.attributes, i)

    const incoming = Math.abs(aDriftParams.getZ(i) - 0.35) < 0.00001
    const branch = Math.abs(aDriftParams.getZ(i) - 0.18) < 0.00001
    if (incoming || branch) featuredRoutes.push({ branch, hops: [] })
    featuredRoutes.at(-1).hops.push({ from, to, start, duration })
  }
  assert.equal(edges.size, 0, 'every active wire has a matching signal head')
  return { featuredRoutes, nodes }
}

for (const [name, width, height, config, violet] of [
  ['compact violet', 390, 492, layoutConfig, true],
  ['desktop blue', 1440, 812, layoutConfig, false],
  ['high-amplitude desktop', 1440, 812, { ...layoutConfig, amplitude: 2.35, breadthMultiplier: 2.15, wingSweep: 0.22 }, true],
]) {
  for (const side of ['left', 'right']) {
    test(`${name} ${side} forks stay visible and deliver their arrival flashes`, () => {
      const field = makeField(side, width, height, config, violet)
      const { featuredRoutes, nodes } = readFeaturedRoutes(field)
      const incomingRoutes = featuredRoutes.filter(route => !route.branch)
      assert.ok(incomingRoutes.length > 0, 'the fixture has space for a visible fork')
      if (name === 'desktop blue') assert.equal(incomingRoutes.length, 3)

      const branchRoutes = featuredRoutes.filter(route => route.branch)
      assert.equal(branchRoutes.length, field.pointsGeo.userData.signalChildCount)
      for (const route of featuredRoutes) {
        const last = route.hops.at(-1)
        const end = nodes.get(last.to)
        assert.ok(end.tier >= 1)
        assert.ok(end.slots.some(time => time >= SIGNAL_FEATURE_FLASH_OFFSET &&
          samePhase(time - SIGNAL_FEATURE_FLASH_OFFSET, last.start + last.duration)))
        for (let i = 1; i < route.hops.length; i++) {
          const previous = route.hops[i - 1]
          assert.equal(previous.to, route.hops[i].from)
          assert.ok(samePhase(previous.start + previous.duration, route.hops[i].start))
        }
      }

      for (const route of incomingRoutes) {
        const arrival = route.hops.at(-1)
        const splitTime = arrival.start + arrival.duration + SIGNAL_FLASH_ATTACK_SECONDS
        const exits = branchRoutes.filter(({ hops: [first] }) => first.from === arrival.to &&
          [0, 0.10, 0.20].some(delay => samePhase(first.start, splitTime + delay)))
        assert.ok(exits.length === 2 || exits.length === 3)
        assert.equal(new Set(exits.map(exit => exit.hops.at(-1).to)).size, exits.length)
      }
    })
  }
}

test('camera-aware routing leaves the web and wave-mask data identical', () => {
  const framed = makeField('right', 390, 492, layoutConfig, true)
  const unframed = makeField('right', 390, 492, layoutConfig, true, false)
  for (const key of ['linesGeo', 'hazeGeo']) {
    for (const [name, attribute] of Object.entries(framed[key].attributes)) {
      if (name !== 'aDriftParams') assert.deepEqual(attribute.array, unframed[key].getAttribute(name).array)
    }
  }
  const styles = framed.pointsGeo.getAttribute('aPointStyle')
  const nodeCount = Array.from({ length: styles.count }, (_, i) => styles.getZ(i)).findIndex(tier => tier < -1.5)
  assert.ok(nodeCount > 0)
  for (const [name, attribute] of Object.entries(framed.pointsGeo.attributes)) {
    if (name === 'aDriftParams') continue
    const end = nodeCount * attribute.itemSize
    assert.deepEqual(attribute.array.subarray(0, end), unframed.pointsGeo.getAttribute(name).array.subarray(0, end))
  }
})

test('compact wings spread background pulses within the existing signal budget', () => {
  const { pointsGeo, viewport } = makeField('left', 390, 492, layoutConfig, true)
  const { position, aPeerPos, aPointStyle, aDriftParams } = pointsGeo.attributes
  const projected = new Vector3()
  const visibleJunctions = new Set()
  let hops = 0
  let travelSeconds = 0
  for (let i = 0; i < position.count; i++) {
    if (aPointStyle.getZ(i) >= -1.5) continue
    hops++
    travelSeconds += aDriftParams.getY(i)
    if (aPointStyle.getY(i) > 1) continue
    for (const endpoint of [position, aPeerPos]) {
      projected.fromBufferAttribute(endpoint, i).applyMatrix4(viewport.projection)
      if (Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1) {
        visibleJunctions.add(positionKey(endpoint, i))
      }
    }
  }
  assert.equal(pointsGeo.userData.signalRouteCount, 48)
  assert.equal(hops, 332)
  assert.ok(Math.abs(travelSeconds - 203.41) < 0.01)
  assert.ok(visibleJunctions.size >= 92, `quiet pulses reached only ${visibleJunctions.size} visible junctions`)
})

test('signals favour the outward direction of the waves', () => {
  for (const [side, width, height] of [['left', 390, 492], ['right', 390, 492], ['left', 1440, 812], ['right', 1440, 812]]) {
    const { aPeerCyl, aPointStyle, aRelativeCoord } = makeField(side, width, height, layoutConfig, true).pointsGeo.attributes
    let hops = 0
    let outward = 0
    for (let i = 0; i < aPointStyle.count; i++) {
      if (aPointStyle.getZ(i) >= -1.5) continue
      hops++
      if (aPeerCyl.getW(i) > aRelativeCoord.getX(i)) outward++
    }
    assert.ok(outward / hops > 0.62, `${side} ${width}px sends only ${outward} of ${hops} hops outward`)
  }
})

// Each drawn line or point, described by every value the shaders read.
function readPrimitives({ attributes, index }, size) {
  const count = index?.count ?? attributes.position.count
  const primitives = new Map()
  for (let i = 0; i < count; i += size) {
    const vertices = Array.from({ length: size }, (_, k) => index ? index.array[i + k] : i + k)
    const key = vertices.map(v => Object.values(attributes)
      .map(({ array, itemSize }) => array.subarray(v * itemSize, (v + 1) * itemSize).join()).join('|')).join('>')
    const reach = Math.min(...vertices.flatMap(v => [
      attributes.aRelativeCoord ? attributes.aRelativeCoord.array[4 * v] : Math.abs(attributes.position.array[3 * v]) / 10,
      ...(attributes.aPointStyle?.array[4 * v + 2] < -1.5 ? [attributes.aPeerCyl.array[4 * v + 3]] : []),
    ]))
    primitives.set(key, reach)
  }
  return primitives
}

function checkTrim(full, trimmed, size, reach) {
  const all = readPrimitives(full, size)
  const kept = readPrimitives(trimmed, size)
  for (const key of kept.keys()) assert.ok(all.has(key), 'trimming changed something it kept')
  for (const [key, u] of all) assert.equal(kept.has(key), u <= reach)
  assert.ok(trimmed.attributes.position.count < full.attributes.position.count)
}

test('phones skip only what is past the screen edge', () => {
  const worldHeight = 16 * Math.tan(Math.PI / 8)
  const layoutAt = (width, height, config = layoutConfig) => calculateRibbonLayout(worldHeight * width / height, width, config)
  for (const [width, height] of [[768, 636], [1366, 812], [1920, 812]]) {
    assert.equal(layoutAt(width, height).visibleReach, undefined, `${width}px should draw whole wings`)
  }
  assert.equal(layoutAt(390, 492, { ...layoutConfig, tiltZ: 5 }).visibleReach, undefined)

  const math = getGeometryMath()
  for (const width of [320, 390, 430]) {
    const camera = new PerspectiveCamera(45, width / 492, 0.1, 1000)
    camera.position.z = 8
    camera.updateMatrixWorld()
    const { visibleReach, xStart, scaleX } = layoutAt(width, 492)
    const yaw = layoutConfig.yawY * Math.PI / 180
    const cut = new Vector3(xStart + layoutConfig.xOffset + 10 * visibleReach * scaleX * Math.cos(yaw), 0,
      layoutConfig.zOffset + 10 * visibleReach * scaleX * Math.sin(yaw)).project(camera).x
    assert.ok((cut - 1) * width / 2 > 20, `${width}px cuts the wing ${(cut - 1) * width / 2}px past the edge`)

    const wire = reach => generateSideWireBuffers({ side: 'left', config: { ...layoutConfig, visibleReach: reach }, mergedOnly: true }, math).geometries
    const fullWire = wire(undefined)
    const phoneWire = wire(visibleReach)
    checkTrim(fullWire.mergedLineGeo, phoneWire.mergedLineGeo, 2, visibleReach)
    checkTrim(fullWire.beadedStreamsGeo, phoneWire.beadedStreamsGeo, 1, visibleReach)
    checkTrim(fullWire.stardustGeo, phoneWire.stardustGeo, 1, visibleReach)
    assert.deepEqual(phoneWire.mergedLineGeo.userData, fullWire.mergedLineGeo.userData)

    const input = JSON.parse(getNeuralGeometryKey(layoutConfig, layoutConfig, true, {
      camera, viewport: { width: worldHeight * width / 492, height: worldHeight }, canvasWidth: width, canvasHeight: 492,
    }))
    const phoneField = generateMergedNeuralFieldBuffers(input, math)
    delete input.layoutLeft.visibleReach
    delete input.layoutRight.visibleReach
    const fullField = generateMergedNeuralFieldBuffers(input, math)
    checkTrim(fullField.linesGeo, phoneField.linesGeo, 2, visibleReach)
    checkTrim(fullField.pointsGeo, phoneField.pointsGeo, 1, visibleReach)
  }
})

test('invalid neural seeks do not dispatch changes or modify either animation clock', () => {
  const target = new EventTarget()
  const originalWindow = globalThis.window
  globalThis.window = target
  const seeks = []
  const waveTime = currentWaveAnimationTime
  target.addEventListener('neural-animation-seek', event => seeks.push(event.detail.time))
  try {
    seekNeuralAnimationTime(10.52)
    for (const invalid of [NaN, Infinity, -Infinity, '10.52', null]) seekNeuralAnimationTime(invalid)
    assert.deepEqual(seeks, [10.52])
    assert.equal(currentNeuralAnimationTime, 10.52)
    assert.equal(currentWaveAnimationTime, waveTime)
  } finally {
    globalThis.window = originalWindow
  }
})

test('the neural scrubber keeps the final slider position and wraps later cycles', () => {
  assert.equal(getNeuralScrubberPhase(0), 0)
  assert.equal(getNeuralScrubberPhase(SIGNAL_CYCLE_SECONDS), SIGNAL_CYCLE_SECONDS)
  assert.equal(getNeuralScrubberPhase(SIGNAL_CYCLE_SECONDS + 0.5), 0.5)
  assert.equal(getNeuralScrubberPhase(-0.25), SIGNAL_CYCLE_SECONDS - 0.25)
})
