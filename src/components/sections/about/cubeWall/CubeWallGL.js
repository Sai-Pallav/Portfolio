import {
  BufferGeometry,
  ClampToEdgeWrapping,
  Euler,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import { END_YAW } from './cubeMotion'

/** Face ids shared with the fragment shader. */
const FRONT = 0
const BACK = 1
const RIGHT = 2
const LEFT = 3
const TOP = 4
const BOTTOM = 5
const BEVEL = 6

/** Chamfer width as a fraction of the cube edge. */
const BEVEL_SIZE = 0.03
/** Same feather as the DOM portrait: opaque until 91% of its height, then fading to 0. */
const FEATHER_START = 0.91

const DEG_TO_RAD = Math.PI / 180
/** Floats of cached pose per cube: yaw, lift, pitch, roll, tiltY, tiltX, tone, rest, seal. */
const STATE_STRIDE = 9
const RGB_REGEX = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/
const SRGB_REGEX = /^color\(\s*srgb\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)/

/**
 * A unit cube (edge 1, centred on the origin) with chamfered edges and corners, as a flat
 * triangle soup: per-vertex normal, face id and face-local uv.
 */
function buildBeveledCube() {
  const b = BEVEL_SIZE
  const inner = 0.5 - b
  const positions = /** @type {number[]} */ ([])
  const normals = /** @type {number[]} */ ([])
  const faces = /** @type {number[]} */ ([])
  const uvs = /** @type {number[]} */ ([])

  /** @param {number[][]} pts @param {number[]} n @param {number} face @param {number[][]} uv */
  function polygon(pts, n, face, uv) {
    // Wind counter-clockwise as seen from outside, whatever order the caller used.
    const [a, c, d] = pts
    const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const cross = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ]
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0
    const order = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]
    const tri = flip ? [...order].reverse() : order
    for (const i of tri) {
      positions.push(...pts[i])
      normals.push(...n)
      faces.push(face)
      uvs.push(...uv[i])
    }
  }

  const faceIds = {
    '2+': FRONT, '2-': BACK, '0+': RIGHT, '0-': LEFT, '1+': TOP, '1-': BOTTOM,
  }
  const signs = [-1, 1]

  // Six inset faces.
  for (let axis = 0; axis < 3; axis += 1) {
    for (const sign of signs) {
      const u = (axis + 1) % 3
      const v = (axis + 2) % 3
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([cu, cv]) => {
        const p = [0, 0, 0]
        p[axis] = sign * 0.5
        p[u] = cu * inner
        p[v] = cv * inner
        return p
      })
      const n = [0, 0, 0]
      n[axis] = sign
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
      polygon(pts, n, faceIds[`${axis}${sign > 0 ? '+' : '-'}`], uv)
    }
  }

  // Twelve chamfer strips.
  for (let i = 0; i < 3; i += 1) {
    for (let j = i + 1; j < 3; j += 1) {
      const k = 3 - i - j
      for (const si of signs) {
        for (const sj of signs) {
          const mk = (/** @type {number} */ sk, /** @type {boolean} */ onI) => {
            const p = [0, 0, 0]
            p[i] = si * (onI ? 0.5 : inner)
            p[j] = sj * (onI ? inner : 0.5)
            p[k] = sk * inner
            return p
          }
          const n = [0, 0, 0]
          n[i] = si
          n[j] = sj
          const len = Math.hypot(n[0], n[1], n[2])
          polygon([mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)],
            n.map((x) => x / len), BEVEL, [[0, 0], [0, 0], [0, 0], [0, 0]])
        }
      }
    }
  }

  // Eight corner triangles.
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const n = [sx, sy, sz].map((x) => x / Math.sqrt(3))
        polygon([
          [sx * 0.5, sy * inner, sz * inner],
          [sx * inner, sy * 0.5, sz * inner],
          [sx * inner, sy * inner, sz * 0.5],
        ], n, BEVEL, [[0, 0], [0, 0], [0, 0]])
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aFace', new Float32BufferAttribute(faces, 1))
  geometry.setAttribute('aUV', new Float32BufferAttribute(uvs, 2))
  return geometry
}

const VERTEX = /* glsl */ `
  attribute float aFace;
  attribute vec2 aUV;
  attribute vec2 aCenter;
  attribute float aPortrait;
  attribute float aAlpha;
  attribute float aSeed;
  attribute float aClipZ;
  attribute vec2 aTone;
  uniform float uSize;
  uniform float uAxis;
  uniform float uLand;
  varying vec3 vN;
  varying vec3 vP;
  varying float vFace;
  varying vec2 vUV;
  varying vec2 vCell;
  varying vec2 vLand;
  varying float vPortrait;
  varying float vAlpha;
  varying float vSeed;
  varying float vClipZ;
  varying vec2 vTone;
  varying float vSettledPortrait;

  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    // Uniform scale + rigid rotation, so the upper 3x3 is a valid normal matrix.
    mat3 m3 = mat3(instanceMatrix);
    vN = normalize(m3 * normal);
    vP = world.xyz;
    vFace = aFace;
    vUV = aUV;
    vPortrait = aPortrait;
    vAlpha = aAlpha;
    vSeed = aSeed;
    vClipZ = aClipZ;
    vTone = aTone;
    vec3 backN = normalize(m3 * vec3(0.0, 0.0, -1.0));
    vSettledPortrait = smoothstep(0.9965, 1.0, backN.z) * aPortrait;
    // Where this point of the cube lands on the page (CSS px, y down) once the 180 deg Y turn
    // (0 -> -Math.PI) is complete: world (x, y, z) maps to (-x, y, -z), so page offset is
    // (-x, -y) since world y is up and page y is down. Using xyScale keeps portrait UVs 1:1
    // even as settled portrait tiles seal the inter-tile gap (size -> size + gap).
    vec2 land = vec2(-position.x, -position.y);
    vec2 xyScale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    vLand = aCenter + land * xyScale;
    // Position inside the cell with y down: the front face as it is, the landing face where it lands.
    vec2 front = vec2(position.x + 0.5, 0.5 - position.y);
    vec2 landed = (vLand - aCenter) / uSize + 0.5;
    vCell = abs(aFace - uLand) < 0.5 ? landed : front;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const SHARED = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uGround;
  uniform vec3 uAir;
  uniform vec2 uWall;

  // The same radial "studio field" the page paints behind the resting portrait.
  vec3 studio(vec2 p) {
    vec2 c = uWall * vec2(0.54, 0.48);
    vec2 r = max(c, uWall - c) * 1.41421356;
    float t = length((p - c) / r);
    vec3 mid = mix(uBase, uAir, 0.38);
    vec3 col = mix(uAir, mid, smoothstep(0.0, 0.27, t));
    col = mix(col, uBase, smoothstep(0.27, 0.52, t));
    return mix(col, uGround, smoothstep(0.52, 0.84, t));
  }
`

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uHead;
  uniform vec3 uSide;
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform vec3 uRim;
  uniform vec3 uSpec;
  uniform vec3 uLightDir;
  uniform sampler2D uPortrait;
  uniform vec4 uRect;
  uniform float uHasPortrait;
  uniform float uFeather;
  uniform float uLand;
  uniform float uAxis;
  varying vec3 vN;
  varying vec3 vP;
  varying float vFace;
  varying vec2 vUV;
  varying vec2 vCell;
  varying vec2 vLand;
  varying float vPortrait;
  varying float vAlpha;
  varying float vSeed;
  varying float vClipZ;
  varying vec2 vTone;
  varying float vSettledPortrait;
  ${SHARED}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    if (vAlpha < 0.004) discard;
    vec3 N = normalize(vN);
    // The two faces that sit square to the wall at rest: Face 1 (FRONT) and Face 2 (BACK).
    // At t = 0 BACK faces away (-Z) and is back-face culled, so treating both as facing avoids
    // any albedo discontinuity as BACK swings past 90 deg toward the viewer.
    bool isLand = abs(vFace - uLand) < 0.5;
    bool facing = vFace < 0.5 || isLand;
    if (!facing && vP.z < vClipZ) discard;

    vec3 V = normalize(cameraPosition - vP);
    vec3 L = normalize(uLightDir);

    // 1 only when a front/landing face is exactly square to the wall: every lighting effect
    // below fades out at rest so settled faces match the flat DOM portrait/wall 1:1.
    float rest = facing ? smoothstep(0.9965, 1.0, abs(N.z)) : 0.0;

    // Albedo per face: deep matte obsidian Front, medium charcoal Top, brighter metallic Sides.
    float g = clamp(vCell.x * 0.412 + vCell.y * 0.588, 0.0, 1.0);
    vec3 metal = mix(mix(uHead, uBase, clamp(g / 0.58, 0.0, 1.0)), uGround, clamp((g - 0.58) / 0.42, 0.0, 1.0));
    vec3 albedo = metal;
    bool portrait = false;
    bool isSide = vFace > 1.5 && vFace < 3.5;
    bool isTop = vFace > 3.5 && vFace < 4.5;
    bool isBevel = vFace > 5.5;
    vec3 portraitAlbedo = metal;
    if ((isLand || isBevel) && vPortrait > 0.5 && uHasPortrait > 0.5) {
      vec2 uvp = (vLand - uRect.xy) / uRect.zw;
      vec4 tex = texture2D(uPortrait, vec2(uvp.x, 1.0 - uvp.y));
      float inside = step(0.0, uvp.x) * step(uvp.x, 1.0) * step(0.0, uvp.y) * step(uvp.y, 1.0);
      float feather = 1.0 - clamp((uvp.y - uFeather) / (1.0 - uFeather), 0.0, 1.0);
      portraitAlbedo = mix(studio(vLand), tex.rgb, tex.a * feather * inside);
    }
    if (facing) {
      if (isLand && vPortrait > 0.5 && uHasPortrait > 0.5) {
        albedo = portraitAlbedo;
        portrait = true;
      }
    } else if (isSide) {
      albedo = mix(uSide * 1.14, uSide * 0.9, vUV.x);
    } else if (isTop) {
      albedo = mix(uTop * 1.08, uTop * 0.9, vUV.y);
    } else if (vFace < 5.5) {
      albedo = uBottom;
    } else {
      albedo = mix(uSide, uSpec, 0.32);
    }

    // Directional key + balanced fill so angled obsidian/charcoal faces never crush to #000000.
    float lit = 0.64 + 0.66 * max(dot(N, L), 0.0);
    float litRest = 0.64 + 0.66 * max(L.z, 0.0);
    float shade = mix(lit / litRest, 1.0, rest);
    if (portrait) shade = mix(1.0, shade, 0.18);
    vec3 col = albedo * shade;

    // Subtle inner-edge AO on flat faces (never on the portrait or chamfers).
    if (!portrait && vFace < 5.5) {
      float edge = min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y));
      col *= mix(0.8, 1.0, smoothstep(0.0, mix(0.12, 0.04, rest), edge));
    }

    // Material response: matte obsidian Front, brushed charcoal Top, metallic Side, crisp Bevel.
    if (!portrait) {
      vec2 gs = facing ? vec2(360.0) : vec2(520.0, 9.0);
      float gr = noise(vUV * gs + vSeed * 40.0);
      col *= 1.0 + (gr - 0.5) * 0.06 * (1.0 - rest);
      float k = 1.0 - rest;
      vec3 H = normalize(L + V);
      float specExp = isBevel ? 20.0 : 34.0;
      float spec = pow(max(dot(N, H), 0.0), specExp);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
      vec3 R = reflect(-V, N);
      vec3 env = mix(uGround, uSpec, smoothstep(-0.3, 0.9, R.y));
      float specWeight = isBevel ? 0.48 : (isSide ? 0.42 : (isTop ? 0.22 : 0.14));
      float rimWeight = isBevel ? 0.42 : (isSide ? 0.55 : (isTop ? 0.26 : 0.22));
      float envWeight = isSide ? 0.16 : 0.08;
      col += k * (uSpec * spec * specWeight * (0.55 + 0.45 * gr) + env * envWeight * (0.5 + fres) + uRim * fres * rimWeight);
      if (isBevel) {
        col += k * uSpec * 0.14 * (0.4 + 0.6 * max(dot(N, L), 0.0));
        col = mix(col, portraitAlbedo, vSettledPortrait);
      }
    }

    // Cubes behind copy are softly dimmed so text stays crisp; premultiply alpha for WebGL blend.
    gl_FragColor = vec4(col * vTone.x * vAlpha, vAlpha);
  }
`

const SOCKET_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aPortrait;
  varying vec2 vPage;
  varying float vAlpha;
  varying float vPortrait;
  uniform float uHeight;

  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vPage = vec2(world.x, uHeight - world.y);
    vAlpha = aAlpha;
    vPortrait = aPortrait;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

// What the wall's cell looks like with its cube pulled out: the dark seam colour, or, where the
// portrait will appear, the studio field, so the portrait never shows before its cube has turned.
const SOCKET_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vPage;
  varying float vAlpha;
  varying float vPortrait;
  ${SHARED}

  void main() {
    if (vAlpha < 0.004) discard;
    vec3 col = vPortrait > 0.5 ? studio(vPage) : uGround;
    gl_FragColor = vec4(col * vAlpha, vAlpha);
  }
`

/**
 * Write a Vector3 from a CSS colour string without per-call array allocations.
 * @param {string} value
 * @param {Vector3} out
 * @param {{ ctx: CanvasRenderingContext2D | null }} scratch
 */
function parseColorInto(value, out, scratch) {
  const rgb = RGB_REGEX.exec(value)
  if (rgb) {
    out.set(Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255)
    return
  }
  const srgb = SRGB_REGEX.exec(value)
  if (srgb) {
    out.set(Number(srgb[1]), Number(srgb[2]), Number(srgb[3]))
    return
  }
  if (!scratch.ctx) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    scratch.ctx = canvas.getContext('2d', { willReadFrequently: true })
  }
  const context = scratch.ctx
  if (!context) {
    out.set(0, 0, 0)
    return
  }
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  const data = context.getImageData(0, 0, 1, 1).data
  out.set(data[0] / 255, data[1] / 255, data[2] / 255)
}

/**
 * @param {Vector3} target
 * @param {Vector3} next
 * @returns {boolean}
 */
function assignVec3(target, next) {
  if (target.x === next.x && target.y === next.y && target.z === next.z) return false
  target.copy(next)
  return true
}

/**
 * Instanced, chamfered cubes rendered with a camera calibrated to the page: world units are CSS
 * pixels and the z = 0 plane maps 1:1 onto the wall, whatever the camera's height or distance.
 */
export class CubeWallGL {
  /** @param {HTMLCanvasElement} canvas @param {HTMLElement} themeRoot */
  constructor(canvas, themeRoot) {
    this.canvas = canvas
    this.themeRoot = themeRoot
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.autoClear = false
    this.scene = new Scene()
    this.activeScene = new Scene()
    this.camera = new PerspectiveCamera()
    this.geometry = buildBeveledCube()
    this.activeGeometry = /** @type {BufferGeometry | null} */ (null)
    this.socketGeometry = new PlaneGeometry(1, 1)
    const shared = {
      uBase: { value: new Vector3() },
      uGround: { value: new Vector3() },
      uAir: { value: new Vector3() },
      uWall: { value: new Vector2(1, 1) },
    }
    this.uniforms = {
      ...shared,
      uHead: { value: new Vector3() },
      uSide: { value: new Vector3() },
      uTop: { value: new Vector3() },
      uBottom: { value: new Vector3() },
      uRim: { value: new Vector3() },
      uSpec: { value: new Vector3() },
      // Key light from the upper right, where the wave starts and the camera sits.
      uLightDir: { value: new Vector3(0.62, 0.58, 0.53).normalize() },
      uPortrait: { value: null },
      uRect: { value: new Vector4() },
      uHasPortrait: { value: 0 },
      uFeather: { value: FEATHER_START },
      uSize: { value: 1 },
      uAxis: { value: 0 },
      // Face 2 is always BACK (180 deg Y-turn brings BACK to +Z).
      uLand: { value: BACK },
    }
    this.socketUniforms = { ...shared, uHeight: { value: 1 } }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true,
    })
    this.socketMaterial = new ShaderMaterial({
      uniforms: this.socketUniforms, vertexShader: SOCKET_VERTEX, fragmentShader: SOCKET_FRAGMENT, transparent: true,
    })
    this.mesh = /** @type {InstancedMesh | null} */ (null)
    this.activeMesh = /** @type {InstancedMesh | null} */ (null)
    this.sockets = /** @type {InstancedMesh | null} */ (null)
    this.texture = /** @type {Texture | null} */ (null)
    this.cubeAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeClipZAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeToneAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubePortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeCenterAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeSeedAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activeCenterAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activeSeedAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activeAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activeClipZAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activeToneAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.activePortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.socketAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.socketPortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)

    this.visible = true
    this.settled = false
    this.dirty = true
    this.isCanvasClear = true
    this.disposed = false
    this.matrixDirty = false
    this.cubeAlphaDirty = false
    this.cubeClipZDirty = false
    this.cubeToneDirty = false
    this.socketAlphaDirty = false
    this.activeDirty = false
    this.portraitFade = 1

    this.layout = /** @type {any} */ (null)
    this.portrait = /** @type {{ x: number, y: number, width: number, height: number } | null} */ (null)
    this.size = 1
    this.gap = 0
    this.width = 0
    this.height = 1
    this.dpr = 0
    this.axis = 0
    this.count = 0
    this.visibleCubeCount = 0
    this.visibleSocketCount = 0

    this.center = new Float32Array(0)
    this.centerX = new Float32Array(0)
    this.centerY = new Float32Array(0)
    this.seed = new Float32Array(0)
    this.alpha = new Float32Array(0)
    this.meshAlpha = new Float32Array(0)
    this.rawAlpha = new Float32Array(0)
    this.rawSocket = new Float32Array(0)
    this.sealAmount = new Float32Array(0)
    this.holdPortrait = new Uint8Array(0)
    this.activeFlag = new Uint8Array(0)
    this.clipZ = new Float32Array(0)
    this.tone = new Float32Array(0)
    this.socketAlpha = new Float32Array(0)
    this.portraitFlag = new Float32Array(0)
    this.state = new Float32Array(0)
    this.activeCenter = new Float32Array(0)
    this.activeSeed = new Float32Array(0)
    this.activeAlpha = new Float32Array(0)
    this.activeClipZ = new Float32Array(0)
    this.activeTone = new Float32Array(0)
    this.activePortrait = new Float32Array(0)

    this._place = new Matrix4()
    this._euler = new Euler(0, 0, 0, 'ZXY')
    this._quat = new Quaternion()
    this._restEuler = new Euler(0, 0, 0, 'YXZ')
    this._restQuat = new Quaternion()
    this._pos = new Vector3()
    this._scale = new Vector3(1, 1, 1)
    this._mat = new Matrix4()
    this.bleedY = 0
    this._colorScratch = { ctx: /** @type {CanvasRenderingContext2D | null} */ (null) }
    this._probe = /** @type {HTMLSpanElement | null} */ (null)
    this._tBase = new Vector3()
    this._tGround = new Vector3()
    this._tAir = new Vector3()
    this._tHeading = new Vector3()
    this._tGlint = new Vector3()
    this._tAccent = new Vector3()
    this._tMixA = new Vector3()
    this._tMixB = new Vector3()

    this.coarseMedia = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(pointer: coarse)')
      : null

    this.onLost = (/** @type {Event} */ event) => event.preventDefault()
    this.onRestored = () => {
      this.isCanvasClear = false
      this.dirty = true
      this.render()
    }
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)

    const root = document.documentElement
    this.lastTheme = root.getAttribute('data-theme') ?? ''
    this.lastThemeTransitioning = root.classList.contains('theme-transitioning')

    // Only react to theme token changes (ignoring Lenis/cursor class mutations on <html>).
    this.themeObserver = new MutationObserver(() => {
      const nextTheme = root.getAttribute('data-theme') ?? ''
      const nextTransitioning = root.classList.contains('theme-transitioning')
      if (nextTheme === this.lastTheme && nextTransitioning === this.lastThemeTransitioning) return
      this.lastTheme = nextTheme
      this.lastThemeTransitioning = nextTransitioning
      if (this.refreshTheme()) this.render()
    })
    this.themeObserver.observe(root, {
      attributes: true, attributeFilter: ['class', 'data-theme'],
    })
    this.refreshTheme()
  }

  /** @returns {boolean} true if any color uniform changed */
  refreshTheme() {
    let probe = this._probe
    if (!probe) {
      probe = document.createElement('span')
      probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
      this._probe = probe
    }
    this.themeRoot.appendChild(probe)
    const token = (/** @type {string} */ name, /** @type {Vector3} */ out) => {
      probe.style.color = ''
      probe.style.color = `var(${name})`
      parseColorInto(getComputedStyle(probe).color, out, this._colorScratch)
    }
    token('--mosaic-base', this._tBase)
    token('--about-ground', this._tGround)
    token('--mosaic-air', this._tAir)
    token('--text-heading', this._tHeading)
    token('--mosaic-glint', this._tGlint)
    token('--accent-hover', this._tAccent)
    probe.remove()

    let changed = false
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.04)
    changed = assignVec3(this.uniforms.uHead.value, this._tMixA) || changed
    changed = assignVec3(this.uniforms.uBase.value, this._tBase) || changed
    changed = assignVec3(this.uniforms.uGround.value, this._tGround) || changed
    changed = assignVec3(this.uniforms.uAir.value, this._tAir) || changed

    // Brighter theme-tinted metallic right & left side faces.
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.34).lerp(this._tGlint, 0.32)
    changed = assignVec3(this.uniforms.uSide.value, this._tMixA) || changed

    // Medium-dark charcoal top face (clearly lighter than obsidian Front, darker than Side).
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.19).lerp(this._tGlint, 0.08)
    changed = assignVec3(this.uniforms.uTop.value, this._tMixA) || changed

    this._tMixA.copy(this._tBase).lerp(this._tGround, 0.5)
    changed = assignVec3(this.uniforms.uBottom.value, this._tMixA) || changed

    this._tMixA.copy(this._tAccent).lerp(this._tHeading, 0.25)
    changed = assignVec3(this.uniforms.uRim.value, this._tMixA) || changed

    this._tMixA.copy(this._tHeading).lerp(this._tGlint, 0.3)
    changed = assignVec3(this.uniforms.uSpec.value, this._tMixA) || changed

    if (changed) this.dirty = true
    return changed
  }

  /**
   * @param {{ columns: number, rows: number, size: number, pitch: number, left?: number, top: number, width: number, height: number, gap: number, axis: 'x' | 'y', desktop?: boolean }} layout
   */
  setLayout(layout) {
    const { columns, rows, size, pitch, left = 0, top, width, height, gap, axis, desktop = true } = layout
    this.layout = layout
    this.size = size
    this.gap = gap
    this.axis = axis === 'x' ? 1 : 0
    const bleed = Math.ceil(size * 0.5)

    const isTouchOrMobile = !desktop || Boolean(this.coarseMedia?.matches)
    const maxDpr = isTouchOrMobile ? 1.5 : 2
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    const dprChanged = dpr !== this.dpr
    if (dprChanged) {
      this.dpr = dpr
      this.renderer.setPixelRatio(dpr)
    }
    if (width !== this.width || height !== this.height || bleed !== this.bleedY || dprChanged || !this.mesh) {
      this.width = width
      this.height = height
      this.bleedY = bleed
      this.canvas.style.top = `${-bleed}px`
      this.canvas.style.height = `${height + 2 * bleed}px`
      this.renderer.setSize(width, height + 2 * bleed, false)
      this.isCanvasClear = true
    }

    // World units are CSS pixels, +y up. The page plane (z = 0) spans x 0..W, y 0..H, while
    // the canvas extends by `bleed` px above and below so Row 1's tilted top corner never clips
    // at the canvas edge. An off-axis frustum keeps z = 0 mapped 1:1 to wall CSS pixels.
    const d = Math.max(5200, width * 4)
    const cameraX = width * 0.5
    const cameraY = height / 2 + d * 0.1
    const near = d * 0.2
    const far = d * 1.6
    const camera = this.camera
    camera.position.set(cameraX, cameraY, d)
    camera.near = near
    camera.far = far
    camera.projectionMatrix.makePerspective(
      (0 - cameraX) * near / d, (width - cameraX) * near / d,
      (height + bleed - cameraY) * near / d, (-bleed - cameraY) * near / d,
      near, far,
    )
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld(true)

    this.uniforms.uSize.value = size
    this.uniforms.uAxis.value = this.axis
    this.uniforms.uLand.value = BACK
    this.uniforms.uWall.value.set(width, height)
    this.socketUniforms.uWall.value.set(width, height)
    this.socketUniforms.uHeight.value = height

    const count = columns * rows
    const reuseBuffers = count === this.count && this.mesh && this.sockets
    if (!reuseBuffers) {
      if (this.mesh || this.sockets || this.activeMesh) {
        for (const oldMesh of [this.mesh, this.sockets]) {
          if (!oldMesh) continue
          this.scene.remove(oldMesh)
          oldMesh.dispose()
        }
        if (this.activeMesh) {
          this.activeScene.remove(this.activeMesh)
          this.activeMesh.dispose()
          this.activeMesh = null
        }
        if (this.activeGeometry) {
          for (const key of ['position', 'normal', 'aFace', 'aUV']) this.activeGeometry.deleteAttribute(key)
          this.activeGeometry.dispose()
          this.activeGeometry = null
        }
        this.geometry.dispose()
        this.socketGeometry.dispose()
        this.geometry = buildBeveledCube()
        this.socketGeometry = new PlaneGeometry(1, 1)
      }

      this.count = count
      this.center = new Float32Array(count * 2)
      this.centerX = new Float32Array(count)
      this.centerY = new Float32Array(count)
      this.seed = new Float32Array(count)
      this.alpha = new Float32Array(count).fill(1)
      this.meshAlpha = new Float32Array(count).fill(1)
      this.rawAlpha = new Float32Array(count).fill(1)
      this.rawSocket = new Float32Array(count).fill(1)
      this.sealAmount = new Float32Array(count)
      this.holdPortrait = new Uint8Array(count)
      this.activeFlag = new Uint8Array(count)
      this.clipZ = new Float32Array(count).fill(-(BEVEL_SIZE - 0.001) * size)
      this.tone = new Float32Array(count * 2)
      for (let i = 0; i < count; i += 1) this.tone[i * 2] = 1
      this.socketAlpha = new Float32Array(count).fill(1)
      this.portraitFlag = new Float32Array(count)
      this.state = new Float32Array(count * STATE_STRIDE).fill(Number.NaN)

      this.activeCenter = new Float32Array(count * 2)
      this.activeSeed = new Float32Array(count)
      this.activeAlpha = new Float32Array(count)
      this.activeClipZ = new Float32Array(count)
      this.activeTone = new Float32Array(count * 2)
      this.activePortrait = new Float32Array(count)

      const mesh = new InstancedMesh(this.geometry, this.material, count)
      mesh.frustumCulled = false
      const sockets = new InstancedMesh(this.socketGeometry, this.socketMaterial, count)
      sockets.frustumCulled = false
      sockets.renderOrder = -1

      const activeGeometry = new BufferGeometry()
      activeGeometry.setAttribute('position', this.geometry.getAttribute('position'))
      activeGeometry.setAttribute('normal', this.geometry.getAttribute('normal'))
      activeGeometry.setAttribute('aFace', this.geometry.getAttribute('aFace'))
      activeGeometry.setAttribute('aUV', this.geometry.getAttribute('aUV'))
      const activeMesh = new InstancedMesh(activeGeometry, this.material, count)
      activeMesh.frustumCulled = false
      activeMesh.count = 0

      this.cubeCenterAttr = new InstancedBufferAttribute(this.center, 2)
      this.cubeSeedAttr = new InstancedBufferAttribute(this.seed, 1)
      this.cubeAlphaAttr = new InstancedBufferAttribute(this.meshAlpha, 1)
      this.cubeClipZAttr = new InstancedBufferAttribute(this.clipZ, 1)
      this.cubeToneAttr = new InstancedBufferAttribute(this.tone, 2)
      this.cubePortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)
      this.socketAlphaAttr = new InstancedBufferAttribute(this.socketAlpha, 1)
      this.socketPortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)

      this.activeCenterAttr = new InstancedBufferAttribute(this.activeCenter, 2)
      this.activeSeedAttr = new InstancedBufferAttribute(this.activeSeed, 1)
      this.activeAlphaAttr = new InstancedBufferAttribute(this.activeAlpha, 1)
      this.activeClipZAttr = new InstancedBufferAttribute(this.activeClipZ, 1)
      this.activeToneAttr = new InstancedBufferAttribute(this.activeTone, 2)
      this.activePortraitAttr = new InstancedBufferAttribute(this.activePortrait, 1)

      mesh.geometry.setAttribute('aCenter', this.cubeCenterAttr)
      mesh.geometry.setAttribute('aSeed', this.cubeSeedAttr)
      mesh.geometry.setAttribute('aAlpha', this.cubeAlphaAttr)
      mesh.geometry.setAttribute('aClipZ', this.cubeClipZAttr)
      mesh.geometry.setAttribute('aTone', this.cubeToneAttr)
      mesh.geometry.setAttribute('aPortrait', this.cubePortraitAttr)
      sockets.geometry.setAttribute('aAlpha', this.socketAlphaAttr)
      sockets.geometry.setAttribute('aPortrait', this.socketPortraitAttr)

      activeGeometry.setAttribute('aCenter', this.activeCenterAttr)
      activeGeometry.setAttribute('aSeed', this.activeSeedAttr)
      activeGeometry.setAttribute('aAlpha', this.activeAlphaAttr)
      activeGeometry.setAttribute('aClipZ', this.activeClipZAttr)
      activeGeometry.setAttribute('aTone', this.activeToneAttr)
      activeGeometry.setAttribute('aPortrait', this.activePortraitAttr)

      this.mesh = mesh
      this.activeMesh = activeMesh
      this.activeGeometry = activeGeometry
      this.sockets = sockets
      this.scene.add(sockets)
      this.scene.add(mesh)
      this.activeScene.add(activeMesh)
    } else {
      this.alpha.fill(1)
      this.meshAlpha.fill(1)
      this.rawAlpha.fill(1)
      this.rawSocket.fill(1)
      this.sealAmount.fill(0)
      this.holdPortrait.fill(0)
      this.activeFlag.fill(0)
      if (this.activeMesh) this.activeMesh.count = 0
      this.clipZ.fill(-(BEVEL_SIZE - 0.001) * size)
      for (let i = 0; i < count; i += 1) {
        this.tone[i * 2] = 1
        this.tone[i * 2 + 1] = 0
      }
      this.socketAlpha.fill(1)
      this.state.fill(Number.NaN)
      if (this.cubeAlphaAttr) this.cubeAlphaAttr.needsUpdate = true
      if (this.cubeClipZAttr) this.cubeClipZAttr.needsUpdate = true
      if (this.cubeToneAttr) this.cubeToneAttr.needsUpdate = true
      if (this.socketAlphaAttr) this.socketAlphaAttr.needsUpdate = true
    }

    const sockets = /** @type {InstancedMesh} */ (this.sockets)
    const place = this._place
    const halfSize = size / 2
    const socketScale = size + gap
    for (let index = 0; index < count; index += 1) {
      const column = index % columns
      const row = Math.floor(index / columns)
      const cx = left + column * pitch + halfSize
      const cy = top + row * pitch + halfSize
      this.centerX[index] = cx
      this.centerY[index] = cy
      this.center[index * 2] = cx
      this.center[index * 2 + 1] = cy
      if (!reuseBuffers) {
        this.seed[index] = Math.abs(Math.sin(index * 12.9898 + 78.233) * 43758.5453) % 1
      }
      // Place the socket plate strictly behind the full chamfer bevel depth (BEVEL_SIZE * size)
      // so the socket never occludes a settled cube's outer bevel in the depth buffer.
      place.makeScale(socketScale, socketScale, 1)
      place.setPosition(cx, height - cy, -(BEVEL_SIZE * size + 2))
      sockets.setMatrixAt(index, place)
    }
    sockets.instanceMatrix.needsUpdate = true
    if (this.cubeCenterAttr) this.cubeCenterAttr.needsUpdate = true

    this.visibleCubeCount = count
    this.visibleSocketCount = count
    this.applyPortraitFlags()
    for (let index = 0; index < count; index += 1) this.setCube(index, 0, 0, 1, 1)
    this.dirty = true
  }

  /**
   * @param {HTMLImageElement | null} image
   * @param {{ x: number, y: number, width: number, height: number } | null} rect the image's rendered box, in wall pixels
   */
  setPortrait(image, rect) {
    this.portrait = image && rect ? rect : null
    if (image && rect) {
      if (!this.texture || this.texture.image !== image) {
        this.texture?.dispose()
        const texture = new Texture(image)
        // Raw sRGB in, raw sRGB out: the face must match the DOM image pixel for pixel.
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.generateMipmaps = true
        texture.wrapS = ClampToEdgeWrapping
        texture.wrapT = ClampToEdgeWrapping
        texture.needsUpdate = true
        this.texture = texture
      }
      this.uniforms.uPortrait.value = this.texture
      this.uniforms.uRect.value.set(rect.x, rect.y, rect.width, rect.height)
      this.uniforms.uHasPortrait.value = 1
    } else {
      this.uniforms.uHasPortrait.value = 0
    }
    this.applyPortraitFlags()
    this.dirty = true
  }

  applyPortraitFlags() {
    if (!this.mesh || !this.sockets || !this.layout) return
    const { size } = this.layout
    const rect = this.portrait
    for (let index = 0; index < this.portraitFlag.length; index += 1) {
      const x = this.centerX[index] - size / 2
      const y = this.centerY[index] - size / 2
      this.portraitFlag[index] = rect &&
        x < rect.x + rect.width && x + size > rect.x &&
        y < rect.y + rect.height && y + size > rect.y ? 1 : 0
    }
    if (this.cubePortraitAttr) this.cubePortraitAttr.needsUpdate = true
    if (this.socketPortraitAttr) this.socketPortraitAttr.needsUpdate = true
    this.syncPortraitHold()
  }

  /** @param {number} fade 1 = settled portrait cubes hold solid, 0 = dissolved into DOM handoff */
  setPortraitFade(fade) {
    if (this.portraitFade === fade) return
    this.portraitFade = fade
    this.syncPortraitHold()
  }

  syncPortraitHold() {
    if (!this.mesh) return
    const fade = this.portraitFade
    const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
    for (let index = 0; index < this.count; index += 1) {
      if (!this.holdPortrait[index]) continue
      const isPortrait = this.portraitFlag[index] > 0.5
      const nextAlpha = isPortrait ? Math.max(this.rawAlpha[index], fade) : this.rawAlpha[index]
      const nextSocket = isPortrait ? Math.max(this.rawSocket[index], fade) : this.rawSocket[index]
      this.applyVisibility(index, nextAlpha, nextSocket)
      if (isPortrait && nextAlpha > 0.004 && this.sealAmount[index] > 0 && !this.activeFlag[index]) {
        const scaleXY = this.size + (this.gap + 0.75) * this.sealAmount[index]
        const o = index * 16
        if (array[o + 5] > 0 && array[o + 5] !== scaleXY) {
          array[o] = -scaleXY
          array[o + 5] = scaleXY
          this.matrixDirty = true
        }
      }
    }
  }

  /** @param {number} index @param {number} alpha @param {number} socket */
  applyVisibility(index, alpha, socket) {
    const prevSocket = this.socketAlpha[index]
    if (prevSocket !== socket) {
      this.socketAlpha[index] = socket
      const wasVisible = prevSocket > 0.004
      const isVisible = socket > 0.004
      if (wasVisible !== isVisible) {
        this.visibleSocketCount += isVisible ? 1 : -1
      }
      this.socketAlphaDirty = true
      this.dirty = true
    }

    const prevAlpha = this.alpha[index]
    if (prevAlpha !== alpha) {
      this.alpha[index] = alpha
      const wasVisible = prevAlpha > 0.004
      const isVisible = alpha > 0.004
      if (wasVisible !== isVisible) {
        this.visibleCubeCount += isVisible ? 1 : -1
      }
      if (!this.activeFlag[index] && this.meshAlpha[index] !== alpha) {
        this.meshAlpha[index] = alpha
        this.cubeAlphaDirty = true
      } else if (this.activeFlag[index]) {
        this.activeDirty = true
      }
      if (this.mesh && !this.activeFlag[index]) {
        const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
        const o = index * 16
        if (!isVisible && array[o + 5] !== 0) {
          array.fill(0, o, o + 16)
          array[o + 15] = 1
          this.matrixDirty = true
        } else if (isVisible && array[o + 5] === 0 && this.holdPortrait[index]) {
          const size = this.size
          const scaleXY = this.portraitFlag[index] > 0.5 ? size + (this.gap + 0.75) * this.sealAmount[index] : size
          array.fill(0, o, o + 16)
          array[o] = -scaleXY
          array[o + 5] = scaleXY
          array[o + 10] = -size
          array[o + 12] = this.centerX[index]
          array[o + 13] = this.height - this.centerY[index]
          array[o + 14] = -size / 2
          array[o + 15] = 1
          this.matrixDirty = true
        }
      }
      this.dirty = true
    }
  }

  /**
   * Place one cube using Three.js Euler `'ZXY'` order (`R_z(roll) * R_x(pitch) * R_y(yaw)`),
   * with zero per-frame object allocations. `lift` is the forward `+Z` offset in pixels
   * (negative = recessed behind `z = 0`).
   *
   * @param {number} index @param {number} yaw @param {number} lift
   * @param {number} alpha cube opacity @param {number} socket opacity of the plate behind it
   * @param {number} [pitch] @param {number} [roll]
   * @param {number} [tiltY] @param {number} [tiltX] @param {number} [tone]
   * @param {number} [rest] @param {boolean} [holdPortrait] @param {number} [seal]
   */
  setCube(index, yaw, lift, alpha, socket, pitch = 0, roll = 0, tiltY = 0, tiltX = 0, tone = 1, rest = 0, holdPortrait = false, seal = 0) {
    if (!this.mesh || !this.sockets) return
    this.rawAlpha[index] = alpha
    this.rawSocket[index] = socket
    this.sealAmount[index] = seal
    this.holdPortrait[index] = holdPortrait ? 1 : 0
    const isPortraitCube = this.portraitFlag[index] > 0.5
    const effectiveAlpha = holdPortrait && isPortraitCube ? Math.max(alpha, this.portraitFade) : alpha
    const effectiveSocket = holdPortrait && isPortraitCube ? Math.max(socket, this.portraitFade) : socket
    this.applyVisibility(index, effectiveAlpha, effectiveSocket)

    const isActive = (lift > 0 || pitch !== 0 || roll !== 0) && effectiveAlpha > 0.004 ? 1 : 0
    if (this.activeFlag[index] !== isActive) {
      this.activeFlag[index] = isActive
      this.meshAlpha[index] = isActive ? 0 : this.alpha[index]
      this.cubeAlphaDirty = true
      this.activeDirty = true
      this.dirty = true
    }

    const effectiveSeal = holdPortrait && isPortraitCube ? seal : 0
    const sIdx = index * STATE_STRIDE
    const state = this.state
    if (state[sIdx] === yaw && state[sIdx + 1] === lift && state[sIdx + 2] === pitch &&
      state[sIdx + 3] === roll && state[sIdx + 4] === tiltY && state[sIdx + 5] === tiltX &&
      state[sIdx + 6] === tone && state[sIdx + 7] === rest && state[sIdx + 8] === effectiveSeal &&
      !(effectiveAlpha > 0.004 && this.mesh.instanceMatrix.array[index * 16 + 5] === 0)) return
    state[sIdx] = yaw
    state[sIdx + 1] = lift
    state[sIdx + 2] = pitch
    state[sIdx + 3] = roll
    state[sIdx + 4] = tiltY
    state[sIdx + 5] = tiltX
    state[sIdx + 6] = tone
    state[sIdx + 7] = rest
    state[sIdx + 8] = effectiveSeal

    if (this.tone[index * 2] !== tone || this.tone[index * 2 + 1] !== rest) {
      this.tone[index * 2] = tone
      this.tone[index * 2 + 1] = rest
      this.cubeToneDirty = true
    }

    const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
    const o = index * 16
    const tilted = tiltY !== 0 || tiltX !== 0
    if (effectiveAlpha <= 0.004) {
      array.fill(0, o, o + 16)
      array[o + 15] = 1
    } else {
      const size = this.size
      const scaleXY = size + (this.gap + 0.75) * effectiveSeal
      const cx = this.centerX[index]
      const cy = this.height - this.centerY[index]
      const cz = lift - size / 2

      // Snap exact endpoints so settled cubes at 0 and -180 deg are bit-exact axis-aligned.
      if (!tilted && pitch === 0 && roll === 0 && (yaw === 0 || yaw === END_YAW)) {
        const sx = yaw === 0 ? scaleXY : -scaleXY
        const sz = yaw === 0 ? size : -size
        array.fill(0, o, o + 16)
        array[o] = sx
        array[o + 5] = scaleXY
        array[o + 10] = sz
        array[o + 12] = cx
        array[o + 13] = cy
        array[o + 14] = cz
        array[o + 15] = 1
      } else {
        this._euler.set(pitch * DEG_TO_RAD, yaw * DEG_TO_RAD, roll * DEG_TO_RAD, 'ZXY')
        this._quat.setFromEuler(this._euler)
        if (tilted) {
          this._restEuler.set(tiltX * DEG_TO_RAD, tiltY * DEG_TO_RAD, 0, 'YXZ')
          this._restQuat.setFromEuler(this._restEuler)
          this._quat.premultiply(this._restQuat)
        }
        this._pos.set(cx, cy, cz)
        this._scale.set(scaleXY, scaleXY, size)
        this._mat.compose(this._pos, this._quat, this._scale)
        this._mat.toArray(array, o)
      }
    }

    const absYaw = yaw < 0 ? -yaw : yaw
    const absEnd = END_YAW < 0 ? -END_YAW : END_YAW
    let nextClipZ
    const restClipZ = -(BEVEL_SIZE - 0.001) * this.size
    if (rest > 0 || tilted || pitch !== 0 || roll !== 0 || effectiveSeal > 0) {
      // Any tilted, mid-flip, or gap-sealing cube shows its outer bevel/side cleanly without clipping.
      nextClipZ = -2 * this.size
    } else if (absYaw === 0 || absYaw >= absEnd) {
      nextClipZ = restClipZ
    } else {
      const spin = Math.sin(absYaw * (180 / absEnd) * DEG_TO_RAD)
      const spinBlend = spin * 4 >= 1 ? 1 : spin * 4
      nextClipZ = restClipZ * (1 - spinBlend) + (-2 * this.size) * spinBlend
    }
    if (this.clipZ[index] !== nextClipZ) {
      this.clipZ[index] = nextClipZ
      this.cubeClipZDirty = true
    }
    this.matrixDirty = true
    if (isActive) this.activeDirty = true
    this.dirty = true
  }

  /** @param {boolean} visible */
  setVisible(visible) {
    if (this.visible === visible) return
    this.visible = visible
    if (visible && this.dirty) this.render()
  }

  /** @param {boolean} settled */
  setSettled(settled) {
    if (this.settled === settled) return
    this.settled = settled
    if (!settled && this.visible && this.dirty) this.render()
  }

  /** Draw if anything changed and the wall is on screen and active. @param {boolean} [force] */
  render(force = false) {
    if (this.disposed || !this.mesh) return
    if (force) this.dirty = true
    if (!this.dirty || !this.visible) return

    this.dirty = false

    const empty = this.visibleCubeCount === 0 && this.visibleSocketCount === 0
    if (empty) {
      if (!this.isCanvasClear) {
        this.renderer.clear()
        this.isCanvasClear = true
      }
      return
    }

    if (this.matrixDirty) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.matrixDirty = false
    }
    if (this.cubeAlphaDirty && this.cubeAlphaAttr) {
      this.cubeAlphaAttr.needsUpdate = true
      this.cubeAlphaDirty = false
    }
    if (this.cubeClipZDirty && this.cubeClipZAttr) {
      this.cubeClipZAttr.needsUpdate = true
      this.cubeClipZDirty = false
    }
    if (this.cubeToneDirty && this.cubeToneAttr) {
      this.cubeToneAttr.needsUpdate = true
      this.cubeToneDirty = false
    }
    if (this.socketAlphaDirty && this.socketAlphaAttr) {
      this.socketAlphaAttr.needsUpdate = true
      this.socketAlphaDirty = false
    }

    const activeMesh = this.activeMesh
    if (activeMesh && this.activeDirty) {
      this.activeDirty = false
      const srcMat = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
      const dstMat = /** @type {Float32Array} */ (activeMesh.instanceMatrix.array)
      let slot = 0
      for (let index = 0; index < this.count; index += 1) {
        if (!this.activeFlag[index]) continue
        const sOff = index * 16
        const dOff = slot * 16
        for (let k = 0; k < 16; k += 1) dstMat[dOff + k] = srcMat[sOff + k]
        this.activeCenter[slot * 2] = this.center[index * 2]
        this.activeCenter[slot * 2 + 1] = this.center[index * 2 + 1]
        this.activeSeed[slot] = this.seed[index]
        this.activeAlpha[slot] = this.alpha[index]
        this.activeClipZ[slot] = this.clipZ[index]
        this.activeTone[slot * 2] = this.tone[index * 2]
        this.activeTone[slot * 2 + 1] = this.tone[index * 2 + 1]
        this.activePortrait[slot] = this.portraitFlag[index]
        slot += 1
      }
      activeMesh.count = slot
      if (slot > 0) {
        activeMesh.instanceMatrix.needsUpdate = true
        if (this.activeCenterAttr) this.activeCenterAttr.needsUpdate = true
        if (this.activeSeedAttr) this.activeSeedAttr.needsUpdate = true
        if (this.activeAlphaAttr) this.activeAlphaAttr.needsUpdate = true
        if (this.activeClipZAttr) this.activeClipZAttr.needsUpdate = true
        if (this.activeToneAttr) this.activeToneAttr.needsUpdate = true
        if (this.activePortraitAttr) this.activePortraitAttr.needsUpdate = true
      }
    }

    this.renderer.clear()
    this.renderer.render(this.scene, this.camera)
    if (activeMesh && activeMesh.count > 0) {
      this.renderer.clearDepth()
      this.renderer.render(this.activeScene, this.camera)
    }
    this.isCanvasClear = false
  }

  dispose() {
    this.disposed = true
    this.themeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this._probe?.remove()
    this._probe = null
    this._colorScratch.ctx = null
    this.scene.clear()
    this.activeScene.clear()
    this.mesh?.dispose()
    this.activeMesh?.dispose()
    this.sockets?.dispose()
    this.mesh = null
    this.activeMesh = null
    this.sockets = null
    if (this.activeGeometry) {
      for (const key of ['position', 'normal', 'aFace', 'aUV']) this.activeGeometry.deleteAttribute(key)
      this.activeGeometry.dispose()
      this.activeGeometry = null
    }
    this.cubeAlphaAttr = null
    this.cubeClipZAttr = null
    this.cubeToneAttr = null
    this.cubePortraitAttr = null
    this.cubeCenterAttr = null
    this.cubeSeedAttr = null
    this.activeCenterAttr = null
    this.activeSeedAttr = null
    this.activeAlphaAttr = null
    this.activeClipZAttr = null
    this.activeToneAttr = null
    this.activePortraitAttr = null
    this.socketAlphaAttr = null
    this.socketPortraitAttr = null
    this.geometry.dispose()
    this.socketGeometry.dispose()
    this.material.dispose()
    this.socketMaterial.dispose()
    this.uniforms.uPortrait.value = null
    this.texture?.dispose()
    this.texture = null
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
