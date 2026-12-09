import {
  BufferGeometry,
  ClampToEdgeWrapping,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'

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
  uniform float uSize;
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

  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    // Uniform scale + a rotation about one axis, so the upper 3x3 is a valid normal matrix.
    vN = normalize(mat3(instanceMatrix) * normal);
    vP = world.xyz;
    vFace = aFace;
    vUV = aUV;
    vPortrait = aPortrait;
    vAlpha = aAlpha;
    vSeed = aSeed;
    vClipZ = aClipZ;
    // Where this point of the cube lands on the page (CSS px, y down) once the half turn is
    // complete. A half turn about Y maps (x, y) -> (-x, y); about X it maps (x, y) -> (x, -y).
    // World y is up and page y is down, hence the signs.
    vec2 flip = uAxis > 0.5 ? vec2(1.0, 1.0) : vec2(-1.0, -1.0);
    vLand = aCenter + position.xy * flip * uSize;
    // Position inside the cell with y down: the front face as it is, the back face where it lands.
    vec2 front = vec2(position.x + 0.5, 0.5 - position.y);
    vec2 back = (vLand - aCenter) / uSize + 0.5;
    vCell = aFace > 0.5 && aFace < 1.5 ? back : front;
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
    if (vFace > 1.5 && vP.z < vClipZ) discard;

    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vP);
    vec3 L = normalize(uLightDir);
    bool facing = vFace < 1.5;

    // 1 only when a front/back face is exactly square to the wall: every lighting effect
    // below is multiplied out at rest, so a settled face is its flat albedo and nothing else.
    float rest = facing ? smoothstep(0.9965, 1.0, abs(N.z)) : 0.0;

    // Albedo. Front and back share the page's 145deg gradient, so the back lands identical.
    float g = clamp(vCell.x * 0.412 + vCell.y * 0.588, 0.0, 1.0);
    vec3 metal = mix(mix(uHead, uBase, clamp(g / 0.58, 0.0, 1.0)), uGround, clamp((g - 0.58) / 0.42, 0.0, 1.0));
    vec3 albedo = metal;
    bool portrait = false;
    if (facing) {
      if (vFace > 0.5 && vPortrait > 0.5 && uHasPortrait > 0.5) {
        vec2 uvp = (vLand - uRect.xy) / uRect.zw;
        vec4 tex = texture2D(uPortrait, vec2(uvp.x, 1.0 - uvp.y));
        float inside = step(0.0, uvp.x) * step(uvp.x, 1.0) * step(0.0, uvp.y) * step(uvp.y, 1.0);
        float feather = 1.0 - clamp((uvp.y - uFeather) / (1.0 - uFeather), 0.0, 1.0);
        albedo = mix(metal, tex.rgb, tex.a * feather * inside);
        portrait = true;
      }
    } else if (vFace < 3.5) {
      albedo = mix(uSide * 1.1, uSide * 0.86, vUV.x);
    } else if (vFace < 4.5) {
      albedo = mix(uTop * 1.04, uTop * 0.9, vUV.y);
    } else if (vFace < 5.5) {
      albedo = uBottom;
    } else {
      albedo = mix(uSide, uTop, 0.7) * 1.12;
    }

    // Directional light, normalised so a face square to the wall keeps its albedo.
    float lit = 0.5 + 0.75 * max(dot(N, L), 0.0);
    float litRest = 0.5 + 0.75 * max(L.z, 0.0);
    float shade = mix(lit / litRest, 1.0, rest);
    if (portrait) shade = mix(1.0, shade, 0.5);
    vec3 col = albedo * shade;

    // Ambient occlusion along the inner edges of every face (not on the portrait itself).
    if (!portrait && vFace < 5.5) {
      float edge = min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y));
      col *= mix(0.72, 1.0, smoothstep(0.0, mix(0.14, 0.04, rest), edge));
    }

    // Micro-grain: fine and isotropic on the front/back, brushed (stretched) on the sides.
    if (!portrait) {
      vec2 gs = facing ? vec2(360.0) : vec2(520.0, 9.0);
      float gr = noise(vUV * gs + vSeed * 40.0);
      col *= 1.0 + (gr - 0.5) * 0.06 * (1.0 - rest);
      float k = 1.0 - rest;
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 38.0);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 R = reflect(-V, N);
      vec3 env = mix(uGround, uSpec, smoothstep(-0.3, 0.9, R.y));
      col += k * (uSpec * spec * 0.34 * (0.45 + gr) + env * 0.1 * (0.5 + fres) + uRim * fres * 0.5);
    }

    gl_FragColor = vec4(col, vAlpha);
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
    gl_FragColor = vec4(vPortrait > 0.5 ? studio(vPage) : uGround, vAlpha);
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
    this.scene = new Scene()
    this.camera = new PerspectiveCamera()
    this.geometry = buildBeveledCube()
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
      uLightDir: { value: new Vector3(0.55, 0.62, 0.56).normalize() },
      uPortrait: { value: null },
      uRect: { value: new Vector4() },
      uHasPortrait: { value: 0 },
      uFeather: { value: FEATHER_START },
      uSize: { value: 1 },
      uAxis: { value: 0 },
    }
    this.socketUniforms = { ...shared, uHeight: { value: 1 } }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true,
    })
    this.socketMaterial = new ShaderMaterial({
      uniforms: this.socketUniforms, vertexShader: SOCKET_VERTEX, fragmentShader: SOCKET_FRAGMENT, transparent: true,
    })
    this.mesh = /** @type {InstancedMesh | null} */ (null)
    this.sockets = /** @type {InstancedMesh | null} */ (null)
    this.texture = /** @type {Texture | null} */ (null)
    this.cubeAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeClipZAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubePortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeCenterAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeSeedAttr = /** @type {InstancedBufferAttribute | null} */ (null)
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
    this.socketAlphaDirty = false

    this.layout = /** @type {any} */ (null)
    this.portrait = /** @type {{ x: number, y: number, width: number, height: number } | null} */ (null)
    this.size = 1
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
    this.clipZ = new Float32Array(0)
    this.socketAlpha = new Float32Array(0)
    this.portraitFlag = new Float32Array(0)
    this.state = new Float32Array(0)

    this._place = new Matrix4()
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

    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.2).lerp(this._tGlint, 0.16)
    changed = assignVec3(this.uniforms.uSide.value, this._tMixA) || changed

    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.36).lerp(this._tGlint, 0.12)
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
    this.axis = axis === 'x' ? 1 : 0

    const isTouchOrMobile = !desktop || Boolean(this.coarseMedia?.matches)
    const maxDpr = isTouchOrMobile ? 1.5 : 2
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    const dprChanged = dpr !== this.dpr
    if (dprChanged) {
      this.dpr = dpr
      this.renderer.setPixelRatio(dpr)
    }
    if (width !== this.width || height !== this.height || dprChanged || !this.mesh) {
      this.width = width
      this.height = height
      this.renderer.setSize(width, height, false)
      this.isCanvasClear = true
    }

    // World units are CSS pixels, +y up. The page plane (z = 0) spans x 0..W, y 0..H. The
    // camera is far away, above and to the right of it (where the wave starts), so the top and
    // one side face of every cube are in view. An off-axis frustum keeps the z = 0 plane
    // mapped exactly 1:1 to the canvas for any camera position. The distance is large enough
    // that a cube pulled one edge-length forward grows by only ~2.5%.
    const d = Math.max(4000, width * 3.2)
    const cameraX = width * 0.9
    const cameraY = height / 2 + d * 0.42
    const near = d * 0.2
    const far = d * 1.6
    const camera = this.camera
    camera.position.set(cameraX, cameraY, d)
    camera.near = near
    camera.far = far
    camera.projectionMatrix.makePerspective(
      (0 - cameraX) * near / d, (width - cameraX) * near / d,
      (height - cameraY) * near / d, (0 - cameraY) * near / d,
      near, far,
    )
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld(true)

    this.uniforms.uSize.value = size
    this.uniforms.uAxis.value = this.axis
    this.uniforms.uWall.value.set(width, height)
    this.socketUniforms.uWall.value.set(width, height)
    this.socketUniforms.uHeight.value = height

    const count = columns * rows
    const reuseBuffers = count === this.count && this.mesh && this.sockets
    if (!reuseBuffers) {
      if (this.mesh || this.sockets) {
        for (const oldMesh of [this.mesh, this.sockets]) {
          if (!oldMesh) continue
          this.scene.remove(oldMesh)
          oldMesh.dispose()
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
      this.clipZ = new Float32Array(count).fill(-(BEVEL_SIZE - 0.001) * size)
      this.socketAlpha = new Float32Array(count).fill(1)
      this.portraitFlag = new Float32Array(count)
      this.state = new Float32Array(count * 2).fill(Number.NaN)

      const mesh = new InstancedMesh(this.geometry, this.material, count)
      mesh.frustumCulled = false
      const sockets = new InstancedMesh(this.socketGeometry, this.socketMaterial, count)
      sockets.frustumCulled = false
      sockets.renderOrder = -1

      this.cubeCenterAttr = new InstancedBufferAttribute(this.center, 2)
      this.cubeSeedAttr = new InstancedBufferAttribute(this.seed, 1)
      this.cubeAlphaAttr = new InstancedBufferAttribute(this.alpha, 1)
      this.cubeClipZAttr = new InstancedBufferAttribute(this.clipZ, 1)
      this.cubePortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)
      this.socketAlphaAttr = new InstancedBufferAttribute(this.socketAlpha, 1)
      this.socketPortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)

      mesh.geometry.setAttribute('aCenter', this.cubeCenterAttr)
      mesh.geometry.setAttribute('aSeed', this.cubeSeedAttr)
      mesh.geometry.setAttribute('aAlpha', this.cubeAlphaAttr)
      mesh.geometry.setAttribute('aClipZ', this.cubeClipZAttr)
      mesh.geometry.setAttribute('aPortrait', this.cubePortraitAttr)
      sockets.geometry.setAttribute('aAlpha', this.socketAlphaAttr)
      sockets.geometry.setAttribute('aPortrait', this.socketPortraitAttr)

      this.mesh = mesh
      this.sockets = sockets
      this.scene.add(sockets)
      this.scene.add(mesh)
    } else {
      this.alpha.fill(1)
      this.clipZ.fill(-(BEVEL_SIZE - 0.001) * size)
      this.socketAlpha.fill(1)
      this.state.fill(Number.NaN)
      if (this.cubeAlphaAttr) this.cubeAlphaAttr.needsUpdate = true
      if (this.cubeClipZAttr) this.cubeClipZAttr.needsUpdate = true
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
      // A cell-sized plate one pixel behind the wall: it fills the seams like the page's
      // dark joints and is what is left in the cell while its cube is out of the wall.
      place.makeScale(socketScale, socketScale, 1)
      place.setPosition(cx, height - cy, -1)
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
  }

  /**
   * Place one cube. `yaw` is the turn in degrees about the layout's flip axis, `lift` is the
   * pull-out toward the viewer in pixels. The cube is moved along +z only (never sideways),
   * so it can never slide into a neighbour; the camera's distance keeps the perspective
   * growth of a lifted cube to a couple of percent.
   * @param {number} index @param {number} yaw @param {number} lift
   * @param {number} alpha cube opacity @param {number} socket opacity of the plate behind it
   */
  setCube(index, yaw, lift, alpha, socket) {
    if (!this.mesh || !this.sockets) return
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
    const sIdx = index * 2
    if (this.state[sIdx] === yaw && this.state[sIdx + 1] === lift && prevAlpha === alpha) return
    this.state[sIdx] = yaw
    this.state[sIdx + 1] = lift

    const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
    const o = index * 16
    if (alpha <= 0.004) {
      array.fill(0, o, o + 16)
      array[o + 15] = 1
    } else {
      const size = this.size
      // Snap the exact end poses so a settled cube is axis-aligned to the last bit.
      const isZero = yaw === 0
      const isHalfTurn = yaw === 180
      let c = 1
      let s = 0
      if (!isZero) {
        if (isHalfTurn) {
          c = -1
        } else {
          const radians = yaw * DEG_TO_RAD
          c = Math.cos(radians)
          s = Math.sin(radians)
        }
      }
      array.fill(0, o, o + 16)
      if (this.axis === 1) {
        // Turn about the horizontal axis: the front face tips down, the top face toward the viewer.
        array[o] = size
        array[o + 5] = c * size
        array[o + 6] = s * size
        array[o + 9] = -s * size
        array[o + 10] = c * size
      } else {
        // Turn about the vertical axis.
        array[o] = c * size
        array[o + 2] = -s * size
        array[o + 5] = size
        array[o + 8] = s * size
        array[o + 10] = c * size
      }
      array[o + 12] = this.centerX[index]
      array[o + 13] = this.height - this.centerY[index]
      array[o + 14] = lift - size / 2
      array[o + 15] = 1
    }
    if (prevAlpha !== alpha) {
      this.alpha[index] = alpha
      const wasVisible = prevAlpha > 0.004
      const isVisible = alpha > 0.004
      if (wasVisible !== isVisible) {
        this.visibleCubeCount += isVisible ? 1 : -1
      }
      this.cubeAlphaDirty = true
    }

    const absYaw = yaw < 0 ? -yaw : yaw
    let nextClipZ
    const restClipZ = -(BEVEL_SIZE - 0.001) * this.size
    if (absYaw === 0 || absYaw >= 180) {
      nextClipZ = restClipZ
    } else {
      const spin = Math.sin(absYaw * DEG_TO_RAD)
      const spinBlend = spin * 4 >= 1 ? 1 : spin * 4
      nextClipZ = restClipZ * (1 - spinBlend) + (-2 * this.size) * spinBlend
    }
    if (this.clipZ[index] !== nextClipZ) {
      this.clipZ[index] = nextClipZ
      this.cubeClipZDirty = true
    }
    this.matrixDirty = true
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
    if (!this.dirty || !this.visible || this.settled) return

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
    if (this.socketAlphaDirty && this.socketAlphaAttr) {
      this.socketAlphaAttr.needsUpdate = true
      this.socketAlphaDirty = false
    }

    this.renderer.render(this.scene, this.camera)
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
    this.mesh?.dispose()
    this.sockets?.dispose()
    this.mesh = null
    this.sockets = null
    this.cubeAlphaAttr = null
    this.cubeClipZAttr = null
    this.cubePortraitAttr = null
    this.cubeCenterAttr = null
    this.cubeSeedAttr = null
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
