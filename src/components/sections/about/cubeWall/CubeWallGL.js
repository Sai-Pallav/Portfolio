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
import { cameraDistance } from './camera'
import { cellStep } from './chevronLayout'
import { CLOSED_DEPTH, END_YAW } from './cubeMotion'
import { CubeSway, MAX_SHIFT, SWAY_STRIDE } from './cubeSway'

/** Face ids shared with the fragment shader. */
const FRONT = 0
const BACK = 1
const RIGHT = 2
const LEFT = 3
const TOP = 4
const BOTTOM = 5
const BEVEL = 6

/**
 * Edge rounding radius as a fraction of the unit cube edge, and its steps per 45 degrees. Two is the
 * minimum: with one, the highlights along the edges visibly change.
 */
const BEVEL_SIZE = 0.045
const BEVEL_SEGMENTS = 2
/** Pixel ratio caps. The canvas fills the section, so its cost grows with the square of these. */
const MAX_DESKTOP_DPR = 1.5
const MAX_TOUCH_DPR = 1.25
/** Bottom feather start matching CSS mask-image on the DOM portrait. */
const FEATHER_START = 0.76

/**
 * Cube material: metallic obsidian, lit in the theme accent (see TINT_FLOOR), with one finish per pair of
 * opposite sides: black front, silver top, accent side (see finish()). Colours are linear RGB.
 * BASE is #0a0b0f. Such a dark metal is seen by what it reflects, so the lights below are studio
 * panels in the reflection as well as a key.
 */
const OBSIDIAN = { base: [0.003, 0.0033, 0.0048], metalness: 0.82, roughness: 0.32, ambient: 0.03 }
/** Top-front-right key, on the same side as the key in the portrait. Neutral cool white. */
const KEY_DIRECTION = [0.42, 0.55, 0.72]
/**
 * Lowest channel of the metal's tint relative to its highest. Every accent is softened to this
 * saturation, so vivid accents grade the cubes as gently as violet does; grey ones stay grey.
 */
const TINT_FLOOR = 0.61
/**
 * Most light the tint may carry, as linear luminance: that of violet. At equal strength grey, green and
 * cyan look far brighter than violet or blue, and would light up the accent sides of the cubes.
 */
const TINT_LUMINANCE = 0.36

/**
 * Waiting tiles look like the plain page background. Their outlines appear this many wave steps ahead of
 * the wave and are complete at OUTLINE_FULL of that distance, so tiles are visible before they turn and
 * where resting cubes pass behind them.
 */
const OUTLINE_LEAD = 2.5
const OUTLINE_FULL = 0.4
/** Wave steps until the first tile shows its outline, and until the lead has its full length. */
const OUTLINE_START = 0.25
const OUTLINE_GROWTH = 2
/** Overlap of tiles without a gap, in pixels, so that nothing shines through between them. */
const PLAIN_OVERLAP = 0.6

const DEG_TO_RAD = Math.PI / 180
/** Value of `rest` for a cube in its slot. From here to 1 it follows the cursor more and more; tiles have 0. */
export const SWAY_FROM = 0.9
/** Longest piece of a cursor stroke tested at once, in cube edges, and the most pieces per event. */
const STROKE_PIECE = 0.3
const MAX_STROKE_PIECES = 48
/** Floats of cached pose per cube: yaw, lift, pitch, roll, tiltY, tiltX, tone, rest, seal, offsetX, offsetY, scaleMul, shearX, shearY, depth. */
const STATE_STRIDE = 15
const RGB_REGEX = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/
const SRGB_REGEX = /^color\(\s*srgb\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)/

/**
 * Watertight 1:1:1 unit cube (edge 1, centred on the origin) with rounded edges and corners, smooth
 * normals, face ids and UVs. Each side is a grid: its middle cell is the flat face, the rest is the
 * rounding up to the 45-degree line shared with the neighbouring side. Indexed, with every rounding
 * vertex shared between all triangles around it, so the vertex shader runs once for each.
 */
function buildRoundedCube() {
  const inner = 0.5 - BEVEL_SIZE
  const positions = /** @type {number[]} */ ([])
  const normals = /** @type {number[]} */ ([])
  const faces = /** @type {number[]} */ ([])
  const uvs = /** @type {number[]} */ ([])
  const indices = /** @type {number[]} */ ([])
  const known = /** @type {Map<string, number>} */ (new Map())

  // Grid lines, spaced so that the rounding is divided into equal angles.
  const outer = Array.from({ length: BEVEL_SEGMENTS + 1 }, (_, i) => (
    inner + BEVEL_SIZE * Math.tan((i / BEVEL_SEGMENTS) * Math.PI / 4)
  ))
  const lines = [...outer.map((v) => -v).reverse(), ...outer]
  const clampInner = (/** @type {number} */ v) => Math.max(-inner, Math.min(inner, v))
  const faceIds = [[LEFT, RIGHT], [BOTTOM, TOP], [BACK, FRONT]]

  for (let axis = 0; axis < 3; axis += 1) {
    const u = (axis + 1) % 3
    const v = (axis + 2) % 3
    for (const sign of [-1, 1]) {
      const vertex = (/** @type {number} */ a, /** @type {number} */ b) => {
        const q = [0, 0, 0]
        q[axis] = sign * 0.5
        q[u] = lines[a]
        q[v] = lines[b]
        const core = q.map(clampInner)
        const offset = q.map((value, k) => value - core[k])
        const length = Math.hypot(...offset)
        const normal = offset.map((value) => value / length)
        return { position: core.map((value, k) => value + normal[k] * BEVEL_SIZE), normal, q }
      }
      // Counter-clockwise from outside.
      const corners = sign > 0 ? [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]
      for (let a = 0; a < lines.length - 1; a += 1) {
        for (let b = 0; b < lines.length - 1; b += 1) {
          const flat = a === BEVEL_SEGMENTS && b === BEVEL_SEGMENTS
          for (const [da, db] of corners) {
            const { position, normal, q } = vertex(a + da, b + db)
            const face = flat ? faceIds[axis][sign > 0 ? 1 : 0] : BEVEL
            const key = [face, ...position].map((value) => value.toFixed(6)).join()
            let index = known.get(key)
            if (index === undefined) {
              index = known.size
              known.set(key, index)
              positions.push(...position)
              normals.push(...normal)
              faces.push(face)
              // Only flat faces read their UVs.
              uvs.push((clampInner(q[u]) / inner + 1) / 2, (clampInner(q[v]) / inner + 1) / 2)
            }
            indices.push(index)
          }
        }
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aFace', new Float32BufferAttribute(faces, 1))
  geometry.setAttribute('aUV', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

const VERTEX = /* glsl */ `
  attribute float aFace;
  attribute vec2 aUV;
  attribute vec2 aCenter;
  attribute float aPortrait;
  attribute float aAlpha;
  attribute float aSeal;
  attribute vec2 aTone;
  uniform float uSize;
  uniform float uLand;
  uniform vec4 uWave;
  uniform float uPlainGrow;
  varying float vPlain;
  varying vec3 vN;
  varying vec3 vLocalN;
  varying vec3 vP;
  varying vec3 vRel;
  varying float vFace;
  varying vec2 vUV;
  varying vec2 vCell;
  varying vec2 vLand;
  varying float vPortrait;
  varying float vAlpha;
  varying vec2 vTone;
  varying float vFlatRest;
  varying float vSettledPortrait;
  varying vec3 vClip;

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

    // Edge lengths of this instance. Closed tiles are flattened in depth, so normals need the
    // inverse-transpose, and their side faces are dropped: the closed wall is strictly flat.
    mat3 m3 = mat3(instanceMatrix);
    vec3 edge2 = vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2]));
    if (aFace > 1.5 && aFace < 5.5 && edge2.z < edge2.y * ${((CLOSED_DEPTH * 1.01) ** 2).toFixed(8)}) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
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

    // 1 while the wave is far off, 0 well before it arrives. See setWave.
    float ahead = (aCenter.y - aCenter.x) / uWave.x + uWave.y;
    vPlain = max(smoothstep(uWave.z * ${OUTLINE_FULL.toFixed(2)}, uWave.z, ahead), uWave.w);
    // A plain tile is square and covers the gap around it.
    if (vPlain > 0.001 && localPos.z > 0.0) {
      vec2 mag = min(vec2(0.5), abs(localPos.xy) * (0.5 / (0.5 - ${BEVEL_SIZE.toFixed(4)})));
      localPos.xy = sign(localPos.xy) * mix(abs(localPos.xy), mag * uPlainGrow, vPlain);
      localPos.z = mix(localPos.z, 0.5, vPlain);
    }

    vec4 world = instanceMatrix * vec4(localPos, 1.0);
    vN = normalize(m3 * (normal / edge2));
    vLocalN = normal;
    vP = world.xyz;
    // Position on the cube, in cube edges: places the panels near the cube, so flat faces get gradients.
    vRel = m3 * localPos / sqrt(edge2.x);
    vFace = aFace;
    vUV = aUV;
    vPortrait = aPortrait;
    vAlpha = aAlpha;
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

    gl_Position = projectionMatrix * viewMatrix * world;
    vClip = gl_Position.xyw;
  }
`

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uBase;
  uniform vec3 uGround;
  uniform vec3 uAir;
  uniform vec2 uWall;
  uniform vec4 uLightArea;
  uniform vec3 uLight;
  uniform vec3 uHead;
  uniform vec3 uSeam;
  uniform vec3 uAccent;
  uniform vec3 uGraphite;
  uniform vec3 uPale;
  uniform vec3 uKeyDir;
  uniform sampler2D uPortrait;
  uniform vec4 uRect;
  uniform float uHasPortrait;
  uniform float uFeather;
  uniform float uEdgeFade;
  uniform float uLand;
  varying float vPlain;
  varying vec3 vN;
  varying vec3 vLocalN;
  varying vec3 vP;
  varying vec3 vRel;
  varying float vFace;
  varying vec2 vUV;
  varying vec2 vCell;
  varying vec2 vLand;
  varying float vPortrait;
  varying float vAlpha;
  varying vec2 vTone;
  varying float vFlatRest;
  varying float vSettledPortrait;
  varying vec3 vClip;
  uniform vec4 uHaze;

  // Matches CSS --studio-field 1:1 (radial farthest-corner, light behind the portrait, eased top/bottom
  // fade). Centred, so the copy side and the portrait side stand on the same floor.
  vec3 studio(vec2 p) {
    vec2 c = uWall * vec2(0.5, 0.46);
    vec2 r = max(c, uWall - c) * 1.41421356;
    float t = length((p - c) / r);
    vec3 col = mix(mix(uBase, uAir, 0.55), mix(uBase, uAir, 0.38), clamp(t / 0.22, 0.0, 1.0));
    col = mix(col, mix(uBase, uAir, 0.16), clamp((t - 0.22) / 0.22, 0.0, 1.0));
    col = mix(col, mix(uGround, uBase, 0.85), clamp((t - 0.44) / 0.22, 0.0, 1.0));
    col = mix(col, uGround, clamp((t - 0.66) / 0.34, 0.0, 1.0));
    vec2 l = (p - uLightArea.xy) / uLightArea.zw;
    float glow = max(1.0 - dot(l, l), 0.0);
    col = mix(col, uLight, glow * glow);
    float ny = clamp(p.y / max(uWall.y, 1.0), 0.0, 1.0);
    float e = min(ny, 1.0 - ny);
    float fade = mix(1.0, 0.62, clamp(e / 0.07, 0.0, 1.0));
    fade = mix(fade, 0.2, clamp((e - 0.07) / 0.09, 0.0, 1.0));
    fade = mix(fade, 0.0, clamp((e - 0.16) / 0.12, 0.0, 1.0));
    return mix(col, uGround, fade);
  }

  // Soft panel light seen in direction d. Roughness widens its edge.
  float panel(vec3 r, vec3 d, float sharp) {
    return exp(sharp * (dot(r, d) - 1.0));
  }

  // Soft-edged strip light: position x along the strip's width.
  float strip(float x, float centre, float width) {
    float d = (x - centre) / width;
    return exp(-d * d * d * d);
  }

  // Polished silver. The obsidian base reflects too little to look like it, so silver has its own
  // reflections: one bright window with a hot core, a soft second band, and between them shadows that pick
  // up the accent, as real silver mirrors the room. Position across the face as for the strip light above it.
  vec3 silver(vec3 r, float light) {
    float x = dot(r, vec3(0.66, 0.0, -0.75));
    vec3 cool = mix(vec3(0.94, 0.97, 1.0), uPale, 0.25);
    vec3 shade = mix(cool, uAccent, 0.6) * (0.05 + 0.10 * smoothstep(-0.55, 0.0, x));
    float core = (x - 0.03) / 0.10;
    float band = (x + 0.36) / 0.06;
    float shine = 0.34 * strip(x, 0.03, 0.15) + 0.55 * exp(-core * core) + 0.13 * exp(-band * band);
    // The last term carries the lamps that catch the rounded edges.
    return (shade + cool * shine) * smoothstep(-0.1, 0.8, r.y) + cool * light * 3.0;
  }

  // Three finishes, one per axis of the cube, so they stay on their sides as it turns: black front and
  // back, silver top and bottom, deep accent left and right. They blend across the rounded edges.
  vec3 finish(vec3 lit, vec3 r, vec3 side) {
    float light = dot(lit, vec3(0.2126, 0.7152, 0.0722));
    // Silver fades with the cube's own brightness, only faster, so that text in front stays easy to read.
    float open = pow(vTone.x, 4.5);
    vec3 black = mix(lit, vec3(light), 0.7) * 0.30;
    vec3 metal = silver(r, light) * open;
    vec3 themed = uAccent * (light * 0.95 + 0.012) * mix(1.0, 1.35, open);
    return themed * side.x + metal * side.y + black * side.z;
  }

  // Metallic obsidian (metal/rough workflow, Schlick Fresnel, GGX key) in a studio, graded by the accent.
  vec3 obsidian(vec3 N, vec3 V) {
    const vec3 base = vec3(${OBSIDIAN.base.join(', ')});
    const float metal = ${OBSIDIAN.metalness.toFixed(2)};
    const float a = ${(OBSIDIAN.roughness ** 2).toFixed(4)};
    float nv = max(dot(N, V), 0.02);
    vec3 f0 = mix(vec3(0.04), base, metal);
    vec3 F = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - ${OBSIDIAN.roughness.toFixed(2)});

    // What the surface reflects. Three gradings of one light, from grey to accent: graphite on the tops,
    // a pale tint on the edges, the full accent on the sides. See refreshTheme.
    vec3 accent = uAccent;
    vec3 graphite = uGraphite;
    vec3 pale = uPale;
    vec3 r = normalize(reflect(-V, N) * 1.5 + vRel);
    // Overhead panel.
    vec3 env = graphite * (${OBSIDIAN.ambient.toFixed(2)} + 4.0 * panel(r, vec3(0.265, 0.927, -0.265), 6.0));
    // Side panel, high on the right: the side faces run from pale at the top to deep accent below.
    env += mix(accent, pale, 0.3) * 10.0 * panel(r, vec3(0.66, 0.56, -0.50), 7.0);
    env += accent * 1.4 * panel(r, vec3(0.80, -0.30, -0.52), 3.0);
    // Strip lights: one soft-edged diagonal sheen across each visible face, as on polished stone.
    env += graphite * 2.6 * smoothstep(0.45, 0.85, r.y) * strip(dot(r, vec3(0.66, 0.0, -0.75)), 0.02, 0.10);
    env += mix(accent, pale, 0.5) * 4.5 * smoothstep(0.35, 0.70, r.x) * strip(dot(r, vec3(0.0, 0.83, 0.56)), -0.22, 0.09);
    env += accent * 0.55 * smoothstep(0.45, 0.85, -r.y) * strip(dot(r, vec3(0.86, 0.0, 0.51)), 0.02, 0.13);
    // Lamps that catch the rounded edges at rest: front-top, front-right, top-right, front-left,
    // front-bottom, and the front corner where the first three meet.
    env += pale * (
      34.0 * panel(r, vec3(-0.478, 0.114, 0.871), 11.0)
      + 44.0 * panel(r, vec3(0.720, -0.643, 0.261), 12.0)
      + 50.0 * panel(r, vec3(0.708, 0.699, 0.107), 13.0)
      + 6.0 * panel(r, vec3(-0.727, -0.405, -0.555), 9.0)
      + 6.0 * panel(r, vec3(-0.120, -0.800, -0.590), 9.0)
      + 22.0 * panel(r, vec3(0.501, 0.091, 0.861), 14.0)
    );
    // Floor light, strongest along the lower front edge, so each cube is closed at the bottom.
    env += accent * 1.0 * panel(r, vec3(-0.226, -0.973, 0.048), 20.0);

    // Direct key.
    float nl = max(dot(N, uKeyDir), 0.0);
    float nh = max(dot(N, normalize(uKeyDir + V)), 0.0);
    float d = nh * nh * (a * a - 1.0) + 1.0;
    float ggx = a * a / (3.14159 * d * d);
    vec3 col = F * env + graphite * nl * (base * (1.0 - metal) * 3.0 + F * ggx * 0.5);

    vec3 side = pow(abs(normalize(vLocalN)), vec3(6.0));
    side /= side.x + side.y + side.z;
    col = finish(col, r, side);

    // Highlights roll off well below white without losing their hue, silver latest; then linear to sRGB.
    col /= 1.0 + max(col.r, max(col.g, col.b)) / mix(0.38, 1.10, side.y);
    return pow(col, vec3(1.0 / 2.2));
  }

  // No discard: cubes below the visible alpha are collapsed on the CPU (applyVisibility), and without it
  // the GPU can reject covered pixels before shading them.
  void main() {
    vec3 N = normalize(vN);
    bool isLand = abs(vFace - uLand) < 0.5;
    bool facing = vFace < 0.5 || isLand;

    bool isBevel = vFace > 5.5;
    float key = max(dot(N, uKeyDir), 0.0);

    // Closed wall: matte front with a dark seam. A closed, camera-facing tile is neutral exposure.
    float g = clamp(vCell.x * 0.412 + vCell.y * 0.588, 0.0, 1.0);
    vec3 metal = mix(mix(uHead, uBase, clamp(g / 0.58, 0.0, 1.0)), uGround, clamp((g - 0.58) / 0.42, 0.0, 1.0));
    float shade = mix((0.5 + 0.85 * key) / (0.5 + 0.85 * uKeyDir.z), 1.0,
      facing ? smoothstep(0.9965, 1.0, abs(N.z)) : 0.0);

    vec3 portraitAlbedo = metal;
    if ((isLand || (isBevel && vSettledPortrait > 0.0)) && vPortrait > 0.5 && uHasPortrait > 0.5) {
      vec2 uvp = (vLand - uRect.xy) / uRect.zw;
      vec4 tex = texture2D(uPortrait, vec2(uvp.x, 1.0 - uvp.y));
      float inside = step(0.0, uvp.x) * step(uvp.x, 1.0) * step(0.0, uvp.y) * step(uvp.y, 1.0);
      // Same eased curve as --portrait-fade in about-scene.css.
      float feather = 1.0 - smoothstep(uFeather, 1.0, uvp.y);
      float mask = feather * inside;
      portraitAlbedo = studio(vLand) * (1.0 - tex.a * mask) + tex.rgb * mask;
    }

    vec3 col;
    if (isLand && vPortrait > 0.5 && uHasPortrait > 0.5) {
      col = portraitAlbedo * mix(1.0, shade, 0.16);
    } else {
      vec3 closed = (isBevel ? uSeam : metal) * shade;
      if (!isBevel) {
        float border = min(min(vUV.x, 1.0 - vUV.x), min(vUV.y, 1.0 - vUV.y));
        closed *= mix(0.8, 1.0, smoothstep(0.0, 0.04, border));
      }
      closed = mix(closed, uGround, vPlain);
      // Every face turns solid as soon as the cube turns.
      // The closed wall fills the screen, so it must not pay for a material it does not show.
      // A resting cube stays solid on all sides, also when the cursor turns it square to the camera.
      float solidity = max(1.0 - vFlatRest, facing ? vTone.y : smoothstep(0.9, 1.0, vTone.y));
      col = closed;
      if (solidity > 0.0001) col = mix(closed, obsidian(N, normalize(cameraPosition - vP)), solidity);
      if (isBevel) col = mix(col, portraitAlbedo, vSettledPortrait);
    }

    // One value per cube: the whole object steps back behind copy, never part of a face.
    col *= vTone.x;
    // Sub-step noise: such dark gradients would band visibly in 8 bits. The plain background has none.
    col += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0 * (1.0 - vPlain);
    // Resting cubes that reach past the section dissolve towards its edge, where they would be cut off.
    // Only in alpha: blending multiplies the colour by it, and twice would make the fade abrupt.
    vec2 at = vClip.xy / vClip.z;
    float edge = (1.0 - abs(at.y)) * 0.5 * uWall.y;
    float alpha = vAlpha * mix(1.0, smoothstep(0.0, 1.0, edge / max(uEdgeFade, 0.001)), vTone.y);
    // A resting cube shows through the haze that uncovers the copy. Tiles of the wall have vTone.y at 0.
    float along = dot(at * 0.5 * uWall, vec2(-1.0)) / uHaze.x + uHaze.y;
    // The same curve as the gradient that masks the copy (about-scene.css).
    float shown = smoothstep(0.0, 1.0, (uHaze.z - along) / uHaze.w);
    alpha *= mix(1.0, shown, step(0.5, vTone.y));
    gl_FragColor = vec4(col * vAlpha, alpha);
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

/** Theme colours the shader needs, each read through a colour property of one hidden element. */
const THEME_TOKENS = [
  ['--mosaic-base', 'color'],
  ['--about-ground', 'background-color'],
  ['--mosaic-air', 'border-top-color'],
  ['--text-heading', 'border-right-color'],
  ['--mosaic-glint', 'border-bottom-color'],
  ['--accent-hover', 'border-left-color'],
  ['--accent', 'outline-color'],
  ['--portrait-light', 'column-rule-color'],
]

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
    // Nothing but the instances moves: setLayout updates the camera, so no frame has to.
    this.scene.matrixWorldAutoUpdate = false
    this.camera.matrixWorldAutoUpdate = false
    this.geometry = buildRoundedCube()

    this.uniforms = {
      uBase: { value: new Vector3() },
      uGround: { value: new Vector3() },
      uAir: { value: new Vector3() },
      uWall: { value: new Vector2(1, 1) },
      uLightArea: { value: new Vector4(0, 0, 1, 1) },
      uLight: { value: new Vector3() },
      uHead: { value: new Vector3() },
      uSeam: { value: new Vector3() },
      uAccent: { value: new Vector3(1, 1, 1) },
      uGraphite: { value: new Vector3(1, 1, 1) },
      uPale: { value: new Vector3(1, 1, 1) },
      uKeyDir: { value: new Vector3(...KEY_DIRECTION).normalize() },
      uPortrait: { value: null },
      uRect: { value: new Vector4() },
      uHasPortrait: { value: 0 },
      uFeather: { value: FEATHER_START },
      uEdgeFade: { value: 0 },
      uSize: { value: 1 },
      uLand: { value: BACK },
      uWave: { value: new Vector4(1, 0, 1, 1) },
      uPlainGrow: { value: 1 },
      uHaze: { value: new Vector4(1, 0, 0, 1) },
    }
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
    })

    this.mesh = /** @type {InstancedMesh | null} */ (null)
    this.texture = /** @type {Texture | null} */ (null)
    this.textureSrc = ''
    this.cubeAlphaAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeSealAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeToneAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubePortraitAttr = /** @type {InstancedBufferAttribute | null} */ (null)
    this.cubeCenterAttr = /** @type {InstancedBufferAttribute | null} */ (null)

    this.visible = true
    this.dirty = true
    /** Whether the shader is compiled. Drawing earlier would freeze the page until it is. */
    this.compiled = false
    this._compileRaf = 0
    this.isCanvasClear = true
    this.disposed = false
    this.matrixDirty = false
    this.cubeAlphaDirty = false
    this.cubeSealDirty = false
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

    /** Wall cell -> instance. Resting cubes come first so dissolving tiles blend over them. */
    this.instanceOf = new Int32Array(0)
    this.center = new Float32Array(0)
    this.centerX = new Float32Array(0)
    this.centerY = new Float32Array(0)
    this.alpha = new Float32Array(0)
    this.rawAlpha = new Float32Array(0)
    this.sealAmount = new Float32Array(0)
    this.holdPortrait = new Uint8Array(0)
    this.tone = new Float32Array(0)
    this.portraitFlag = new Float32Array(0)
    this.state = new Float32Array(0)
    /** Resting cubes, which are the first instances. */
    this.keptCount = 0
    this.sway = new CubeSway(0)
    this._swayRaf = 0
    this._swayTime = 0
    /** Room for resting cubes to shift, in edges; negative when they could touch. Null: not measured. */
    this._swayRoom = /** @type {number | null} */ (null)

    this._euler = new Euler(0, 0, 0, 'ZXY')
    this._quat = new Quaternion()
    this._restEuler = new Euler(0, 0, 0, 'YXZ')
    this._restQuat = new Quaternion()
    this._swayQuat = new Quaternion()
    this._stillQuat = new Quaternion()
    this._pos = new Vector3()
    this._scale = new Vector3(1, 1, 1)
    this._mat = new Matrix4()
    this._colorScratch = { ctx: /** @type {CanvasRenderingContext2D | null} */ (null) }
    this._probe = /** @type {HTMLSpanElement | null} */ (null)
    this._tBase = new Vector3()
    this._tGround = new Vector3()
    this._tAir = new Vector3()
    this._tHeading = new Vector3()
    this._tGlint = new Vector3()
    this._tAccent = new Vector3()
    this._tTint = new Vector3()
    this._tLight = new Vector3()
    this._tWhite = new Vector3(1, 1, 1)
    /** In the order of THEME_TOKENS. */
    this._themeColors = [this._tBase, this._tGround, this._tAir, this._tHeading, this._tGlint, this._tAccent, this._tTint, this._tLight]
    this._themeValues = /** @type {string[]} */ ([])
    this._tMixA = new Vector3()
    this._tMixB = new Vector3()

    this.coarseMedia = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(pointer: coarse)')
      : null

    this.onLost = (/** @type {Event} */ event) => event.preventDefault()
    this.onRestored = () => {
      this.isCanvasClear = false
      this.matrixDirty = true
      this.cubeAlphaDirty = true
      this.cubeSealDirty = true
      this.cubeToneDirty = true
      if (this.cubeCenterAttr) this.cubeCenterAttr.needsUpdate = true
      if (this.cubePortraitAttr) this.cubePortraitAttr.needsUpdate = true
      if (this.texture) this.texture.needsUpdate = true
      this.refreshTheme()
      this.compile()
    }
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)

    const root = document.documentElement
    this.lastTheme = root.getAttribute('data-theme') ?? ''
    this.lastThemeTransitioning = root.classList.contains('theme-transitioning')
    this._themeRaf = 0
    this.themeStale = false

    // Follows the root colour transition, one read per frame, and stops with it. Off screen it only
    // notes that the colours are old; setVisible catches up.
    const tickTheme = () => {
      this._themeRaf = 0
      if (this.disposed) return
      if (!this.visible) {
        this.themeStale = true
        return
      }
      if (this.refreshTheme()) this.render()
      if (root.getAnimations().some((animation) => animation.playState === 'running')) {
        this._themeRaf = window.requestAnimationFrame(tickTheme)
      }
    }
    this.syncTheme = () => {
      this.themeStale = false
      if (!this._themeRaf) this._themeRaf = window.requestAnimationFrame(tickTheme)
    }

    this.themeObserver = new MutationObserver(() => {
      const nextTheme = root.getAttribute('data-theme') ?? ''
      const nextTransitioning = root.classList.contains('theme-transitioning')
      if (nextTheme === this.lastTheme && nextTransitioning === this.lastThemeTransitioning) return
      this.lastTheme = nextTheme
      this.lastThemeTransitioning = nextTransitioning
      this.syncTheme()
    })
    this.themeObserver.observe(root, {
      attributes: true, attributeFilter: ['class', 'data-theme'],
    })
    // Moves the touched cubes and stops as soon as all of them are still.
    this.tickSway = (/** @type {number} */ now) => {
      this._swayRaf = 0
      if (this.disposed) return
      if (!this.visible) {
        this.stopSway()
        return
      }
      const seconds = Math.max(0, now - this._swayTime) / 1000
      this._swayTime = now
      const { active } = this.sway
      // The reveal voids the room as it moves cubes. Without a new one, pushed cubes would snap back.
      this._swayRoom ??= this.measureSwayRoom()
      const maxShift = Math.min(MAX_SHIFT, Math.max(0, this._swayRoom))
      let moving = false
      for (let index = 0; index < this.keptCount; index += 1) {
        if (!active[index]) continue
        this.sway.step(index, seconds, maxShift)
        this.writePose(index)
        if (active[index]) moving = true
      }
      this.render()
      if (moving) this._swayRaf = window.requestAnimationFrame(this.tickSway)
    }

    // Also watch the initial-mount transition from :root defaults to DEFAULT_THEME / saved theme.
    this.refreshTheme()
    this.syncTheme()
  }

  /** @returns {boolean} true if any color uniform changed */
  refreshTheme() {
    // One element carries all the colours, so reading them takes a single style pass.
    if (!this._probe) {
      this._probe = document.createElement('span')
      this._probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;transition:none!important;${
        THEME_TOKENS.map(([token, property]) => `${property}:var(${token})`).join(';')}`
      this.themeRoot.appendChild(this._probe)
    }
    const style = getComputedStyle(this._probe)
    let read = false
    for (let i = 0; i < THEME_TOKENS.length; i += 1) {
      const value = style.getPropertyValue(THEME_TOKENS[i][1])
      if (value === this._themeValues[i]) continue
      this._themeValues[i] = value
      parseColorInto(value, this._themeColors[i], this._colorScratch)
      read = true
    }
    if (!read) return false

    let changed = false
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.03)
    changed = assignVec3(this.uniforms.uHead.value, this._tMixA) || changed
    changed = assignVec3(this.uniforms.uBase.value, this._tBase) || changed
    changed = assignVec3(this.uniforms.uGround.value, this._tGround) || changed
    changed = assignVec3(this.uniforms.uAir.value, this._tAir) || changed
    changed = assignVec3(this.uniforms.uLight.value, this._tLight) || changed

    // Seams of the closed wall.
    this._tMixA.copy(this._tBase).lerp(this._tHeading, 0.062).lerp(this._tGlint, 0.036).lerp(this._tAccent, 0.04)
    changed = assignVec3(this.uniforms.uSeam.value, this._tMixA) || changed

    this._tMixA.copy(this._tTint).divideScalar(Math.max(this._tTint.x, this._tTint.y, this._tTint.z, 0.001))
    const lowest = Math.min(this._tMixA.x, this._tMixA.y, this._tMixA.z)
    if (lowest < TINT_FLOOR) this._tMixA.lerp(this._tWhite, 1 - (1 - TINT_FLOOR) / (1 - lowest))
    // The three gradings of the reflected light in obsidian().
    this._tMixA.set(this._tMixA.x ** 2.6, this._tMixA.y ** 2.6, this._tMixA.z ** 2.6)
    const luminance = this._tMixA.x * 0.2126 + this._tMixA.y * 0.7152 + this._tMixA.z * 0.0722
    if (luminance > TINT_LUMINANCE) this._tMixA.multiplyScalar(TINT_LUMINANCE / luminance)
    changed = assignVec3(this.uniforms.uAccent.value, this._tMixA) || changed
    this._tMixB.copy(this._tWhite).lerp(this._tMixA, 0.55)
    changed = assignVec3(this.uniforms.uGraphite.value, this._tMixB) || changed
    this._tMixB.copy(this._tWhite).lerp(this._tMixA, 0.5)
    changed = assignVec3(this.uniforms.uPale.value, this._tMixB) || changed

    if (changed) this.dirty = true
    return changed
  }

  /**
   * @param {{ columns: number, rows: number, size: number, pitch: number, left?: number, top: number, width: number, height: number, gap: number, desktop?: boolean, light: { x: number, y: number, rx: number, ry: number } }} layout
   */
  setLayout(layout) {
    const { columns, rows, size, width, height, gap, light, desktop = true } = layout
    this.layout = layout
    this.size = size
    this.gap = gap

    const isTouchOrMobile = !desktop || Boolean(this.coarseMedia?.matches)
    const dpr = Math.min(window.devicePixelRatio || 1, isTouchOrMobile ? MAX_TOUCH_DPR : MAX_DESKTOP_DPR)
    const dprChanged = dpr !== this.dpr
    if (dprChanged) {
      this.dpr = dpr
      this.renderer.setPixelRatio(dpr)
    }
    if (width !== this.width || height !== this.height || dprChanged || !this.mesh) {
      this.width = width
      this.height = height
      // Exactly the section: it clips whatever reaches past its edges.
      this.renderer.setSize(width, height, false)
      this.isCanvasClear = true
    }

    // Strict head-on camera centered on the wall: z = 0 maps 1:1 to CSS pixels.
    const d = cameraDistance(height)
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
      (height - cameraY) * near / d, (0 - cameraY) * near / d,
      near, far,
    )
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    // By hand: with automatic updates off, updateMatrixWorld does nothing even when forced.
    camera.updateMatrix()
    camera.matrixWorld.copy(camera.matrix)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()

    this.uniforms.uSize.value = size
    this.uniforms.uLand.value = BACK
    this.uniforms.uPlainGrow.value = (size + gap + PLAIN_OVERLAP) / size
    this.uniforms.uWall.value.set(width, height)
    this.uniforms.uLightArea.value.set(light.x, light.y, light.rx, light.ry)

    const count = columns * rows
    const reuseBuffers = count === this.count && Boolean(this.mesh)
    if (!reuseBuffers) {
      if (this.mesh) {
        this.scene.remove(this.mesh)
        this.mesh.dispose()
        this.mesh = null
      }

      this.count = count
      this.instanceOf = Int32Array.from({ length: count }, (_, index) => index)
      this.center = new Float32Array(count * 2)
      this.centerX = new Float32Array(count)
      this.centerY = new Float32Array(count)
      this.alpha = new Float32Array(count).fill(1)
      this.rawAlpha = new Float32Array(count).fill(1)
      this.sealAmount = new Float32Array(count)
      this.holdPortrait = new Uint8Array(count)
      this.tone = new Float32Array(count * 2)
      for (let i = 0; i < count; i += 1) this.tone[i * 2] = 1
      this.portraitFlag = new Float32Array(count)
      this.state = new Float32Array(count * STATE_STRIDE).fill(Number.NaN)

      const mesh = new InstancedMesh(this.geometry, this.material, count)
      mesh.frustumCulled = false

      this.cubeCenterAttr = new InstancedBufferAttribute(this.center, 2)
      this.cubeAlphaAttr = new InstancedBufferAttribute(this.alpha, 1)
      this.cubeSealAttr = new InstancedBufferAttribute(this.sealAmount, 1)
      this.cubeToneAttr = new InstancedBufferAttribute(this.tone, 2)
      this.cubePortraitAttr = new InstancedBufferAttribute(this.portraitFlag, 1)

      mesh.geometry.setAttribute('aCenter', this.cubeCenterAttr)
      mesh.geometry.setAttribute('aAlpha', this.cubeAlphaAttr)
      mesh.geometry.setAttribute('aSeal', this.cubeSealAttr)
      mesh.geometry.setAttribute('aTone', this.cubeToneAttr)
      mesh.geometry.setAttribute('aPortrait', this.cubePortraitAttr)

      this.mesh = mesh
      this.scene.add(mesh)
      if (!this.compiled) this.compile()
    } else {
      this.alpha.fill(1)
      this.rawAlpha.fill(1)
      this.sealAmount.fill(0)
      this.holdPortrait.fill(0)
      for (let i = 0; i < count; i += 1) {
        this.tone[i * 2] = 1
        this.tone[i * 2 + 1] = 0
      }
      this.state.fill(Number.NaN)
      if (this.cubeAlphaAttr) this.cubeAlphaAttr.needsUpdate = true
      if (this.cubeSealAttr) this.cubeSealAttr.needsUpdate = true
      if (this.cubeToneAttr) this.cubeToneAttr.needsUpdate = true
    }

    this.keptCount = 0
    this.placeCells()

    this.visibleCubeCount = count
    this.applyPortraitFlags()
    for (let cell = 0; cell < count; cell += 1) this.closeCube(cell)
    this.dirty = true
  }

  /** Write each cell's centre to the instance that draws it. */
  placeCells() {
    const { columns, pitch, left = 0, top } = this.layout
    for (let cell = 0; cell < this.count; cell += 1) {
      const index = this.instanceOf[cell]
      const cx = left + (cell % columns) * pitch + this.size / 2
      const cy = top + Math.floor(cell / columns) * pitch + this.size / 2
      this.centerX[index] = cx
      this.centerY[index] = cy
      this.center[index * 2] = cx
      this.center[index * 2 + 1] = cy
    }
    if (this.cubeCenterAttr) this.cubeCenterAttr.needsUpdate = true
  }

  /**
   * Draw the kept cells before all others, and of those the earliest to open first: they are resting
   * behind the wall while later ones still dissolve in front of them, and those would cut a hole into them
   * if they were drawn before. The caller must rewrite every cube afterwards.
   * @param {Uint8Array} keep one flag per wall cell
   */
  setDrawFirst(keep) {
    if (!this.mesh || keep.length !== this.count) return
    const { columns } = this.layout
    const kept = Array.from(keep.keys()).filter((cell) => keep[cell])
    kept.sort((a, b) => cellStep(a, columns) - cellStep(b, columns))
    let next = 0
    for (const cell of kept) this.instanceOf[cell] = next++
    for (let cell = 0; cell < this.count; cell += 1) if (!keep[cell]) this.instanceOf[cell] = next++
    this.keptCount = kept.length
    this.sway = new CubeSway(this.keptCount)
    this._swayRoom = null
    this.placeCells()
    this.holdPortrait.fill(0)
    this.state.fill(Number.NaN)
    this.applyPortraitFlags()
  }

  /** Flat closed tile, flush with the wall plane. @param {number} cell */
  closeCube(cell) {
    this.setCube(cell, 0, 0, 1, 0, 0, 0, 0, 1, 0, false, 0, 0, 0, 1, 0, 0, CLOSED_DEPTH)
  }

  /** Flat turned tile: a sealed piece of the portrait, or gone elsewhere. @param {number} cell */
  landCube(cell) {
    this.setCube(cell, END_YAW, 0, 0, 0, 0, 0, 0, 1, 0, true, 1, 0, 0, 1, 0, 0, CLOSED_DEPTH)
  }

  /**
   * @param {HTMLImageElement | null} image
   * @param {{ x: number, y: number, width: number, height: number } | null} rect
   */
  setPortrait(image, rect) {
    this.portrait = image && rect ? rect : null
    if (image && rect) {
      if (this.texture?.image !== image || this.textureSrc !== image.currentSrc) {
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
        this.textureSrc = image.currentSrc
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
      // Resting cubes never land on the portrait, and the cursor can turn their backs to the viewer.
      this.portraitFlag[index] = index >= this.keptCount && rect &&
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

  /** @param {number} length of the fade of resting cubes at the top and bottom edge, in CSS pixels; 0 for none */
  setEdgeFade(length) {
    if (this.uniforms.uEdgeFade.value === length) return
    this.uniforms.uEdgeFade.value = length
    this.dirty = true
  }

  /**
   * Where the wave is, which decides what tiles still look like the plain background.
   *
   * @param {number} front wave step that starts to turn now, 0 before the first one
   */
  setWave(front) {
    const { columns, rows, left, top, pitch } = this.layout
    // Nothing changes any more once the last tile turns.
    const at = Math.min(front, columns + rows - 2)
    const start = Math.min(1, Math.max(0, at / OUTLINE_START))
    const lead = OUTLINE_LEAD * Math.min(1, Math.max(0.01, at / OUTLINE_GROWTH))
    const offset = columns - 1 + (left - top) / pitch - at
    const hidden = 1 - start * start * (3 - 2 * start)
    const wave = this.uniforms.uWave.value
    if (wave.x === pitch && wave.y === offset && wave.z === lead && wave.w === hidden) return
    wave.set(pitch, offset, lead, hidden)
    this.dirty = true
  }

  /**
   * Where the haze over the resting cubes is, in wave steps along its diagonal, as for the copy.
   *
   * @param {number} front where they start to show
   * @param {number} feather how far behind it they are fully visible
   */
  setHaze(front, feather) {
    const { columns, left, top, pitch } = this.layout
    const haze = this.uniforms.uHaze.value
    // Step number at the centre of the section, from where the shader measures.
    const middle = ((this.height / 2 - top) - (this.width / 2 - left)) / pitch + columns - 1
    if (haze.x === pitch && haze.y === middle && haze.z === front && haze.w === feather) return
    haze.set(pitch, middle, front, feather)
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
        array[o + 10] = -size * CLOSED_DEPTH
        array[o + 12] = this.centerX[index]
        array[o + 13] = this.height - this.centerY[index]
        array[o + 14] = -size * CLOSED_DEPTH / 2
        array[o + 15] = 1
        this.matrixDirty = true
      }
    }
    this.dirty = true
  }

  /**
   * Place one 1:1:1 cube with zero per-frame allocations.
   *
   * @param {number} cell @param {number} yaw @param {number} lift
   * @param {number} alpha cube opacity
   * @param {number} [pitch] @param {number} [roll]
   * @param {number} [tiltY] @param {number} [tiltX] @param {number} [tone]
   * @param {number} [rest] @param {boolean} [holdPortrait] @param {number} [seal]
   * @param {number} [offsetX] @param {number} [offsetY] @param {number} [scaleMul]
   * @param {number} [shearX] @param {number} [shearY] world x/y shift per unit of depth
   * @param {number} [depth] thickness as a share of the edge; the unlifted front face stays at z = 0
   */
  setCube(cell, yaw, lift, alpha, pitch = 0, roll = 0, tiltY = 0, tiltX = 0, tone = 1, rest = 0, holdPortrait = false, seal = 0, offsetX = 0, offsetY = 0, scaleMul = 1, shearX = 0, shearY = 0, depth = CLOSED_DEPTH) {
    if (!this.mesh) return
    const index = this.instanceOf[cell]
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
      state[sIdx + 12] === shearX &&
      state[sIdx + 13] === shearY &&
      state[sIdx + 14] === depth &&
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
    state[sIdx + 12] = shearX
    state[sIdx + 13] = shearY
    state[sIdx + 14] = depth

    if (this.sealAmount[index] !== effectiveSeal) {
      this.sealAmount[index] = effectiveSeal
      this.cubeSealDirty = true
    }

    if (this.tone[index * 2] !== tone || this.tone[index * 2 + 1] !== rest) {
      this.tone[index * 2] = tone
      this.tone[index * 2 + 1] = rest
      this.cubeToneDirty = true
    }

    if (index < this.keptCount) this._swayRoom = null
    this.writePose(index)
  }

  /** Write one instance matrix from its cached pose and its motion under the cursor. @param {number} index */
  writePose(index) {
    if (!this.mesh) return
    const { state } = this
    const s = index * STATE_STRIDE
    const yaw = state[s]
    const lift = state[s + 1]
    const pitch = state[s + 2]
    const roll = state[s + 3]
    const tiltY = state[s + 4]
    const tiltX = state[s + 5]
    const rest = state[s + 7]
    const offsetX = state[s + 9]
    const offsetY = state[s + 10]
    const scaleMul = state[s + 11]
    const shearX = state[s + 12]
    const shearY = state[s + 13]
    const depth = state[s + 14]

    const array = /** @type {Float32Array} */ (this.mesh.instanceMatrix.array)
    const o = index * 16
    const tilted = tiltY !== 0 || tiltX !== 0
    // Fades out under the haze, so the cube is at rest again before it becomes a tile.
    const sway = index < this.keptCount && this.sway.active[index] ? Math.max(0, (rest - SWAY_FROM) / (1 - SWAY_FROM)) : 0
    if (this.alpha[index] <= 0.004) {
      array.fill(0, o, o + 16)
      array[o + 15] = 1
    } else {
      const size = this.size
      const scaleXY = size + (this.gap + 0.6) * this.sealAmount[index]
      let cx = this.centerX[index] + offsetX
      let cy = this.height - (this.centerY[index] + offsetY)
      const cz = lift - size * depth / 2

      if (!sway && !tilted && pitch === 0 && roll === 0 && offsetX === 0 && offsetY === 0 && scaleMul === 1 && (yaw === 0 || yaw === END_YAW)) {
        const sx = yaw === 0 ? scaleXY : -scaleXY
        const sz = (yaw === 0 ? size : -size) * depth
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
        if (sway) {
          const { data } = this.sway
          const m = index * SWAY_STRIDE
          this._swayQuat.set(data[m], data[m + 1], data[m + 2], data[m + 3])
          if (sway < 1) this._swayQuat.slerp(this._stillQuat, 1 - sway)
          this._quat.premultiply(this._swayQuat)
          cx += data[m + 7] * size * scaleMul * sway
          cy += data[m + 8] * size * scaleMul * sway
        }
        this._pos.set(cx, cy, cz)
        this._scale.set(scaleXY * scaleMul, scaleXY * scaleMul, size * scaleMul * depth)
        this._mat.compose(this._pos, this._quat, this._scale)
        this._mat.toArray(array, o)
        if (shearX !== 0 || shearY !== 0) {
          for (let column = o; column < o + 12; column += 4) {
            array[column] += shearX * array[column + 2]
            array[column + 1] += shearY * array[column + 2]
          }
        }
      }
    }

    this.matrixDirty = true
    this.dirty = true
  }

  /**
   * Smallest shift that could make two resting cubes touch, shared between them, in edges. Each cube
   * counts as the ball around it, so within this room any turn is free of collisions.
   */
  measureSwayRoom() {
    const { state, size } = this
    let room = Infinity
    for (let a = 0; a < this.keptCount; a += 1) {
      const i = a * STATE_STRIDE
      for (let b = a + 1; b < this.keptCount; b += 1) {
        const j = b * STATE_STRIDE
        if (!(state[i + 7] > SWAY_FROM && state[j + 7] > SWAY_FROM)) continue
        const distance = Math.hypot(
          this.centerX[a] + state[i + 9] - this.centerX[b] - state[j + 9],
          this.centerY[a] + state[i + 10] - this.centerY[b] - state[j + 10],
          state[i + 1] - state[j + 1],
        )
        const edge = size * Math.max(state[i + 11], state[j + 11])
        // The perspective shear stretches a ball by up to its length.
        const stretch = 1 + Math.max(Math.hypot(state[i + 12], state[i + 13]), Math.hypot(state[j + 12], state[j + 13])) / 2
        room = Math.min(room, (distance / edge - Math.sqrt(3) * stretch) / 2)
      }
    }
    return room
  }

  /**
   * The cursor moved across the wall. Coordinates are in the section, in CSS pixels.
   *
   * @param {number} x @param {number} y where it is now
   * @param {number} dx @param {number} dy how far it moved
   * @param {number} seconds
   */
  strokeCubes(x, y, dx, dy, seconds) {
    if (!this.mesh || !this.visible || this.keptCount === 0) return
    const { state, width, height, size } = this
    const distance = cameraDistance(height)
    const pieces = Math.min(MAX_STROKE_PIECES, Math.max(1, Math.ceil(Math.hypot(dx, dy) / (size * STROKE_PIECE))))
    let touched = false
    for (let index = 0; index < this.keptCount; index += 1) {
      const s = index * STATE_STRIDE
      if (!(state[s + 7] > SWAY_FROM)) continue
      // Where the cube appears on the wall plane, and how large.
      const zoom = distance / (distance - state[s + 1] + size * state[s + 14] / 2)
      const edge = size * state[s + 11] * zoom
      const px = x - (width / 2 + (this.centerX[index] + state[s + 9] - width / 2) * zoom)
      const py = y - (height / 2 + (this.centerY[index] + state[s + 10] - height / 2) * zoom)
      for (let piece = 0; piece < pieces; piece += 1) {
        const back = (pieces - piece - 0.5) / pieces
        if (this.sway.stroke(
          index, (px - dx * back) / edge, -(py - dy * back) / edge,
          dx / pieces / edge, -dy / pieces / edge, seconds / pieces,
        )) touched = true
      }
    }
    if (!touched) return
    this._swayRoom ??= this.measureSwayRoom()
    if (this._swayRoom < 0) {
      this.stopSway()
      return
    }
    if (!this._swayRaf) {
      this._swayTime = performance.now()
      this._swayRaf = window.requestAnimationFrame(this.tickSway)
    }
  }

  /** Put every cube the cursor moved back to rest at once. */
  stopSway() {
    window.cancelAnimationFrame(this._swayRaf)
    this._swayRaf = 0
    for (let index = 0; index < this.keptCount; index += 1) {
      if (!this.sway.active[index]) continue
      this.sway.active[index] = 0
      this.writePose(index)
    }
    this.sway.reset()
  }

  /** @param {boolean} visible */
  setVisible(visible) {
    if (this.visible === visible) return
    this.visible = visible
    if (!visible) this.stopSway()
    if (visible && this.themeStale) this.syncTheme()
    if (visible && this.dirty) this.render()
  }

  /** Compile the shader in the background, then draw. */
  compile() {
    this.compiled = false
    window.cancelAnimationFrame(this._compileRaf)
    this.renderer.compile(this.scene, this.camera)
    const check = () => {
      this._compileRaf = 0
      if (this.disposed) return
      // Without the parallel compile extension, programs count as ready at once.
      if (!this.renderer.info.programs?.every((program) => /** @type {any} */ (program).isReady())) {
        this._compileRaf = window.requestAnimationFrame(check)
        return
      }
      this.compiled = true
      this.render(true)
    }
    check()
  }

  /** Draw strictly on demand when dirty and visible. @param {boolean} [force] */
  render(force = false) {
    if (this.disposed || !this.mesh) return
    if (force) this.dirty = true
    if (!this.dirty || !this.visible || !this.compiled) return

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
    if (this.cubeToneDirty && this.cubeToneAttr) {
      this.cubeToneAttr.needsUpdate = true
      this.cubeToneDirty = false
    }

    // Resting cubes come first, so once the wall has dissolved only those are submitted.
    let drawn = this.count
    while (drawn > 0 && this.alpha[drawn - 1] <= 0.004) drawn -= 1
    this.mesh.count = drawn

    this.renderer.clear()
    this.renderer.render(this.scene, this.camera)
    this.isCanvasClear = false
  }

  dispose() {
    this.disposed = true
    window.cancelAnimationFrame(this._compileRaf)
    this._compileRaf = 0
    window.cancelAnimationFrame(this._themeRaf)
    this._themeRaf = 0
    window.cancelAnimationFrame(this._swayRaf)
    this._swayRaf = 0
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
    this.cubeToneAttr = null
    this.cubePortraitAttr = null
    this.cubeCenterAttr = null
    this.geometry.dispose()
    this.material.dispose()
    this.uniforms.uPortrait.value = null
    this.texture?.dispose()
    this.texture = null
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
