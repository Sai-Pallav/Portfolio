import * as THREE from 'three'
import { SCENE_CONFIG } from './globeConfig'
import { FresnelGlowMaterial, RingGlowMaterial } from './globeShaders'
import { applyRingThemeUniforms, computeRingThemeUniforms } from './globeTheme'

const GLASS_CORE_TINT = 0.16
// Keeps the sRGB rim near the ribbons' brightness. A theme's own haloIntensityScale is used as is.
const HALO_LUM_SCALE = 0.75
const _primaryCol = new THREE.Color()
const _secondaryCol = new THREE.Color()
const _liftCol = new THREE.Color()
const _obsidianBase = new THREE.Color('#090a13')

// Extract unique undirected triangle edges into a position-only LineSegments geometry
function createUniqueWireframeGeometry(sourceGeom, expectedSegments) {
  const posAttr = sourceGeom.getAttribute('position')
  const arr = posAttr.array
  const vertCount = posAttr.count
  const indexAttr = sourceGeom.getIndex()
  const quantize = (v) => Math.round(v * 1e5) || 0

  const seenEdges = new Set()
  const segmentPositions = []

  const pushUniqueEdge = (ia, ib) => {
    const a3 = ia * 3
    const b3 = ib * 3
    const ax = arr[a3]
    const ay = arr[a3 + 1]
    const az = arr[a3 + 2]
    const bx = arr[b3]
    const by = arr[b3 + 1]
    const bz = arr[b3 + 2]
    const keyA = `${quantize(ax)},${quantize(ay)},${quantize(az)}`
    const keyB = `${quantize(bx)},${quantize(by)},${quantize(bz)}`
    if (keyA === keyB) return
    const edgeKey = keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`
    if (seenEdges.has(edgeKey)) return
    seenEdges.add(edgeKey)
    segmentPositions.push(ax, ay, az, bx, by, bz)
  }

  if (indexAttr) {
    const idx = indexAttr.array
    for (let i = 0; i + 2 < idx.length; i += 3) {
      pushUniqueEdge(idx[i], idx[i + 1])
      pushUniqueEdge(idx[i + 1], idx[i + 2])
      pushUniqueEdge(idx[i + 2], idx[i])
    }
  } else {
    for (let i = 0; i + 2 < vertCount; i += 3) {
      pushUniqueEdge(i, i + 1)
      pushUniqueEdge(i + 1, i + 2)
      pushUniqueEdge(i + 2, i)
    }
  }

  const segmentCount = segmentPositions.length / 6
  if (expectedSegments !== undefined && segmentCount !== expectedSegments) {
    throw new Error(`Expected ${expectedSegments} unique wireframe segments, got ${segmentCount}`)
  }

  const lineGeom = new THREE.BufferGeometry()
  lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(segmentPositions, 3))
  return lineGeom
}

// Convert double-drawn wireframe:true alpha into single-pass NormalBlending equivalent alpha
const toSinglePassLineOpacity = (alpha) => {
  const clamped = Math.min(1, Math.max(0, alpha))
  return 1 - Math.pow(1 - clamped, 2)
}
function createWireGeometry(radius, detail, expectedSegments) {
  const source = new THREE.IcosahedronGeometry(radius, detail)
  try {
    return createUniqueWireframeGeometry(source, expectedSegments)
  } finally {
    source.dispose()
  }
}

function createGlobeWireMaterial(color, opacity, rearOpacity) {
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: toSinglePassLineOpacity(opacity),
    depthWrite: false,
    blending: THREE.NormalBlending,
  })

  // The globe has no depth buffer. Shade each existing line segment by its facing angle.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRearWireOpacity = { value: rearOpacity }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWireFacing;')
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        vec3 wireCenter = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vWireFacing = dot(normalize(mvPosition.xyz - wireCenter), normalize(-mvPosition.xyz));
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWireFacing;\nuniform float uRearWireOpacity;')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float nearSide = smoothstep(-0.32, 0.28, vWireFacing);
        diffuseColor.a *= mix(uRearWireOpacity, 1.0, nearSide);
      `)
  }

  return material
}

function createRingMaterial(passMode) {
  const mat = new RingGlowMaterial()
  mat.transparent = true
  mat.blending = THREE.NormalBlending
  mat.depthWrite = false
  mat.depthTest = false
  mat.uniforms.passMode.value = passMode
  return mat
}

/**
 * Allocate one scene's resources. The three rings borrow the same torus and passes.
 * @param {object} initialTheme Resolved globe palette, including luminance compensation.
 * @returns {{geometries: Record<string, THREE.BufferGeometry>, materials: Record<string, THREE.Material>, disposed: boolean}}
 */
export function createGlobeResources(initialTheme) {
  const resources = { geometries: {}, materials: {}, disposed: false }
  const { geometries, materials } = resources
  const { globe, orbit } = SCENE_CONFIG
  try {
    geometries.outerWire = createWireGeometry(globe.radius, 2, 270)
    geometries.innerWire = createWireGeometry(globe.radius * 1.025, 1, 120)
    geometries.points = new THREE.IcosahedronGeometry(globe.radius, 4)
    geometries.points.deleteAttribute('normal')
    geometries.points.deleteAttribute('uv')
    geometries.glass = new THREE.SphereGeometry(globe.glassRadius, 32, 32)
    geometries.halo = new THREE.SphereGeometry(globe.haloRadius, 32, 32)
    geometries.halo.deleteAttribute('uv')
    geometries.sharedRing = new THREE.TorusGeometry(orbit.radius, 0.0346, 32, 256)
    geometries.sharedRing.deleteAttribute('uv')

    materials.glass = new THREE.MeshStandardMaterial({
      roughness: 0.40,
      metalness: 0.36,
      transparent: true,
      opacity: 0.47,
      depthWrite: false,
    })
    materials.innerWire = createGlobeWireMaterial(initialTheme.secondary, globe.wireframeOpacity * 0.7, 0.34)
    materials.outerWire = createGlobeWireMaterial(initialTheme.primary, globe.wireframeOpacity, 0.50)
    materials.points = new THREE.PointsMaterial({
      size: 0.026,
      transparent: true,
      opacity: globe.pointsOpacity,
      sizeAttenuation: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    materials.halo = new FresnelGlowMaterial()
    materials.halo.transparent = true
    materials.halo.depthWrite = false
    materials.halo.blending = THREE.AdditiveBlending
    materials.ringBack = createRingMaterial(0.0)
    materials.ringFront = createRingMaterial(1.0)

    syncGlobeResourceTheme(resources, initialTheme)
    return resources
  } catch (error) {
    disposeGlobeResources(resources)
    throw error
  }
}

/** Apply palette changes in place without replacing any live material. */
export function syncGlobeResourceTheme(resources, themePalette) {
  if (resources.disposed) return
  const { materials } = resources
  _primaryCol.set(themePalette.primary)
  _secondaryCol.set(themePalette.secondary)

  // 1. Cosmic Obsidian Glass Core - theme undertone on dark obsidian with luminance compensation
  materials.glass.color
    .set(themePalette.glassTintColor ?? themePalette.primary)
    .multiplyScalar(GLASS_CORE_TINT * themePalette.lumComp)
    .add(_obsidianBase)
  materials.glass.emissive.setHex(0x000000)

  // 2. Secondary Depth Network
  materials.innerWire.color
    .copy(_secondaryCol)
    .multiplyScalar(0.70)
    .lerp(_primaryCol, 0.30)
  if (themePalette.innerWireLiftColor && themePalette.innerWireLiftWeight > 0) {
    materials.innerWire.color.lerp(_liftCol.set(themePalette.innerWireLiftColor), themePalette.innerWireLiftWeight)
  }

  // 3. Primary Outer Geodesic Network
  materials.outerWire.color.copy(_primaryCol)
  if (themePalette.outerWireLiftColor && themePalette.outerWireLiftWeight > 0) {
    materials.outerWire.color.lerp(_liftCol.set(themePalette.outerWireLiftColor), themePalette.outerWireLiftWeight)
  }
  const outerWireScale = themePalette.outerWireAlphaScale ?? Math.min(1.2, Math.max(0.85, themePalette.lumComp))
  materials.outerWire.opacity = toSinglePassLineOpacity(SCENE_CONFIG.globe.wireframeOpacity * outerWireScale)

  // 4. Constellation Stars (delicate nodes with restrained luminous theme tint)
  materials.points.color
    .copy(_primaryCol)
    .lerp(_liftCol.set(themePalette.pointsTintColor ?? '#ffffff'), themePalette.pointsTintWeight ?? 0.22)
  materials.points.opacity = SCENE_CONFIG.globe.pointsOpacity

  // 5. Atmospheric Rim Halo
  const haloCol = materials.halo.uniforms.color.value.copy(_primaryCol)
  if (themePalette.haloLiftColor && themePalette.haloLiftWeight > 0) {
    haloCol.lerp(_liftCol.set(themePalette.haloLiftColor), themePalette.haloLiftWeight)
  }
  const haloScale = themePalette.haloIntensityScale ?? themePalette.lumComp * HALO_LUM_SCALE
  materials.halo.uniforms.glowIntensity.value = SCENE_CONFIG.globe.glowIntensity * haloScale

  // 6. Orbital Rings (100% consistent theme accent across all 3 rings in both depth passes)
  const ringUniforms = computeRingThemeUniforms(_primaryCol)
  applyRingThemeUniforms(materials.ringBack, ringUniforms)
  applyRingThemeUniforms(materials.ringFront, ringUniforms)
}

/**
 * Release each object once, including a partially constructed scene.
 * @param {ReturnType<typeof createGlobeResources>} resources
 */
export function disposeGlobeResources(resources) {
  if (resources.disposed) return
  resources.disposed = true
  const unique = new Set([...Object.values(resources.geometries), ...Object.values(resources.materials)])
  for (const resource of unique) resource.dispose()
}
