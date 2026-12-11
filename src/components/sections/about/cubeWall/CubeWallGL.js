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

/** Chamfer width as a fraction of the unit cube edge. */
const BEVEL_SIZE = 0.03
/** Bottom feather start matching CSS mask-image on the DOM portrait. */
const FEATHER_START = 0.90

const DEG_TO_RAD = Math.PI / 180
/** Floats of cached pose per cube: yaw, lift, pitch, roll, tiltY, tiltX, tone, rest, seal, offsetX, offsetY, scaleMul. */
const STATE_STRIDE = 12
const RGB_REGEX = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/
const SRGB_REGEX = /^color\(\s*srgb\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)/

/**
 * Watertight 1:1:1 unit cube (edge 1, centered on origin) with 45-deg chamfered edges and
 * triangular corner bevels, outward CCW winding, per-vertex normals, face ids, and UVs.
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

  // Twelve chamfer edge strips.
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
          polygon(
            [mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)],
            n.map((x) => x / len),
            BEVEL,
            [[0, 0], [0, 1], [1, 1], [1, 0]],
          )
        }
      }
    }
  }

  // Eight corner triangles.
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const n = [sx, sy, sz].map((x) => x / Math.sqrt(3))
        polygon(
          [
            [sx * 0.5, sy * inner, sz * inner],
            [sx * inner, sy * 0.5, sz * inner],
            [sx * inner, sy * inner, sz * 0.5],
          ],
          n,
          BEVEL,
          [[0, 0], [1, 0], [0.5, 1]],
        )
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
  attribute float aSeal;
  attribute float aDepthBias;
  attribute vec2 aTone;
  uniform float uSize;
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
  varying vec2 vTone;
  varying float vFlatRest;
  varying float vSettledPortrait;

  void main() {
    // Once a settled portrait cube starts sealing its XY perimeter (aSeal > 0, flat facing +Z),
    // cull non-landing flat faces (SIDE/TOP/BOTTOM/FRONT) and, once fully sealed (aSeal >= 0.999),
    // cull BEVEL faces too so MSAA subsamples at overlapping tile edges never leak dark side pixels.
    if (aSeal > 0.001) {
      bool isLandFace = abs(aFace - uLand) < 0.5;
      bool isBevelFace = aFace > 5.5;
      if ((!isLandFace && !isBevelFace) || (isBevelFace && aSeal >= 0.999)) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }
    }

    vec3 localPos = position;
    if (aSeal > 0.001) {
      float bevelEdge = 0.5 - ${BEVEL_SIZE.toFixed(4)};
      vec2 sgn = sign(localPos.xy);
      vec2 mag = abs(localPos.xy);
      vec2 squareXY = min(vec2(0.5), mag * (0.5 / bevelEdge));
      localPos.xy = sgn * mix(mag, squareXY, aSeal);
      localPos.z = mix(localPos.z, -0.5, aSeal);
    }

    vec4 world = instanceMatrix * vec4(localPos, 1.0);
    // Rigid rotation + uniform scale everywhere except settled flat portrait sealing (whose
    // visible normal is strictly +Z, invariant to XY scaling).
    mat3 m3 = mat3(instanceMatrix);
    vN = normalize(m3 * normal);
    vP = world.xyz;
    vFace = aFace;
    vUV = aUV;
    vPortrait = aPortrait;
    vAlpha = aAlpha;
    vSeed = aSeed;
    vTone = aTone;

    vec3 frontN = normalize(m3 * vec3(0.0, 0.0, 1.0));
    vec3 backN = normalize(m3 * vec3(0.0, 0.0, -1.0));
    vFlatRest = smoothstep(0.9965, 1.0, max(frontN.z, backN.z));
    vSettledPortrait = smoothstep(0.9965, 1.0, backN.z) * aPortrait;

    // 180-deg Y-turn maps local (x, y, z) -> (-x, y, -z), so page-space offset is (-x, -y).
    vec2 land = vec2(-localPos.x, -localPos.y);
    vec2 xyScale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    vLand = aCenter + land * xyScale;

    vec2 front = vec2(localPos.x + 0.5, 0.5 - localPos.y);
    vec2 landed = (vLand - aCenter) / uSize + 0.5;
    vCell = abs(aFace - uLand) < 0.5 ? landed : front;

    vec4 clipPos = projectionMatrix * viewMatrix * world;
    if (aDepthBias > 0.001) {
      vec4 biasedClip = projectionMatrix * viewMatrix * vec4(world.xy, world.z + aDepthBias * uSize, 1.0);
      clipPos.z = biasedClip.z * (clipPos.w / biasedClip.w);
    }
    gl_Position = clipPos;
  }
`

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uBase;
  uniform vec3 uGround;
  uniform vec3 uAir;
  uniform vec2 uWall;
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
  varying vec3 vN;
  varying vec3 vP;
  varying float vFace;
  varying vec2 vUV;
  varying vec2 vCell;
  varying vec2 vLand;
  varying float vPortrait;
  varying float vAlpha;
  varying float vSeed;
  varying vec2 vTone;
  varying float vFlatRest;
  varying float vSettledPortrait;

  // Matches CSS .about-scene__environment 1:1 (radial farthest-corner + top/bottom edge fade).
  vec3 studio(vec2 p) {
    vec2 c = uWall * vec2(0.54, 0.48);
    vec2 r = max(c, uWall - c) * 1.41421356;
    float t = length((p - c) / r);
    vec3 mid = mix(uBase, uAir, 0.38);
    vec3 col = mix(uAir, mid, clamp(t / 0.27, 0.0, 1.0));
    col = mix(col, uBase, clamp((t - 0.27) / 0.25, 0.0, 1.0));
    col = mix(col, uGround, clamp((t - 0.52) / 0.32, 0.0, 1.0));
    float ny = clamp(p.y / max(uWall.y, 1.0), 0.0, 1.0);
    float topFade = 1.0 - clamp(ny / 0.22, 0.0, 1.0);
    float botFade = clamp((ny - 0.78) / 0.22, 0.0, 1.0);
    return mix(col, uGround, max(topFade, botFade));
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    if (vAlpha < 0.004) discard;
    vec3 N = normalize(vN);
    bool isLand = abs(vFace - uLand) < 0.5;
    bool facing = vFace < 0.5 || isLand;

    vec3 V = normalize(cameraPosition - vP);
    vec3 L = normalize(uLightDir);
    float rest = facing ? smoothstep(0.9965, 1.0, abs(N.z)) : 0.0;

    // Albedo per face: deep matte obsidian Front, dark charcoal Top, low-key metallic Side/Bevel.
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
      float mask = feather * inside;
      portraitAlbedo = studio(vLand) * (1.0 - tex.a * mask) + tex.rgb * mask;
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
      // Closed wall bevel stays dark obsidian/slate; active/resting bevel picks up crisp metallic catchlight.
      vec3 restBevel = mix(uHead, uTop, 0.45);
      vec3 litBevel = mix(uSide, uSpec, 0.32);
      albedo = mix(litBevel, restBevel, vFlatRest);
    }

    // Directional key + balanced fill so matte obsidian Front stays deep while Top/Side/Bevels catch crisp light.
    float ndl = max(dot(N, L), 0.0);
    float lit = 0.64 + 0.66 * ndl;
    float litRest = 0.64 + 0.66 * max(L.z, 0.0);
    float shade = mix(lit / litRest, 1.0, rest);
    if (portrait) shade = mix(1.0, shade, 0.16);
    vec3 col = albedo * shade;

    // Subtle inner-edge AO on non-portrait flat faces.
    if (!portrait && vFace < 5.5) {
      float edge = min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y));
      col *= mix(0.8, 1.0, smoothstep(0.0, mix(0.12, 0.04, rest), edge));
    }

    // Brushed-metallic catchlight and crisp bevel specular on active/resting cubes only.
    if (!portrait) {
      float activeK = 1.0 - vFlatRest;
      vec2 gs = facing ? vec2(360.0) : vec2(520.0, 9.0);
      float gr = noise(vUV * gs + vSeed * 40.0);
      col *= 1.0 + (gr - 0.5) * 0.06 * activeK;

      vec3 H = normalize(L + V);
      float specExp = isBevel ? 20.0 : 34.0;
      float spec = pow(max(dot(N, H), 0.0), specExp);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
      vec3 R = reflect(-V, N);
      vec3 env = mix(uGround, uSpec, smoothstep(-0.3, 0.9, R.y));

      float specWeight = isBevel ? 0.48 : (isSide ? 0.42 : (isTop ? 0.22 : 0.06));
      float rimWeight = isBevel ? 0.42 : (isSide ? 0.55 : (isTop ? 0.26 : 0.10));
      float envWeight = isSide ? 0.16 : (facing ? 0.02 : 0.08);

      col += activeK * (
        uSpec * spec * specWeight * (0.55 + 0.45 * gr) +
        env * envWeight * (0.5 + fres) +
        uRim * fres * rimWeight
      );

      if (isBevel) {
        col += activeK * uSpec * 0.14 * (0.4 + 0.6 * ndl);
        col = mix(col, portraitAlbedo, vSettledPortrait);
      }
    }

    gl_FragColor = vec4(col * vTone.x * vAlpha, vAlpha);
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
 * Single-InstancedMesh WebGL renderer for the About 1:1:1 chamfered cube wall.
 * World units equal CSS pixels; z = 0 maps 1:1 to the wall plane with a strict head-on camera.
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
    this.camera = new PerspectiveCamera()
    this.geometry = buildBeveledCube()

    this.uniforms = {
      uBase: { value: new Vector3() },
      uGround: { value: new Vector3() },
      uAir: { value: new Vector3() },
      uWall: { value: new Vector2(1, 1) },
      uHead: { value: new Vector3() },
      uSide: { value: new Vector3() },
      uTop: { value: new Vector3() },
      uBottom: { value: new Vector3() },
      uRim: { value: new Vector3() },
      uSpec: { value: new Vector3() },
      // Key light from upper-right to illuminate top, right faces, and bevel ridges crisply.
      uLightDir: { value: new Vector3(0.55, 0.62, 0.56).normalize() },
      uPortrait: { value: null },
      uRect: { value: new Vector4() },
      uHasPortrait: { value: 0 },
      uFeather: { value: FEATHER_START },
      uSize: { value: 1 },
      uLand: { value: BACK },
    }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
    })

    this.mesh = /** @type {InstancedMesh | null} */ (null)
    this.texture = /** @type {Texture | null} */ (null)
    this.cubeAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeSealAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeDepthBiasAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeToneAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubePortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeCenterAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeSeedAttr = /** @type {InstancedBufferAttribute | null} */ (null)

    this.visible = true
    this.dirty = true
    this.isCanvasClear = true
    this.disposed = false
    this.matrixDirty = false
    this.cubeAlphaDirty = false
    this.cubeSealDirty = false
    this.cubeDepthBiasDirty = false
    this.cubeToneDirty = false
    this.portraitFade = 1

    this.layout = /** @type {any} */ (null)
    this.portrait = /** @type {{ x: number, y: number, width: number, height: number } | null} */ (null)
    this.size = 1
    this.gap = 0
    this.width = 0
    this.height = 1
    this.dpr = 0
    this.count = 0
    this.visibleCubeCount = 0

    this.center = new Float32Array(0)
    this.centerX = new Float32Array(0)
    this.centerY = new Float32Array(0)
    this.seed = new Float32Array(0)
    this.alpha = new Float32Array(0)
    this.rawAlpha = new Float32Array(0)
    this.sealAmount = new Float32Array(0)
    this.depthBias = new Float32Array(0)
    this.holdPortrait = new Uint8Array(0)
    this.tone = new Float32Array(0)
    this.portraitFlag = new Float32Array(0)
    this.state = new Float32Array(0)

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

    this.coarseMedia = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(pointer: coarse)')
      : null

    this.onLost = (/** @type {Event} */ event) => event.preventDefault()
    this.onRestored = () => {
      this.isCanvasClear = false
      this.matrixDirty = true
      this.cubeAlphaDirty = true
      this.cubeSealDirty = true
      this.cubeDepthBiasDirty = true
      this.cubeToneDirty = true
      if (this.cubeCenterAttr) this.cubeCenterAttr.needsUpdate = true
      if (this.cubeSeedAttr) this.cubeSeedAttr.needsUpdate = true
      if (this.cubePortraitAttr) this.cubePortraitAttr.needsUpdate = true
      if (this.texture) this.texture.needsUpdate = true
      this.refreshTheme()
      this.render(true)
    }
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)

    const root = document.documentElement
    this.lastTheme = root.getAttribute('data-theme') ?? ''
    this.lastThemeTransitioning = root.classList.contains('theme-transitioning')
    this._themeTimer = 0
    this._themeRaf = 0
    this._themeSyncUntil = 0

    const scheduleThemeSync = () => {
      if (this.refreshTheme()) this.render()
      this._themeSyncUntil = performance.now() + 600
      if (!this._themeRaf) {
        const tickTheme = () => {
          this._themeRaf = 0
          if (this.disposed) return
          if (this.visible && this.visibleCubeCount > 0 && this.refreshTheme()) this.render()
          if (performance.now() < this._themeSyncUntil) {
            this._themeRaf = window.requestAnimationFrame(tickTheme)
          }
        }
        this._themeRaf = window.requestAnimationFrame(tickTheme)
      }
      window.clearTimeout(this._themeTimer)
      // Final re-sample after the 500ms CSS Houdini @property theme interpolation settles.
      this._themeTimer = window.setTimeout(() => {
        window.cancelAnimationFrame(this._themeRaf)
        this._themeRaf = 0
        if (!this.disposed && this.refreshTheme()) this.render()
      }, 600)
    }

    this.onThemeTransitionEnd = (/** @type {TransitionEvent} */ event) => {
      if (event.target !== root) return
      if (event.propertyName !== '--bg' && event.propertyName !== '--bg-surface') return
      if (!this.disposed && this.refreshTheme()) this.render()
    }
    root.addEventListener('transitionend', this.onThemeTransitionEnd)

    this.themeObserver = new MutationObserver(() => {
      const nextTheme = root.getAttribute('data-theme') ?? ''
      const nextTransitioning = root.classList.contains('theme-transitioning')
      if (nextTheme === this.lastTheme && nextTransitioning === this.lastThemeTransitioning) return
      this.lastTheme = nextTheme
      this.lastThemeTransitioning = nextTransitioning
      scheduleThemeSync()
    })
    this.themeObserver.observe(root, {
      attributes: true, attributeFilter: ['class', 'data-theme'],
    })
    // Also watch the initial-mount transition from :root defaults to DEFAULT_THEME / saved theme.
    scheduleThemeSync()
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
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.03)
    changed = assignVec3(this.uniforms.uHead.value, this._tMixA) || changed
    changed = assignVec3(this.uniforms.uBase.value, this._tBase) || changed
    changed = assignVec3(this.uniforms.uGround.value, this._tGround) || changed
    changed = assignVec3(this.uniforms.uAir.value, this._tAir) || changed

    // Brighter theme-tinted metallic right & left faces.
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.34).lerp(this._tGlint, 0.32)
    changed = assignVec3(this.uniforms.uSide.value, this._tMixA) || changed

    // Medium-dark charcoal top face (clearly lighter than obsidian front, darker than right catchlight).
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
   * @param {{ columns: number, rows: number, size: number, pitch: number, left?: number, top: number, width: number, height: number, gap: number, desktop?: boolean }} layout
   */
  setLayout(layout) {
    const { columns, rows, size, pitch, left = 0, top, width, height, gap, desktop = true } = layout
    this.layout = layout
    this.size = size
    this.gap = gap
    const bleed = Math.ceil(size * 0.9)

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

    // Strict head-on camera centered on the wall: z = 0 maps 1:1 to CSS pixels, and every
    // top/side/bottom face is back-face culled at progress = 0 with zero exposed seams.
    const d = Math.max(5200, width * 4)
    const cameraX = width * 0.5
    const cameraY = height * 0.5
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
    this.uniforms.uLand.value = BACK
    this.uniforms.uWall.value.set(width, height)

    const count = columns * rows
    const reuseBuffers = count === this.count && Boolean(this.mesh)
    if (!reuseBuffers) {
      if (this.mesh) {
        this.scene.remove(this.mesh)
        this.mesh.dispose()
        this.mesh = null
      }

      this.count = count
      this.center = new Float32Array(count * 2)
      this.centerX = new Float32Array(count)
      this.centerY = new Float32Array(count)
      this.seed = new Float32Array(count)
      this.alpha = new Float32Array(count).fill(1)
      this.rawAlpha = new Float32Array(count).fill(1)
      this.sealAmount = new Float32Array(count)
      this.depthBias = new Float32Array(count)
      this.holdPortrait = new Uint8Array(count)
      this.tone = new Float32Array(count * 2)
      for (let i = 0; i < count; i += 1) this.tone[i * 2] = 1
      this.portraitFlag = new Float32Array(count)
      this.state = new Float32Array(count * STATE_STRIDE).fill(Number.NaN)

      const mesh = new InstancedMesh(this.geometry, this.material, count)
      mesh.frustumCulled = false

      this.cubeCenterAttr = new InstancedBufferAttribute(this.center, 2)
      this.cubeSeedAttr = new InstancedBufferAttribute(this.seed, 1)
      this.cubeAlphaAttr = new InstancedBufferAttribute(this.alpha, 1)
      this.cubeSealAttr = new InstancedBufferAttribute(this.sealAmount, 1)
      this.cubeDepthBiasAttr = new InstancedBufferAttribute(this.depthBias, 1)
      this.cubeToneAttr = new InstancedBufferAttribute(this.tone, 2)
      this.cubePortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)

      mesh.geometry.setAttribute('aCenter', this.cubeCenterAttr)
      mesh.geometry.setAttribute('aSeed', this.cubeSeedAttr)
      mesh.geometry.setAttribute('aAlpha', this.cubeAlphaAttr)
      mesh.geometry.setAttribute('aSeal', this.cubeSealAttr)
      mesh.geometry.setAttribute('aDepthBias', this.cubeDepthBiasAttr)
      mesh.geometry.setAttribute('aTone', this.cubeToneAttr)
      mesh.geometry.setAttribute('aPortrait', this.cubePortraitAttr)

      this.mesh = mesh
      this.scene.add(mesh)
    } else {
      this.alpha.fill(1)
      this.rawAlpha.fill(1)
      this.sealAmount.fill(0)
      this.depthBias.fill(0)
      this.holdPortrait.fill(0)
      for (let i = 0; i < count; i += 1) {
        this.tone[i * 2] = 1
        this.tone[i * 2 + 1] = 0
      }
      this.state.fill(Number.NaN)
      if (this.cubeAlphaAttr) this.cubeAlphaAttr.needsUpdate = true
      if (this.cubeSealAttr) this.cubeSealAttr.needsUpdate = true
      if (this.cubeDepthBiasAttr) this.cubeDepthBiasAttr.needsUpdate = true
      if (this.cubeToneAttr) this.cubeToneAttr.needsUpdate = true
    }

    const halfSize = size / 2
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
    }
    if (this.cubeCenterAttr) this.cubeCenterAttr.needsUpdate = true

    this.visibleCubeCount = count
    this.applyPortraitFlags()
    for (let index = 0; index < count; index += 1) this.setCube(index, 0, 0, 1)
    this.dirty = true
  }

  /**
   * @param {HTMLImageElement | null} image
   * @param {{ x: number, y: number, width: number, height: number } | null} rect
   */
  setPortrait(image, rect) {
    this.portrait = image && rect ? rect : null
    if (image && rect) {
      if (!this.texture || this.texture.image !== image) {
        this.texture?.dispose()
        const texture = new Texture(image)
        texture.premultiplyAlpha = true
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
    if (!this.mesh || !this.layout) return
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
    this.syncPortraitHold()
  }

  /** @param {number} feather */
  setFeather(feather) {
    if (this.uniforms.uFeather.value === feather) return
    this.uniforms.uFeather.value = feather
    this.dirty = true
  }

  /** @param {number} fade 1 = settled portrait cubes hold solid, 0 = culled after DOM handoff */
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
      this.applyVisibility(index, nextAlpha)
      if (isPortrait && nextAlpha > 0.004 && this.sealAmount[index] > 0) {
        const scaleXY = this.size + (this.gap + 0.6) * this.sealAmount[index]
        const o = index * 16
        if (array[o + 5] > 0 && array[o + 5] !== scaleXY) {
          array[o] = -scaleXY
          array[o + 5] = scaleXY
          this.matrixDirty = true
        }
      }
    }
  }

  /** @param {number} index @param {number} alpha */
  applyVisibility(index, alpha) {
    const prevAlpha = this.alpha[index]
    if (prevAlpha === alpha) return
    this.alpha[index] = alpha
    const wasVisible = prevAlpha > 0.004
    const isVisible = alpha > 0.004
    if (wasVisible !== isVisible) {
      this.visibleCubeCount += isVisible ? 1 : -1
    }
    this.cubeAlphaDirty = true

    if (this.mesh) {
      const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
      const o = index * 16
      if (!isVisible && array[o + 5] !== 0) {
        array.fill(0, o, o + 16)
        array[o + 15] = 1
        this.matrixDirty = true
      } else if (isVisible && array[o + 5] === 0 && this.holdPortrait[index]) {
        const size = this.size
        const scaleXY = this.portraitFlag[index] > 0.5 ? size + (this.gap + 0.6) * this.sealAmount[index] : size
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

  /**
   * Place one 1:1:1 cube with zero per-frame allocations.
   *
   * @param {number} index @param {number} yaw @param {number} lift
   * @param {number} alpha cube opacity
   * @param {number} [pitch] @param {number} [roll]
   * @param {number} [tiltY] @param {number} [tiltX] @param {number} [tone]
   * @param {number} [rest] @param {boolean} [holdPortrait] @param {number} [seal]
   * @param {number} [offsetX] @param {number} [offsetY] @param {number} [scaleMul]
   */
  setCube(index, yaw, lift, alpha, pitch = 0, roll = 0, tiltY = 0, tiltX = 0, tone = 1, rest = 0, holdPortrait = false, seal = 0, offsetX = 0, offsetY = 0, scaleMul = 1) {
    if (!this.mesh) return
    this.rawAlpha[index] = alpha
    this.holdPortrait[index] = holdPortrait ? 1 : 0
    const isPortraitCube = this.portraitFlag[index] > 0.5
    const effectiveAlpha = holdPortrait && isPortraitCube ? Math.max(alpha, this.portraitFade) : alpha
    this.applyVisibility(index, effectiveAlpha)

    const effectiveSeal = holdPortrait && isPortraitCube ? seal : 0
    const sIdx = index * STATE_STRIDE
    const state = this.state
    if (
      state[sIdx] === yaw &&
      state[sIdx + 1] === lift &&
      state[sIdx + 2] === pitch &&
      state[sIdx + 3] === roll &&
      state[sIdx + 4] === tiltY &&
      state[sIdx + 5] === tiltX &&
      state[sIdx + 6] === tone &&
      state[sIdx + 7] === rest &&
      state[sIdx + 8] === effectiveSeal &&
      state[sIdx + 9] === offsetX &&
      state[sIdx + 10] === offsetY &&
      state[sIdx + 11] === scaleMul &&
      !(effectiveAlpha > 0.004 && this.mesh.instanceMatrix.array[index * 16 + 5] === 0)
    ) {
      return
    }
    state[sIdx] = yaw
    state[sIdx + 1] = lift
    state[sIdx + 2] = pitch
    state[sIdx + 3] = roll
    state[sIdx + 4] = tiltY
    state[sIdx + 5] = tiltX
    state[sIdx + 6] = tone
    state[sIdx + 7] = rest
    state[sIdx + 8] = effectiveSeal
    state[sIdx + 9] = offsetX
    state[sIdx + 10] = offsetY
    state[sIdx + 11] = scaleMul

    if (this.sealAmount[index] !== effectiveSeal) {
      this.sealAmount[index] = effectiveSeal
      this.cubeSealDirty = true
    }

    const nextBias = (lift > 0 || pitch !== 0 || roll !== 0) && effectiveAlpha > 0.004
      ? Math.min(1, Math.max(lift / (0.04 * this.size), Math.abs(pitch) / 4)) * 0.95
      : 0
    if (this.depthBias[index] !== nextBias) {
      this.depthBias[index] = nextBias
      this.cubeDepthBiasDirty = true
    }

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
      const scaleXY = size + (this.gap + 0.6) * effectiveSeal
      const cx = this.centerX[index] + offsetX
      const cy = this.height - (this.centerY[index] + offsetY)
      const cz = lift - size / 2

      if (!tilted && pitch === 0 && roll === 0 && offsetX === 0 && offsetY === 0 && scaleMul === 1 && (yaw === 0 || yaw === END_YAW)) {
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
        this._scale.set(scaleXY * scaleMul, scaleXY * scaleMul, size * scaleMul)
        this._mat.compose(this._pos, this._quat, this._scale)
        this._mat.toArray(array, o)
      }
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

  /** Draw strictly on demand when dirty and visible. @param {boolean} [force] */
  render(force = false) {
    if (this.disposed || !this.mesh) return
    if (force) this.dirty = true
    if (!this.dirty || !this.visible) return

    this.dirty = false

    if (this.visibleCubeCount === 0) {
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
    if (this.cubeSealDirty && this.cubeSealAttr) {
      this.cubeSealAttr.needsUpdate = true
      this.cubeSealDirty = false
    }
    if (this.cubeDepthBiasDirty && this.cubeDepthBiasAttr) {
      this.cubeDepthBiasAttr.needsUpdate = true
      this.cubeDepthBiasDirty = false
    }
    if (this.cubeToneDirty && this.cubeToneAttr) {
      this.cubeToneAttr.needsUpdate = true
      this.cubeToneDirty = false
    }

    this.renderer.clear()
    this.renderer.render(this.scene, this.camera)
    this.isCanvasClear = false
  }

  dispose() {
    this.disposed = true
    window.clearTimeout(this._themeTimer)
    window.cancelAnimationFrame(this._themeRaf)
    this._themeRaf = 0
    document.documentElement.removeEventListener('transitionend', this.onThemeTransitionEnd)
    this.themeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this._probe?.remove()
    this._probe = null
    this._colorScratch.ctx = null
    this.scene.clear()
    this.mesh?.dispose()
    this.mesh = null
    this.cubeAlphaAttr = null
    this.cubeSealAttr = null
    this.cubeDepthBiasAttr = null
    this.cubeToneAttr = null
    this.cubePortraitAttr = null
    this.cubeCenterAttr = null
    this.cubeSeedAttr = null
    this.geometry.dispose()
    this.material.dispose()
    this.uniforms.uPortrait.value = null
    this.texture?.dispose()
    this.texture = null
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
