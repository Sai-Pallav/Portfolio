import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera, Vector3 } from 'three'
import { arrangeHubHighlights } from '../src/components/sections/contact/neuralWire/hubHighlights.js'

function makeWing(wing) {
  return Array.from({ length: 26 }, (_, index) => ({
    id: `${wing}-${index}`,
    wing,
    distance: 140 + index * 20 + (index % 3) * wing * 5,
    y: (index % 5 - 2) * 29 + (index % 2) * wing * 10,
    u: 0.30 + index * 0.022,
    depth: [-0.8, 0.78, 0.45, -0.35, 0.64, 0.82][(index + wing) % 6],
  }))
}

function place(nodes, { width = 1440, mirror = false, linkSides = true } = {}) {
  const height = 812
  const camera = new PerspectiveCamera(45, width / height, 0.1, 100)
  camera.position.z = 8
  camera.updateMatrixWorld()
  const unitsPerPixel = 16 * Math.tan(Math.PI / 8) / height
  const positions = nodes.flatMap(({ wing, distance, y = 0 }) => [
    (wing === Number(mirror) ? -1 : 1) * distance * unitsPerPixel,
    y * unitsPerPixel,
    0,
  ])
  const points = new BufferGeometry()
  const lines = new BufferGeometry()
  const set = (name, values, size) => points.setAttribute(name, new Float32BufferAttribute(values, size))
  set('position', positions, 3)
  set('aPointStyle', nodes.flatMap(({ tier = 1 }) => [6, 0.8, tier, 0.4]), 4)
  set('aRelativeCoord', nodes.flatMap(({ u, v = 0, depth = 0.65, wander = 0.25 }) => [u, v, depth, wander]), 4)
  set('aPocketFrame', nodes.flatMap(({ wing }) => [0, 0, 0.5, mirror ? 1 - wing : wing]), 4)
  set('aWaveBias', nodes.flatMap(({ bounds = [-0.52, -0.30, 0.30, 0.52] }) => bounds), 4)
  set('aWaveCos', nodes.flatMap(({ wave = 0 }) => [wave, wave, wave, wave]), 4)
  set('aWaveSin', nodes.flatMap(() => [0, 0, 0, 0]), 4)
  lines.setAttribute('position', points.getAttribute('position'))

  const styles = points.getAttribute('aPointStyle')
  const originalStyles = styles.array.slice()
  arrangeHubHighlights(points, lines, camera, width, height, [new Vector3(0, 1, 0), new Vector3(0, 1, 0)], { linkSides, wanderPx: [18, 18] })
  const bright = nodes.flatMap((node, index) => {
    if (node.tier < 0) assert.deepEqual(styles.array.slice(index * 4, index * 4 + 4), originalStyles.slice(index * 4, index * 4 + 4))
    if (styles.getZ(index) !== 2) return []
    const featured = Math.abs(styles.getX(index) - 10.6) < 1e-4 && Math.abs(styles.getY(index) - 0.90) < 1e-4
    return [{ ...node, featured }]
  })
  points.dispose()
  lines.dispose()
  return bright
}

test('linked highlight placement is invariant when the two wings swap', () => {
  const nodes = [...makeWing(0), ...makeWing(1)]
  const original = place(nodes)
  assert.deepEqual(place(nodes, { mirror: true }), original)
  assert.equal(original.filter(node => node.wing === 0).length, 8)
  assert.equal(original.filter(node => node.wing === 1).length, 8)
})

test('a reference pocket survives an unavailable counterpart without changing the linked count', () => {
  const reference = { id: 'inner-reference', wing: 0, distance: 125, u: 0.21, v: 0.12, tier: 0 }
  const nodes = [...makeWing(0), ...makeWing(1), reference]
  const linked = place(nodes)
  assert.deepEqual(linked.filter(node => node.featured).map(node => node.id), ['inner-reference'])
  assert.deepEqual([0, 1].map(wing => linked.filter(node => node.wing === wing).length), [8, 8])

  const unlinked = place(nodes, { linkSides: false })
  assert.deepEqual(unlinked.filter(node => node.featured).map(node => node.id), ['inner-reference'])
  assert.deepEqual([0, 1].map(wing => unlinked.filter(node => node.wing === wing).length), [9, 8])
})

test('compact wings keep their highlight budget when both reference pockets fit', () => {
  const nodes = [0, 1].flatMap(wing => [
    { id: `${wing}-reference`, wing, distance: 65, u: 0.21, v: 0.12, tier: 0 },
    { id: `${wing}-mid`, wing, distance: 120, y: -12, u: 0.49 },
    { id: `${wing}-outer`, wing, distance: 166, y: 15, u: 0.78 },
  ])
  const highlights = place(nodes, { width: 390 })
  assert.equal(highlights.length, 4)
  assert.equal(highlights.filter(node => node.featured).length, 2)
})

test('a reference pocket favors a legible foreground node within its bounds', () => {
  const nodes = [...makeWing(0), ...makeWing(1),
    { id: 'back-reference', wing: 1, distance: 106, u: 0.21, v: 0.067, depth: -0.967 },
    { id: 'front-reference', wing: 1, distance: 122, u: 0.24, v: -0.092, depth: 0.418 },
  ]
  const highlights = place(nodes)
  assert.deepEqual(highlights.filter(node => node.featured).map(node => node.id), ['front-reference'])
})

test('a compact taper can use a stable connected node just beyond the reference pocket', () => {
  const nodes = [0, 1].flatMap(wing => [
    { id: `${wing}-mid`, wing, distance: 215, y: 14, u: 0.48 },
    { id: `${wing}-lower`, wing, distance: 237, y: -25, u: 0.63, v: -0.62 },
    { id: `${wing}-outer`, wing, distance: 250, y: 26, u: 0.70 },
  ])
  const nearby = { id: 'nearby-taper', wing: 1, distance: 174, u: 0.299, v: 0.11, tier: 0, depth: 0.39 }
  const preferred = { id: 'reference-taper', wing: 1, distance: 165, u: 0.265, v: 0.12, tier: 0, depth: -0.35 }

  const fallback = place([...nodes, nearby], { width: 560 })
  assert.equal(fallback.length, 6)
  assert.ok(fallback.some(node => node.id === nearby.id && node.featured))

  const exact = place([...nodes, nearby, preferred], { width: 560 })
  assert.equal(exact.length, 6)
  assert.ok(exact.some(node => node.id === preferred.id && node.featured))
  assert.ok(!exact.some(node => node.id === nearby.id))
})

test('the last compact highlight covers the outer pocket when the references are farther inward', () => {
  const nodes = [0, 1].flatMap(wing => [
    { id: `${wing}-taper`, wing, distance: 190, u: 0.299, v: 0.11, tier: 0 },
    { id: `${wing}-near-inner`, wing, distance: 208, u: 0.39 },
    { id: `${wing}-lower`, wing, distance: 274, y: -18, u: 0.63, v: -0.64, tier: 0 },
    { id: `${wing}-mid`, wing, distance: 238, y: 60, u: 0.47, depth: 0.95 },
    { id: `${wing}-outer`, wing, distance: 298, y: 22, u: 0.72, depth: 0.51 },
  ])
  const highlights = place(nodes, { width: 640 })
  assert.equal(highlights.length, 6)
  assert.deepEqual(highlights.filter(node => !node.featured).map(node => node.id), ['0-outer', '1-outer'])
})

test('geometry keeps a safe outer highlight and avoids a pocket that cannot contain its wander', () => {
  const nodes = [...makeWing(0), ...makeWing(1),
    { id: 'narrow-pocket', wing: 0, distance: 465, y: 86, u: 0.67, depth: 0.97, wander: 0.7, bounds: [-0.08, -0.04, 0.04, 0.08], wave: 0.045 },
    { id: 'outer-pocket', wing: 0, distance: 672, u: 0.89 },
    { id: 'screen-edge', wing: 0, distance: 708, u: 0.91 },
    { id: 'signal', wing: 0, distance: 405, u: 0.54, tier: -2 },
  ]
  const highlights = place(nodes)
  const ids = highlights.map(node => node.id)
  assert.ok(ids.includes('outer-pocket'))
  assert.ok(!ids.includes('screen-edge'))
  assert.ok(!ids.includes('narrow-pocket'))
  assert.equal(highlights.length, 16)
})

test('outer placement backs up to a stable pocket when the rim cannot contain the spot', () => {
  const nodes = [...makeWing(0), ...makeWing(1),
    { id: 'moving-rim', wing: 0, distance: 674, y: 110, u: 0.90, wander: 0.7, bounds: [-0.35, -0.20, 0.20, 0.35], wave: 0.31 },
  ]
  const outer = place(nodes).filter(node => node.wing === 0 && node.distance >= 620)
  assert.ok(outer.length > 0)
  assert.ok(outer.every(node => node.id !== 'moving-rim'))
})

test('outer placement uses a foreground node when the same pocket has both depths', () => {
  const nodes = [...makeWing(0), ...makeWing(1),
    { id: 'lower-reference', wing: 0, distance: 610, y: -50, u: 0.63, v: -0.64, tier: 0 },
    { id: 'foreground-rim', wing: 0, distance: 661, y: -50, u: 0.89 },
    { id: 'rear-rim', wing: 0, distance: 674, y: 130, u: 0.90, depth: -0.9 },
  ]
  const outer = place(nodes).filter(node => node.wing === 0 && node.distance >= 655)
  assert.deepEqual(outer.map(node => node.id), ['foreground-rim'])
})
