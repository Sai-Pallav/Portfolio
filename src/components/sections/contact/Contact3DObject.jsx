import { useRef, useMemo, useEffect, useLayoutEffect, useState, useCallback, useSyncExternalStore, memo } from 'react'
import { Canvas, useFrame, extend, useThree, useStore } from '@react-three/fiber'
import { shaderMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { motion } from 'framer-motion'
import { personal } from '@/data/personal'
import SocialIcon from '@/components/ui/SocialIcon'
import { useThemeContext } from '@/context/ThemeContext'

function subscribeDocumentVisibility(callback) {
  if (typeof document === 'undefined') return () => { }
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getDocumentHidden() {
  return typeof document !== 'undefined' ? document.hidden : false
}

function subscribeReducedMotion(callback) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => { }
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function getReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

function getServerSnapshotFalse() {
  return false
}

function useDocumentHidden() {
  return useSyncExternalStore(
    subscribeDocumentVisibility,
    getDocumentHidden,
    getServerSnapshotFalse
  )
}

function useReactiveReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getServerSnapshotFalse
  )
}

// --- Theme Palettes for all portfolio themes ---
const THEME_PALETTES = {
  'obsidian': {
    primary: '#2563eb',
    secondary: '#6366f1',
    hover: '#3b82f6',
  },
  'midnight-violet': {
    primary: '#a78bfa',
    secondary: '#9f7aea',
    hover: '#c4b5fd',
  },
  'emerald-noir': {
    primary: '#10b981',
    secondary: '#14b8a6',
    hover: '#34d399',
  },
  'graphite': {
    primary: '#9ca3af',
    secondary: '#6b7280',
    hover: '#d1d5db',
  },
  'nordic-frost': {
    primary: '#3b82f6',
    secondary: '#6366f1',
    hover: '#60a5fa',
  },
  'electric-blue': {
    primary: '#00e5ff',
    secondary: '#0077ff',
    hover: '#38bdf8',
  },
  'professional': {
    primary: '#2563eb',
    secondary: '#6366f1',
    hover: '#3b82f6',
  },
}

const getInitialThemeKey = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('portfolio-theme')
      if (saved && THEME_PALETTES[saved]) return saved
      const docTheme = document.documentElement.getAttribute('data-theme')
      if (docTheme && THEME_PALETTES[docTheme]) return docTheme
    } catch {
      // ignore
    }
  }
  return 'obsidian'
}

const initialPalette = THEME_PALETTES[getInitialThemeKey()] || THEME_PALETTES['obsidian']

// --- Universal Perceptual Luminance Normalization Helper ---
// Computes ITU-R BT.709 relative luminance and applies a continuous photometric
// power curve to achieve consistent perceived brightness across all hues without hardcoding.
const computeThemeLuminanceComp = (hex) => {
  try {
    const col = new THREE.Color(hex)
    const lum = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b
    return Math.pow(0.38 / Math.max(0.15, Math.min(0.85, lum)), 0.35)
  } catch {
    return 1.0
  }
}

// --- CPU-Precomputed Optical Glass Ring Uniforms ---
const computeRingThemeUniforms = (primaryCol) => {
  const r = primaryCol.r
  const g = primaryCol.g
  const b = primaryCol.b

  // Standard Rec. 709 / CIE 1931 relative luminance (primaryCol is already linear-sRGB):
  const colorLum = r * 0.2126 + g * 0.7152 + b * 0.0722
  const clampedLum = Math.min(0.85, Math.max(0.15, colorLum))
  const lumComp = Math.pow(0.38 / clampedLum, 0.35)

  // Chromatic saturation of active theme color:
  const maxC = Math.max(r, g, b)
  const minC = Math.min(r, g, b)
  const colorSat = maxC > 0.001 ? Math.min(1.0, Math.max(0.0, (maxC - minC) / maxC)) : 0.0

  // Dielectric glass exhibits a neutral white specular core (matches GLSL vec3(0.98, 0.99, 1.00)):
  const wR = 0.98
  const wG = 0.99
  const wB = 1.00

  const sheenAccentWeight = 0.22 + (0.45 - 0.22) * colorSat
  const sheenR = wR + (r - wR) * sheenAccentWeight
  const sheenG = wG + (g - wG) * sheenAccentWeight
  const sheenB = wB + (b - wB) * sheenAccentWeight

  const uKeySpecColor = new THREE.Vector3(
    sheenR + (wR - sheenR) * 0.70,
    sheenG + (wG - sheenG) * 0.70,
    sheenB + (wB - sheenB) * 0.70
  )
  const uFillSpecColor = new THREE.Vector3(sheenR, sheenG, sheenB)

  const edgeAccentWeight = 0.25 + (0.50 - 0.25) * colorSat
  const uEdgeTint = new THREE.Vector3(
    wR + (r - wR) * edgeAccentWeight,
    wG + (g - wG) * edgeAccentWeight,
    wB + (b - wB) * edgeAccentWeight
  )

  const bodyWhiteWeight = 0.25 + (0.40 - 0.25) * colorSat
  const uGlassBodyTint = new THREE.Vector3(
    r + (wR - r) * bodyWhiteWeight,
    g + (wG - g) * bodyWhiteWeight,
    b + (wB - b) * bodyWhiteWeight
  )

  return {
    uKeySpecColor,
    uFillSpecColor,
    uEdgeTint,
    uGlassBodyTint,
    uLumComp: lumComp,
  }
}

const initialRingThemeUniforms = computeRingThemeUniforms(new THREE.Color(initialPalette.primary))

// --- Global Theme Ref for Imperative Material Updates (No React Re-renders) ---
const initialThemeKey = getInitialThemeKey()
const globalTheme = {
  key: initialThemeKey,
  primary: initialPalette.primary,
  secondary: initialPalette.secondary,
  hover: initialPalette.hover,
  lumComp: computeThemeLuminanceComp(initialPalette.primary),
  version: 0,
}

const themeListeners = new Set()

function subscribeGlobalTheme(listener) {
  themeListeners.add(listener)
  return () => themeListeners.delete(listener)
}

function notifyGlobalTheme() {
  themeListeners.forEach((listener) => listener())
}

function applyThemeColors(themeKey) {
  const palette = THEME_PALETTES[themeKey]
  if (palette) {
    if (
      globalTheme.key !== themeKey ||
      globalTheme.primary !== palette.primary ||
      globalTheme.secondary !== palette.secondary ||
      globalTheme.hover !== palette.hover
    ) {
      globalTheme.key = themeKey
      globalTheme.primary = palette.primary
      globalTheme.secondary = palette.secondary
      globalTheme.hover = palette.hover
      globalTheme.lumComp = computeThemeLuminanceComp(palette.primary)
      globalTheme.version += 1
      notifyGlobalTheme()
    }
    return
  }

  // Fallback to DOM styles for unknown custom themes
  if (typeof document !== 'undefined') {
    try {
      const styles = getComputedStyle(document.documentElement)
      const accent = styles.getPropertyValue('--accent').trim()
      const secondary = styles.getPropertyValue('--accent-secondary').trim() || styles.getPropertyValue('--accent-hover').trim() || accent
      const hover = styles.getPropertyValue('--accent-hover').trim() || accent
      if (accent && (globalTheme.key !== themeKey || accent !== globalTheme.primary || secondary !== globalTheme.secondary || hover !== globalTheme.hover)) {
        globalTheme.key = themeKey
        globalTheme.primary = accent
        globalTheme.secondary = secondary
        globalTheme.hover = hover
        globalTheme.lumComp = computeThemeLuminanceComp(accent)
        globalTheme.version += 1
        notifyGlobalTheme()
      }
    } catch {
      // ignore
    }
  }
}

// Disable unused R3F 3D mesh raycasting/pointer listeners (interactive icons are DOM overlays)
const NOOP_EVENTS = () => ({
  enabled: false,
  priority: 0,
  connect() { },
  disconnect() { },
  handlers: {},
})

// Scene constants
const SCENE_CONFIG = {
  camera: { position: [0, 0, 8], fov: 45 },
  globe: {
    radius: 2.0,
    glassRadius: 1.96,
    haloRadius: 2.08,
    innerRadius: 1.72,
    wireframeOpacity: 0.12,
    pointsOpacity: 0.50,
    glowIntensity: 0.75,
    glowPower: 4.8,
  },
  orbit: {
    radius: 2.45,
    tiltX: 0,
    tiltA: Math.PI / 4,
    tiltB: -Math.PI / 4,
  },
  depth: { cameraZ: 8 },
  proximity: { maxDistance: 220, minDistance: 40, minFactor: 0.05 },
  particles: { count: 30, minRadius: 2.4, spread: 2.0 },
}

// Three-tier hierarchical orbital system (TASK 15 configuration)


// Named constants for framerate-independent easing rates
const LERP = {
  orbitSpeed: 4.0,
  proximitySpeed: 3.5,
  hoverGlowIn: 8.0,
  hoverGlowOut: 4.8,
  bobOffset: 5.0,
}

// Simple pure seed-based LCG PRNG helper to keep render-phase calculations pure
const createPRNG = (seed) => {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

// Issue #5: Mathematically correct framerate-independent exponential decay
const lerpFI = (current, target, factor, delta) =>
  current + (target - current) * (1.0 - Math.exp(-factor * delta))

// Fresnel Atmospheric Glow
const FresnelGlowMaterial = shaderMaterial(
  {
    color: new THREE.Color('#2563eb'),
    glowPower: SCENE_CONFIG.globe.glowPower,
    glowIntensity: SCENE_CONFIG.globe.glowIntensity,
  },
  `varying vec3 vNormal; varying vec3 vViewPosition;
   void main() { 
     vNormal = normalize(normalMatrix * normal); 
     vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); 
     vViewPosition = -mvPosition.xyz; 
     gl_Position = projectionMatrix * mvPosition; 
   }`,
  `uniform vec3 color; 
   uniform float glowPower; 
   uniform float glowIntensity; 
   varying vec3 vNormal; 
   varying vec3 vViewPosition;
   void main() { 
     vec3 normal = normalize(vNormal); 
     vec3 viewDir = normalize(vViewPosition); 
     float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), glowPower); 
     vec3 keyDirection = normalize(vec3(0.60, 0.76, 0.18));
     float litArc = smoothstep(-0.70, 0.82, dot(normal, keyDirection));
     float intensity = fresnel * glowIntensity * mix(0.48, 1.17, litArc);
     gl_FragColor = vec4(color, intensity); 
   }`
)
extend({ FresnelGlowMaterial })

// Premium Glass-Like Orbital Ring Shader Material
// Architecture: TorusGeometry(R=2.45, r=0.0346, 16 radial, 128 tubular)
// - Has full per-vertex 3D surface normals (radially outward from tube center)
// - Has UVs: uv.x = along torus ring, uv.y = around tube cross-section (0..1)
// - Is a true mesh — supports physically-grounded view-dependent shading
//
// Root causes of previous "transparent wire" appearance:
// 1. edgeFade=smoothstep(0,0.08,NdotV) erased the glass RIMS (NdotV≈0 at tube sides)
//    — the tube side-edges are where Fresnel rim highlights define the glass rod shape
// 2. Flat body shading (color*baseLum) with no cross-section gradient → uniform wire look
// 3. Back-facing tube fragments (NdotV_raw<0) contributed noise with depthTest=false
// 4. uv.y (tube cross-section angle) was unused — no cylindrical graduation possible
//
// Correct glass rod appearance:
// A) Tube rim highlights: Fresnel rim at tube sides (NdotV→0) brightens the glass edges
// B) Body transparency gradient: tube center (NdotV=1) is most transparent; rim is denser
// C) Specular stripe: NdotH sweeps continuously around the torus as a light stripe
// D) Back-face discard: fragments where normal faces away from camera are culled
// E) Cross-section curvature shading: body darkens toward tube sides, brightens at center
const RingGlowMaterial = shaderMaterial(
  {
    uKeySpecColor: initialRingThemeUniforms.uKeySpecColor,
    uFillSpecColor: initialRingThemeUniforms.uFillSpecColor,
    uEdgeTint: initialRingThemeUniforms.uEdgeTint,
    uGlassBodyTint: initialRingThemeUniforms.uGlassBodyTint,
    uLumComp: initialRingThemeUniforms.uLumComp,
    passMode: 0.0, // 0.0 = Background pass (renderOrder 0), 1.0 = Foreground pass (renderOrder 6)
  },
  `varying vec3 vNormal;
   varying vec3 vTangent;
   varying vec3 vViewPosition;
   varying vec3 vRelativeViewPos;
   varying float vWorldScale;
   
   void main() { 
     vNormal = normalize(normalMatrix * normal);
     // Tangent vector along the orbital ring circumference in local space:
     // For TorusGeometry in the XY plane, the ring curve tangent is normalize(-y, x, 0)
     vec3 localTangent = normalize(vec3(-position.y, position.x, 0.0));
     // Tangents transform via modelViewMatrix (direct transformation, not inverse transpose):
     vTangent = normalize(mat3(modelViewMatrix) * localTangent);
     vWorldScale = length(modelMatrix[0].xyz);
     
     vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
     vViewPosition = -mvPosition.xyz;
     
     // Globe center in camera view space
     vec4 globeCenterView = viewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
     
     // Relative camera-space position (fragment relative to globe center along camera ray)
     vRelativeViewPos = vec3(
       mvPosition.x - globeCenterView.x,
       mvPosition.y - globeCenterView.y,
       mvPosition.z - globeCenterView.z
     );
     
     gl_Position = projectionMatrix * mvPosition; 
   }`,
  `uniform vec3 uKeySpecColor;
   uniform vec3 uFillSpecColor;
   uniform vec3 uEdgeTint;
   uniform vec3 uGlassBodyTint;
   uniform float uLumComp;
   uniform float passMode;
   
   varying vec3 vNormal; 
   varying vec3 vTangent;
   varying vec3 vViewPosition; 
   varying vec3 vRelativeViewPos;
   varying float vWorldScale;

   #define PI 3.14159265359
   
   void main() { 
     float s = max(vWorldScale, 0.001);
     float maxZ = 2.45 * s;
     float zRel = vRelativeViewPos.z;

     // =========================================================================
     // 0. EARLY EQUATORIAL TWO-PASS DEPTH PARTITION (LOCKED — DO NOT MODIFY)
     // =========================================================================
     // passMode == 0.0: Background pass (renderOrder 0, behind globe)
     // passMode == 1.0: Foreground pass (renderOrder 6, in front of globe)
     float transitionBand = 0.18 * maxZ;
     float frontWeight = smoothstep(-transitionBand, transitionBand, zRel);
     
     float passWeight = 1.0;
     if (passMode < 0.5) {
       passWeight = 1.0 - frontWeight;
       if (passWeight <= 0.001) {
         discard;
       }
     } else {
       passWeight = frontWeight;
       if (passWeight <= 0.001) {
         discard;
       }
     }

     vec3 normal = normalize(vNormal); 
     vec3 rawTangent = normalize(vTangent);
     // Gram-Schmidt orthogonalization guarantees tangent is strictly perpendicular to normal
     vec3 tangent = normalize(rawTangent - dot(rawTangent, normal) * normal);
     vec3 viewDir = normalize(vViewPosition);

     // --- Back-face tube cull with smooth antialiased edge feather ---
     // TorusGeometry has 3D outward normals. With depthTest=false, back-facing tube fragments
     // are softly culled to avoid double-layer rendering while preventing jagged edge noise.
     float NdotV_raw = dot(normal, viewDir);
     if (NdotV_raw < -0.06) discard;
     float edgeFeather = smoothstep(-0.06, 0.04, NdotV_raw);
     float NdotV = max(NdotV_raw, 0.0);
     
     float globeRadius = 2.0 * s;
     
     // Normalized camera-space depth along viewing line of sight:
     // +1.0 = front apex (closest to camera, passing in front of globe)
     //  0.0 = center plane / equatorial limbs
     // -1.0 = back apex (farthest from camera, passing behind globe)
     float normZ = clamp(zRel / maxZ, -1.0, 1.0);
     
     // Continuous depth factor: 0.0 at maximum back, 0.5 at equator, 1.0 at maximum front
     float depthFactor = clamp((normZ + 1.0) * 0.5, 0.0, 1.0);
     
     // 2D distance from camera ray through globe center (in camera projection plane)
     float dist2D = length(vRelativeViewPos.xy);
     float normDist = dist2D / globeRadius;
     
     // Spherical absorption factor: accounts for light passing through translucent globe body
     // Engages smoothly when segment is behind the globe (zRel < 0) and inside its projected silhouette (normDist < 1.0)
     float behindFactor = smoothstep(0.0, -0.30 * maxZ, zRel);
     float insideSilhouette = 1.0 - smoothstep(0.65, 1.0, normDist);
     float globeOcclusion = behindFactor * insideSilhouette;

     // =========================================================================
     // CALIBRATED DEPTH & OPACITY BASE (LOCKED — DO NOT MODIFY)
     // =========================================================================
     // Base Luminance:
     // Foreground apex: 1.12
     // Background outside silhouette: 0.65
     // Background behind globe: 0.52
     float baseLum = mix(0.65, 1.12, smoothstep(0.10, 0.90, depthFactor));
     baseLum = mix(baseLum, 0.52, globeOcclusion * 0.55);

     // Base Opacity:
     // Foreground: 0.78  |  Background outside: 0.44  |  Background behind globe: 0.36
     float baseOpacity = mix(0.44, 0.78, smoothstep(0.10, 0.90, depthFactor));
     baseOpacity = mix(baseOpacity, 0.36, globeOcclusion * 0.45);

     // =========================================================================
     // 1. SILKY-SMOOTH CURVATURE-FOLLOWING SPECULAR REFLECTION
     // =========================================================================
     // Primary key directional light vector at [5, 4, 4] in view space:
     vec3 keyLight = normalize(vec3(0.662, 0.530, 0.530));
     vec3 halfVec1 = normalize(keyLight + viewDir);

     // Cylindrical reflection alignment along orbital ring curve:
     // The specular highlight tracks the curve where H_dot_T approaches 0.
     float H1_dot_T = dot(tangent, halfVec1);
     vec3 H1_perp = halfVec1 - H1_dot_T * tangent;
     vec3 H1_perp_norm = H1_perp / max(length(H1_perp), 0.001);

     // Cross-sectional crest alignment:
     // Calibrated for a polished, silky-smooth optical glass surface without harsh banding:
     float crossSpec1 = max(dot(normal, H1_perp_norm), 0.0);
     float specCore1  = pow(crossSpec1, 14.0); // smooth, polished optical specular core
     float specSheen1 = pow(crossSpec1, 4.0);  // gentle dielectric gloss
     float crossProfile1 = specCore1 * 0.65 + specSheen1 * 0.35;

     // Continuous smooth ribbon envelope along the ring path:
     float longArc1 = exp(-H1_dot_T * H1_dot_T * 3.0);

     // Directional gating: silky smooth terminator falloff
     float lightGate1 = smoothstep(-0.08, 0.30, dot(normal, keyLight));

     float primarySpecular = crossProfile1 * longArc1 * lightGate1;

     // Secondary front-left celestial fill reflection (soft optical glint):
     vec3 secLight = normalize(vec3(-0.696, -0.174, -0.696));
     vec3 halfVec2 = normalize(secLight + viewDir);
     float H2_dot_T = dot(tangent, halfVec2);
     vec3 H2_perp = halfVec2 - H2_dot_T * tangent;
     vec3 H2_perp_norm = H2_perp / max(length(H2_perp), 0.001);
     float crossSpec2 = max(dot(normal, H2_perp_norm), 0.0);
     float specCore2  = pow(crossSpec2, 10.0);
     float longArc2   = exp(-H2_dot_T * H2_dot_T * 3.6);
     float lightGate2 = smoothstep(-0.08, 0.25, dot(normal, secLight));
     float secSpecular = specCore2 * longArc2 * lightGate2 * 0.30;

     // Back rim light reflection (matching point light at [-4, -1, -4] in view space):
     vec3 reflectRay = reflect(-viewDir, normal);
     float rimDot = max(dot(reflectRay, secLight), 0.0);
     float backRimGlint = pow(rimDot, 5.0) * 0.18;

     // Depth modulation: foreground shines crisply; background is naturally subdued:
     float specDepthMod = mix(0.35, 1.0, depthFactor) * (1.0 - globeOcclusion * 0.42);
     vec3 totalSpecular = (uKeySpecColor * (primarySpecular * (1.35 * uLumComp)) + uFillSpecColor * (secSpecular * (1.05 * uLumComp) + backRimGlint * uLumComp)) * specDepthMod;

     // =========================================================================
     // 2. VIEW-DEPENDENT REFLECTIVE EDGE DEFINITION
     // =========================================================================
     // Smooth dielectric Fresnel edge definition calibrated to glass cylinder optics:
     float edgeFresnel = pow(1.0 - NdotV, 2.0);

     // Directional & view-dependent modulation:
     float rimSky = smoothstep(-0.2, 0.8, reflectRay.y);
     float rimGlanceKey = max(dot(reflectRay, keyLight), 0.0);
     float rimGlint = pow(rimGlanceKey, 4.0) * 0.30;
     float rimDirectional = 0.55 + 0.35 * rimSky + rimGlint;

     float edgeDepthMod = mix(0.50, 1.0, depthFactor) * (1.0 - globeOcclusion * 0.35);
     // Calibrated orbital ring glow intensity (+6.7% subtle increase within 5-8% target range):
     vec3 edgeColor = uEdgeTint * (edgeFresnel * rimDirectional * (1.12 * uLumComp) * edgeDepthMod);

     // =========================================================================
     // 3. NATURAL GLASS-LIKE SURFACE SHADING
     // =========================================================================
     // Translucent optical glass body with smooth subtle tint and luminance compensation:
     float bodyTransmission = 0.50 + 0.50 * NdotV;
     vec3 glassBody = uGlassBodyTint * (baseLum * (0.32 * uLumComp) * bodyTransmission);

     // Subtle internal light transmission / caustic:
     float internalCaustic = pow(NdotV, 2.0) * max(dot(normal, keyLight), 0.0) * (0.08 * depthFactor * uLumComp);
     glassBody += uGlassBodyTint * internalCaustic;

     // =========================================================================
     // 4. GLASS TRANSMISSION ALPHA & VISUAL HIERARCHY
     // =========================================================================
     // Glass transmission alpha:
     float centerAlpha = baseOpacity * 0.30;
     float rimAlpha    = baseOpacity * 0.82;
     float specAlphaBoost = (specCore1 * longArc1 * 0.25 + specSheen1 * longArc1 * 0.12 + secSpecular * 0.10) * specDepthMod;
     float glassAlpha = clamp(mix(centerAlpha, rimAlpha, edgeFresnel) + specAlphaBoost, 0.0, 1.0);

     // =========================================================================
     // 5. FINAL COMPOSITE (OPTICAL GLASS REFLECTION REFINEMENT)
     // =========================================================================
     vec3 surfaceReflections = edgeColor + totalSpecular;
     vec3 finalColor = glassBody + surfaceReflections;
     float finalOpacity = glassAlpha * passWeight * edgeFeather;
     
     gl_FragColor = vec4(finalColor, finalOpacity); 
   }`
)
extend({ RingGlowMaterial })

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

  sourceGeom.dispose()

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

// Shared static geometries (deduplicated wireframes & stripped unused vertex attributes)
const staticGeomWire = createUniqueWireframeGeometry(
  new THREE.IcosahedronGeometry(SCENE_CONFIG.globe.radius, 2),
  270
)
const staticGeomInnerWire = createUniqueWireframeGeometry(
  new THREE.IcosahedronGeometry(SCENE_CONFIG.globe.radius * 1.025, 1),
  120
)
const staticGeomPoints = (() => {
  const geom = new THREE.IcosahedronGeometry(SCENE_CONFIG.globe.radius, 4)
  geom.deleteAttribute('normal')
  geom.deleteAttribute('uv')
  return geom
})()
const staticGeomGlass = new THREE.SphereGeometry(SCENE_CONFIG.globe.glassRadius, 32, 32)
const staticGeomHalo = (() => {
  const geom = new THREE.SphereGeometry(SCENE_CONFIG.globe.haloRadius, 32, 32)
  geom.deleteAttribute('uv')
  return geom
})()

// Unified orbital ring geometry shared by all three rings with silky-smooth tessellation
const sharedRingGeometry = new THREE.TorusGeometry(2.45, 0.0346, 32, 256)

// Shared static materials - allocated once to completely eliminate GC churn
const GLASS_CORE_BASE = new THREE.Color('#090a13')
const GLASS_CORE_TINT = 0.16
const staticMatGlassCore = new THREE.MeshStandardMaterial({
  color: new THREE.Color(initialPalette.primary).multiplyScalar(GLASS_CORE_TINT * globalTheme.lumComp).add(GLASS_CORE_BASE),
  roughness: 0.40,
  metalness: 0.36,
  transparent: true,
  opacity: 0.47,
  depthWrite: false,
})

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

const staticMatInnerWire = createGlobeWireMaterial(
  new THREE.Color(initialPalette.secondary).multiplyScalar(0.70).lerp(new THREE.Color(initialPalette.primary), 0.30),
  SCENE_CONFIG.globe.wireframeOpacity * 0.7,
  0.34,
)

const staticMatOuterWire = createGlobeWireMaterial(
  new THREE.Color(initialPalette.primary),
  SCENE_CONFIG.globe.wireframeOpacity,
  0.50,
)

const staticMatOuterPoints = new THREE.PointsMaterial({
  color: new THREE.Color(initialPalette.primary).lerp(new THREE.Color('#ffffff'), 0.22),
  size: 0.026,
  transparent: true,
  opacity: SCENE_CONFIG.globe.pointsOpacity,
  sizeAttenuation: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
})

const staticMatAtmosphericHalo = new FresnelGlowMaterial()
staticMatAtmosphericHalo.transparent = true
staticMatAtmosphericHalo.depthWrite = false
staticMatAtmosphericHalo.blending = THREE.AdditiveBlending
staticMatAtmosphericHalo.uniforms.color.value.copy(new THREE.Color(initialPalette.primary))

function applyRingThemeUniforms(mat, ringThemeUniforms) {
  mat.uniforms.uKeySpecColor.value.copy(ringThemeUniforms.uKeySpecColor)
  mat.uniforms.uFillSpecColor.value.copy(ringThemeUniforms.uFillSpecColor)
  mat.uniforms.uEdgeTint.value.copy(ringThemeUniforms.uEdgeTint)
  mat.uniforms.uGlassBodyTint.value.copy(ringThemeUniforms.uGlassBodyTint)
  mat.uniforms.uLumComp.value = ringThemeUniforms.uLumComp
}

// Calibrated orbital ring materials shared by all three rings:
// 1. Background material: renders behind globe at renderOrder = 0
const sharedRingMaterialBg = (() => {
  const mat = new RingGlowMaterial()
  mat.transparent = true
  mat.blending = THREE.NormalBlending
  mat.depthWrite = false
  mat.depthTest = false
  mat.uniforms.passMode.value = 0.0
  applyRingThemeUniforms(mat, initialRingThemeUniforms)
  return mat
})()

// 2. Foreground material: renders in front of globe at renderOrder = 6
const sharedRingMaterialFg = (() => {
  const mat = new RingGlowMaterial()
  mat.transparent = true
  mat.blending = THREE.NormalBlending
  mat.depthWrite = false
  mat.depthTest = false
  mat.uniforms.passMode.value = 1.0
  applyRingThemeUniforms(mat, initialRingThemeUniforms)
  return mat
})()

const staticMatMicroParticles = new THREE.PointsMaterial({
  color: new THREE.Color(initialPalette.secondary).lerp(new THREE.Color('#ffffff'), 0.15),
  size: 0.022,
  transparent: true,
  opacity: 0.24,
  sizeAttenuation: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
})

// ─────────────────────────────────────────────────────────────────────────────
// Issue #7: Camera drift respects distanceFactor.
// Issue #18: lookAt cached and only calculated on subpixel movement.
// Issue #4: Wrap timer accumulator to prevent precision loss.
function CameraRig({ distanceFactor }) {
  const shouldReduceMotion = useReactiveReducedMotion()
  const easedFactor = useRef(1.0)
  const timeAccum = useRef(0)
  const lastX = useRef(0)
  const lastY = useRef(0)

  useFrame((state, delta) => {
    if (shouldReduceMotion) return
    const safeDelta = Math.min(delta, 0.05)

    // Wrap time accumulator (Issue #4)
    timeAccum.current = (timeAccum.current + safeDelta) % 100000
    const t = timeAccum.current

    easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
    const f = easedFactor.current

    const nextX = (Math.sin(t * 0.058) * 0.035 + Math.cos(t * 0.143) * 0.015) * f
    const nextY = (Math.cos(t * 0.039) * 0.035 + Math.sin(t * 0.106) * 0.015) * f

    state.camera.position.x = nextX
    state.camera.position.y = nextY

    // Issue #18: Clamp lookAt matrix calculations to subpixel offsets
    if (Math.abs(nextX - lastX.current) > 0.0001 || Math.abs(nextY - lastY.current) > 0.0001) {
      state.camera.lookAt(0, 0, 0)
      lastX.current = nextX
      lastY.current = nextY
    }
  })
  return null
}

function Lights({ theme }) {
  const lightRef = useRef()
  const ambientRef = useRef()

  const syncLights = useCallback(() => {
    if (lightRef.current) {
      lightRef.current.color.set(globalTheme.primary)
      lightRef.current.intensity = 2.2 * globalTheme.lumComp
    }
    if (ambientRef.current) {
      ambientRef.current.color.set('#ffffff').lerp(new THREE.Color(globalTheme.primary), 0.08)
      ambientRef.current.intensity = 0.25 * Math.min(1.15, Math.max(0.85, globalTheme.lumComp))
    }
  }, [])

  useLayoutEffect(() => {
    applyThemeColors(theme)
    syncLights()
    return subscribeGlobalTheme(syncLights)
  }, [theme, syncLights])

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.25} />
      <hemisphereLight args={['#ffffff', '#090913', 0.30]} />
      {/* Specular directional light creating subtle highlight on upper-right */}
      <directionalLight position={[5, 4, 4]} intensity={1.2} color="#ffffff" />
      {/* Deep back rim light */}
      <pointLight ref={lightRef} position={[-4, -1, -4]} intensity={2.2 * globalTheme.lumComp} color={globalTheme.primary} distance={12} decay={2.2} />
    </>
  )
}

const staticParticlePositions = (() => {
  const random = createPRNG(42)
  const { count, minRadius, spread } = SCENE_CONFIG.particles
  const pos = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const u = random(), v = random()
    const theta = u * 2.0 * Math.PI
    const phi = Math.acos(2.0 * v - 1.0)
    const r = minRadius + random() * spread
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    pos[i * 3 + 2] = r * Math.cos(phi)
  }
  return pos
})()

const staticGeomMicroParticles = (() => {
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(staticParticlePositions, 3))
  return geom
})()


function MicroParticles({ distanceFactor, isTransmit = false }) {
  const pointsRef = useRef()
  const easedFactor = useRef(1.0)
  const transmitFactor = useRef(0)
  const wasTransmitting = useRef(false)
  const shouldReduceMotion = useReactiveReducedMotion()

  useFrame((state, delta) => {
    if (!shouldReduceMotion && pointsRef.current) {
      const safeDelta = Math.min(delta, 0.05)
      easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
      const targetTransmit = isTransmit ? 1.0 : 0.0
      transmitFactor.current = lerpFI(transmitFactor.current, targetTransmit, 4.0, safeDelta)
      if (!isTransmit && transmitFactor.current < 1e-4) {
        transmitFactor.current = 0
      }
      const p = transmitFactor.current
      const f = easedFactor.current

      pointsRef.current.rotation.y += safeDelta * (0.0128 * f + p * 0.8)
      pointsRef.current.rotation.x += safeDelta * (0.0077 * f + p * 0.4)
      if (p > 0 || wasTransmitting.current) {
        if (pointsRef.current.material) {
          pointsRef.current.material.opacity = 0.24 + p * 0.30
          pointsRef.current.material.size = 0.022 + p * 0.018
        }
        wasTransmitting.current = p > 0
      }
    }
  })

  return (
    <points ref={pointsRef} geometry={staticGeomMicroParticles} material={staticMatMicroParticles} />
  )
}

function Globe({ distanceFactor, isTransmit = false }) {
  const globeGroupRef = useRef()
  const wireRef = useRef()
  const innerWireRef = useRef()
  const pointsRef = useRef()
  const easedFactor = useRef(1.0)
  const transmitFactor = useRef(0)
  const wasTransmitting = useRef(false)
  const timeAccum = useRef(0)
  const shouldReduceMotion = useReactiveReducedMotion()

  useFrame((state, delta) => {
    if (shouldReduceMotion) return
    const safeDelta = Math.min(delta, 0.05)
    timeAccum.current = (timeAccum.current + safeDelta) % 100000
    const time = timeAccum.current

    easedFactor.current = lerpFI(easedFactor.current, distanceFactor.current, LERP.proximitySpeed, safeDelta)
    const targetTransmit = isTransmit ? 1.0 : 0.0
    transmitFactor.current = lerpFI(transmitFactor.current, targetTransmit, 4.5, safeDelta)
    if (!isTransmit && transmitFactor.current < 1e-4) {
      transmitFactor.current = 0
    }
    const p = transmitFactor.current
    const f = easedFactor.current

    if (wireRef.current) wireRef.current.rotation.y += safeDelta * (0.069 * f + p * 2.8)
    if (innerWireRef.current) {
      innerWireRef.current.rotation.y -= safeDelta * (0.0473 * f + p * 2.2)
      innerWireRef.current.rotation.x -= safeDelta * (0.0139 * f + p * 1.0)
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y += safeDelta * (0.083 * f + p * 2.8)
      pointsRef.current.rotation.x += safeDelta * (0.0188 * f + p * 0.8)
      pointsRef.current.material.size = (0.025 + p * 0.015 + Math.sin(time * 0.76) * 0.005) * (0.3 + 0.7 * f)
    }
    if (globeGroupRef.current && (p > 0 || wasTransmitting.current)) {
      const s = 1.0 + p * 0.14
      globeGroupRef.current.scale.set(s, s, s)
      wasTransmitting.current = p > 0
    }
  })

  return (
    <group ref={globeGroupRef}>
      {/* 1. Translucent Cosmic Obsidian Glass Core - provides deep optical depth */}
      <mesh geometry={staticGeomGlass} material={staticMatGlassCore} name="glassCore" renderOrder={1} />

      {/* 2. Secondary Depth Grid Network */}
      <lineSegments ref={innerWireRef} geometry={staticGeomInnerWire} material={staticMatInnerWire} renderOrder={2} />

      {/* 3. Primary Outer Geodesic Wireframe Network */}
      <lineSegments ref={wireRef} geometry={staticGeomWire} material={staticMatOuterWire} renderOrder={3} />

      {/* 4. Delicate Constellation Nodes at Vertices */}
      <points ref={pointsRef} geometry={staticGeomPoints} material={staticMatOuterPoints} renderOrder={4} />

      {/* 5. Luminous Atmospheric Rim Glow (Halo) */}
      <mesh geometry={staticGeomHalo} material={staticMatAtmosphericHalo} renderOrder={5} />
    </group>
  )
}

// Toggle to enable/disable the orbiting social & contact icons on the rings
const ENABLE_ORBITING_ICONS = true

const STATIC_RING_ICONS = [
  [
    { key: 'github', platform: 'github', url: personal.socials.github },
    { key: 'linkedin', platform: 'linkedin', url: personal.socials.linkedin },
  ],
  [
    { key: 'leetcode', platform: 'leetcode', url: personal.socials.leetcode },
    { key: 'instagram', platform: 'instagram', url: personal.socials.instagram },
  ],
  [
    { key: 'email', platform: 'email', url: personal.email, isSpecial: true, specialType: 'email' },
    { key: 'resume', platform: 'resume', url: personal.resume, isSpecial: true, specialType: 'resume' },
  ],
]
const STATIC_ALL_ICONS = STATIC_RING_ICONS.flat()

// Static reusable math objects for SocialIconsCoordinator to avoid GC pressure
const _tempIconWorld = new THREE.Vector3()
const _tempCamWorld = new THREE.Vector3()
const _tempRayDir = new THREE.Vector3()
const _tempIconCam = new THREE.Vector3()
const _tempGlobeProj = new THREE.Vector3()
const _tempRimWorld = new THREE.Vector3()
const _tempRimProj = new THREE.Vector3()
const _tempIconProj = new THREE.Vector3()
const _tempGlobeCam = new THREE.Vector3()
const _vGlobeWorld = new THREE.Vector3(0, 0, 0)
const _activeIcons = []

function compareIconsByDepth(a, b) {
  const aHovered = a.hoverRef?.current
  const bHovered = b.hoverRef?.current
  if (aHovered && !bHovered) return 1
  if (!aHovered && bHovered) return -1

  const distDiff = a.camDist - b.camDist
  const HYSTERESIS = 0.04 // ~4cm in scene space

  if (Math.abs(distDiff) < HYSTERESIS && a.prevDepthRank !== undefined && b.prevDepthRank !== undefined) {
    return a.prevDepthRank - b.prevDepthRank
  }

  return b.camDist - a.camDist
}

function getOrCreateIconEntry(registry, iconData) {
  let entry = registry.get(iconData.key)
  if (!entry) {
    entry = {
      key: iconData.key,
      iconData,
      anchorObj: null,
      onHoverChange: null,
      rootRef: null,
      containerRef: null,
      htmlRef: null,
      glowRef: null,
      hoverRef: null,
      currentOpacity: 1.0,
      currentScale: 1.0,
      currentPointerEvents: 'auto',
      camDist: 8.0,
      occlusion: 0.0,
      targetOpacity: 1.0,
      hoverGlowFactor: 0.0,
      normalizedDepth: 0.5,
      stableZIndex: 10,
      prevDepthRank: undefined,
      lastPosX: null,
      lastPosY: null,
      lastScale: null,
      lastOpacity: null,
      lastGlowOpacity: null,
      lastZIndex: null,
      lastMask: null,
      lastWillChange: 'opacity',
      isRootVisible: false,
      isInitialized: false,
    }
    registry.set(iconData.key, entry)
  }
  return entry
}

const OrbitingIconBadge = memo(function OrbitingIconBadge({
  iconData,
  hoveredCountRef,
  iconsRegistryRef,
}) {
  const rootRef = useRef()
  const containerRef = useRef()
  const htmlRef = useRef()
  const glowRef = useRef()

  const hoverRef = useRef(false)

  const { platform, url, specialType } = iconData
  const [copied, setCopied] = useState(false)

  const handlePointerEnter = useCallback(() => {
    if (!hoverRef.current) {
      hoverRef.current = true
      if (hoveredCountRef) hoveredCountRef.current += 1
      const entry = iconsRegistryRef?.current?.get(iconData.key)
      entry?.onHoverChange?.(true)
    }
  }, [hoveredCountRef, iconsRegistryRef, iconData.key])

  const handlePointerLeave = useCallback(() => {
    if (hoverRef.current) {
      hoverRef.current = false
      if (hoveredCountRef) hoveredCountRef.current = Math.max(0, hoveredCountRef.current - 1)
      const entry = iconsRegistryRef?.current?.get(iconData.key)
      entry?.onHoverChange?.(false)
    }
  }, [hoveredCountRef, iconsRegistryRef, iconData.key])

  const handleIconClick = useCallback((e) => {
    if (specialType === 'email') {
      e.preventDefault()
      e.stopPropagation()
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      } else {
        const textArea = document.createElement("textarea")
        textArea.value = url
        textArea.style.position = "fixed"
        textArea.style.opacity = "0"
        document.body.appendChild(textArea)
        textArea.select()
        try {
          document.execCommand("copy")
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        } catch (err) {
          console.error("Fallback copy failed", err)
        }
        document.body.removeChild(textArea)
      }
    }
  }, [specialType, url])

  // Register overlay DOM refs into the centralized coordinator registry
  useEffect(() => {
    const registry = iconsRegistryRef?.current
    if (!registry) return

    const entry = getOrCreateIconEntry(registry, iconData)
    entry.rootRef = rootRef
    entry.containerRef = containerRef
    entry.htmlRef = htmlRef
    entry.glowRef = glowRef
    entry.hoverRef = hoverRef
    entry.lastPosX = null
    entry.lastPosY = null
    entry.lastScale = null
    entry.lastOpacity = null
    entry.lastGlowOpacity = null
    entry.lastZIndex = null
    entry.lastMask = null
    entry.lastWillChange = 'opacity'
    entry.currentPointerEvents = 'auto'
    entry.isRootVisible = false
    entry.isInitialized = false

    return () => {
      if (entry.hoverRef === hoverRef && hoverRef.current) {
        hoverRef.current = false
        if (hoveredCountRef) hoveredCountRef.current = Math.max(0, hoveredCountRef.current - 1)
        entry.onHoverChange?.(false)
      }
      if (entry.rootRef === rootRef) entry.rootRef = null
      if (entry.containerRef === containerRef) entry.containerRef = null
      if (entry.htmlRef === htmlRef) entry.htmlRef = null
      if (entry.glowRef === glowRef) entry.glowRef = null
      if (entry.hoverRef === hoverRef) entry.hoverRef = null
    }
  }, [iconData, iconsRegistryRef, hoveredCountRef])

  const renderLink = () => {
    const iconContent = (
      <>
        <SocialIcon
          platform={platform}
          className="w-[18px] h-[18px] pointer-events-none text-[var(--text-secondary)] group-hover/icon:text-[var(--text-heading)] group-hover/icon:drop-shadow-[0_0_8px_var(--accent)] transition-all duration-200"
        />
        <div
          ref={glowRef}
          className="absolute inset-0 rounded-xl pointer-events-none opacity-0 blur-sm"
          style={{ boxShadow: `0 0 16px ${globalTheme.primary}` }}
        />
      </>
    )

    const baseClass = "group/icon relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-surface)]/95 border border-[var(--border)] text-[var(--text-secondary)] hover:text-white hover:border-[var(--accent)]/60 transition-[color,background-color,border-color,box-shadow] duration-300 cursor-pointer shadow-[0_4px_20px_var(--shadow-color),0_0_12px_var(--accent-glow)] hover:shadow-[0_4px_24px_var(--shadow-color),0_0_20px_var(--accent-glow-strong)] outline-none focus-visible:ring-2 focus-visible:ring-accent after:absolute after:inset-[-12px] after:content-[''] will-change-transform"

    if (specialType === 'email') {
      return (
        <button
          onClick={handleIconClick}
          aria-label="Copy email address to clipboard"
          className={baseClass}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          ref={htmlRef}
        >
          {iconContent}
        </button>
      )
    }

    if (specialType === 'resume') {
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          download
          aria-label="Download resume PDF"
          className={baseClass}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          ref={htmlRef}
        >
          {iconContent}
        </a>
      )
    }

    // Regular social link
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${platform} profile`}
        className={baseClass}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        ref={htmlRef}
      >
        {iconContent}
      </a>
    )
  }

  return (
    <div
      ref={rootRef}
      className="social-icon-overlay-root pointer-events-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        opacity: 0,
        visibility: 'hidden',
        willChange: 'transform',
        transform: 'translate3d(0px, 0px, 0) translate(-50%, -50%)',
      }}
    >
      <div
        ref={containerRef}
        className="relative flex items-center justify-center pointer-events-none"
        style={{
          width: '80px',
          height: '80px',
          contain: 'style',
          willChange: 'opacity',
        }}
      >
        <div className="relative flex items-center justify-center group/tooltip w-10 h-10 pointer-events-auto">
          {renderLink()}
          <div className="invisible group-hover/tooltip:visible absolute bottom-full left-1/2 -translate-x-1/2 mb-3.5 px-3 py-1.5 rounded-lg bg-[var(--bg-raised)]/95 border border-[var(--border)] backdrop-blur-md opacity-0 group-hover/tooltip:opacity-100 transition-[opacity,transform,visibility] duration-300 pointer-events-none shadow-[0_4px_16px_var(--shadow-color)] scale-90 group-hover/tooltip:scale-100">
            <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--text-heading)] whitespace-nowrap">
              {specialType === 'email' && copied ? 'Copied!' : (platform === 'gfg' ? 'GeeksforGeeks' : platform)}
            </span>
            <div className="absolute top-full left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-[var(--bg-raised)] border-t border-l border-[var(--border)] rotate-45 -translate-y-[4px]" />
          </div>
        </div>
      </div>
    </div>
  )
})

// =============================================================================
// 3D ORBITAL RING GEOMETRY
// =============================================================================
// The 3 orbital rings around the globe are arranged with symmetric 60° relative separation:
//   - Ring 0 (equatorial anchor): 0° azimuth tilt
//   - Ring 1 (slanted left): -60° azimuth tilt (60° to Ring 0)
//   - Ring 2 (slanted right): +60° azimuth tilt (120° to Ring 1, 60° to Ring 0)
//
// In local ring space, the torus lies in the XY plane. Applying Rx(65°) inclination
// followed by Rz(deg) creates 3 symmetrically distributed orbital planes (0°, -60°, +60°)
// wrapping gracefully around the globe with consistent bilateral spacing.
// =============================================================================
const radTilt = 65 * (Math.PI / 180)
const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), radTilt)

// Precomputed static quaternions for the 3 orbital rings symmetrically centered at the top: 0°, -60°, +60°
const ORBIT_RING_ANGLES = [0, -60, 60]
const ORBIT_RING_QUATERNIONS = ORBIT_RING_ANGLES.map((deg) => {
  const qZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), deg * (Math.PI / 180))
  return qZ.multiply(qTilt).normalize()
})

const DYNAMIC_RING_EDGE_GLIDE = 0.14


const OrbitalRing = memo(function OrbitalRing({
  myRingIndex,
  angle,
  quaternion,
  ringSpeed,
  iconSpeed,
  icons,
  zOffset,
  distanceFactor,
  hoveredCountRef,
  isTransmit = false,
  iconsRegistryRef,
}) {
  const shouldReduceMotion = useReactiveReducedMotion()
  const radius = 2.45
  const orbitGroupRef = useRef()
  const pivotARef = useRef()
  const pivotBRef = useRef()

  const iconWrapperARef = useRef()
  const iconWrapperBRef = useRef()

  const orbitGroupPhase = useRef(0)
  const pivotAPhase = useRef(0)
  const pivotBPhase = useRef(Math.PI)

  const isHoveredARef = useRef(false)
  const isHoveredBRef = useRef(false)
  const easedDistance = useRef(1.0)
  const easedHoverDecel = useRef(1.0)

  const handleHoverA = useCallback((hovered) => {
    isHoveredARef.current = hovered
  }, [])

  const handleHoverB = useCallback((hovered) => {
    isHoveredBRef.current = hovered
  }, [])

  // Register pure 3D icon anchor groups with the shared coordinator registry
  useEffect(() => {
    const registry = iconsRegistryRef?.current
    if (!registry || !ENABLE_ORBITING_ICONS) return

    const registered = []
    const pairs = [
      [icons[0], iconWrapperARef.current, handleHoverA],
      [icons[1], iconWrapperBRef.current, handleHoverB],
    ]
    for (let i = 0; i < pairs.length; i++) {
      const [iconData, anchorObj, onHover] = pairs[i]
      if (!iconData || !anchorObj) continue
      const entry = getOrCreateIconEntry(registry, iconData)
      entry.anchorObj = anchorObj
      entry.onHoverChange = onHover
      if (entry.hoverRef?.current) onHover(true)
      registered.push([entry, anchorObj, onHover])
    }

    return () => {
      for (let i = 0; i < registered.length; i++) {
        const [entry, anchorObj, onHover] = registered[i]
        if (entry.anchorObj === anchorObj) entry.anchorObj = null
        if (entry.onHoverChange === onHover) entry.onHoverChange = null
      }
    }
  }, [icons, iconsRegistryRef, handleHoverA, handleHoverB])

  const ringQuaternion = useMemo(() => {
    if (quaternion) return quaternion
    if (typeof angle === 'number') {
      const qZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle * (Math.PI / 180))
      return qZ.multiply(qTilt).normalize()
    }
    if (typeof myRingIndex === 'number') {
      return ORBIT_RING_QUATERNIONS[((myRingIndex % ORBIT_RING_QUATERNIONS.length) + ORBIT_RING_QUATERNIONS.length) % ORBIT_RING_QUATERNIONS.length]
    }
    return ORBIT_RING_QUATERNIONS[0]
  }, [quaternion, angle, myRingIndex])

  useFrame((state, delta) => {
    if (shouldReduceMotion) return
    // Delta spike protection (50ms ceiling prevents teleportation on tab switch / scroll return)
    const safeDelta = Math.min(delta, 0.05)

    // Eased distance factor (smooth deceleration as cursor moves closer)
    const targetDist = distanceFactor ? distanceFactor.current : 1.0
    easedDistance.current = lerpFI(easedDistance.current, targetDist, LERP.proximitySpeed, safeDelta)
    const proximitySpeedFactor = easedDistance.current

    const targetTransmit = isTransmit ? 1.0 : 0.0
    const transmitSurge = targetTransmit * (ringSpeed >= 0 ? 3.5 : -3.5)
    const iconTransmitSurge = targetTransmit * (iconSpeed >= 0 ? 4.8 : -4.8)

    // Buttery smooth hover deceleration: smoothly lerp the hover speed multiplier
    const isRingHovered = isHoveredARef.current || isHoveredBRef.current || (hoveredCountRef && hoveredCountRef.current > 0)
    const targetHoverDecel = isRingHovered ? 0.08 : 1.0
    easedHoverDecel.current = lerpFI(easedHoverDecel.current, targetHoverDecel, 4.5, safeDelta)

    // Orbital speed governed smoothly by cursor proximity and dynamic transmit surge
    const activeIconSpeed = ((iconSpeed * proximitySpeedFactor) + iconTransmitSurge) * easedHoverDecel.current
    const activeRingSpeed = ((ringSpeed * proximitySpeedFactor) + transmitSurge) * easedHoverDecel.current

    // 1. Monotonic continuous phase integration (immune to negative modulo jumps)
    orbitGroupPhase.current += safeDelta * activeRingSpeed
    if (orbitGroupRef.current) {
      orbitGroupRef.current.rotation.z = orbitGroupPhase.current
    }

    // 2. Monotonic continuous icon pivot integration
    pivotAPhase.current += safeDelta * activeIconSpeed
    pivotBPhase.current += safeDelta * activeIconSpeed

    if (pivotARef.current) {
      pivotARef.current.rotation.z = pivotAPhase.current
    }
    if (pivotBRef.current) {
      pivotBRef.current.rotation.z = pivotBPhase.current
    }

    // Dynamic edge glide: smoothly and dynamically shifts icons toward the outer edge of the
    // ring track as they revolve along the horizon crossing arcs (going behind and coming in front),
    // naturally and cleanly clearing the globe outer surface and atmospheric halo across all orbital rings.
    // Unified continuous C1-smooth trajectory with zero secondary sudden movement or wobble.

    // 1. Unified dynamic edge glide for Icon A
    const totalPhaseA = orbitGroupPhase.current + pivotAPhase.current
    const cosA = Math.abs(Math.cos(totalPhaseA))
    const tA = Math.max(0, Math.min(1, (cosA - 0.20) / 0.65))
    const smoothA = tA * tA * (3 - 2 * tA)
    const glideA = smoothA * DYNAMIC_RING_EDGE_GLIDE
    const currentRadiusA = radius + glideA

    // 2. Unified dynamic edge glide for Icon B
    const totalPhaseB = orbitGroupPhase.current + pivotBPhase.current
    const cosB = Math.abs(Math.cos(totalPhaseB))
    const tB = Math.max(0, Math.min(1, (cosB - 0.20) / 0.65))
    const smoothB = tB * tB * (3 - 2 * tB)
    const glideB = smoothB * DYNAMIC_RING_EDGE_GLIDE
    const currentRadiusB = radius + glideB

    if (iconWrapperARef.current) {
      iconWrapperARef.current.position.set(currentRadiusA, 0, zOffset)
    }
    if (iconWrapperBRef.current) {
      iconWrapperBRef.current.position.set(currentRadiusB, 0, zOffset)
    }
  })

  const ringGeom = sharedRingGeometry

  return (
    <group quaternion={ringQuaternion}>
      <group ref={orbitGroupRef}>
        {/* Pass 1: Background orbital ring portion - seamlessly renders behind the globe at renderOrder = 0 */}
        <mesh
          position={[0, 0, zOffset]}
          geometry={ringGeom}
          material={sharedRingMaterialBg}
          renderOrder={0}
        />

        {/* Pass 2: Foreground orbital ring portion - crisp, prominent render in front of globe at renderOrder = 6 */}
        <mesh
          position={[0, 0, zOffset]}
          geometry={ringGeom}
          material={sharedRingMaterialFg}
          renderOrder={6}
        />

        {/* IconPivot A (pure 3D anchor) */}
        {ENABLE_ORBITING_ICONS && (
          <group ref={pivotARef}>
            <group ref={iconWrapperARef} position={[radius, 0, zOffset]} />
          </group>
        )}

        {/* IconPivot B (pure 3D anchor) */}
        {ENABLE_ORBITING_ICONS && (
          <group ref={pivotBRef}>
            <group ref={iconWrapperBRef} position={[radius, 0, zOffset]} />
          </group>
        )}
      </group>
    </group>
  )
})

// =============================================================================
// SOCIAL ICONS DEPTH OCCLUSION & OVERLAPPING LAYER COORDINATOR
// =============================================================================
// 1. Front-to-Back 3D Visibility:
//    - Evaluates 3D sphere ray-intersection between each icon, the globe, and camera.
//    - Seamlessly interpolates opacity: 1.0 (crisp foreground) down to 0.20 (behind globe).
//    - Continuous boundary transition following the true globe silhouette and atmosphere.
//    - Opacity is 100% independent per icon, purely based on globe occlusion.
// 2. Natural Overlapping & Stable Layering:
//    - Zero collision avoidance, zero positional separation, zero trajectory alteration.
//    - Icons follow their exact original orbital trajectories and naturally overlap.
//    - Camera-space depth determines which icon renders in front (closer = higher z-index).
//    - Depth hysteresis (0.04 units) prevents rapid z-index flipping / flickering during crossings.
//    - Smooth perspective scaling and lighting transitions ensure stable, natural visual layering.
// =============================================================================
function SocialIconsCoordinator({ iconsRegistryRef, scale }) {
  const shouldReduceMotion = useReactiveReducedMotion()
  const lastColorVersion = useRef(-1)

  useFrame((state, delta) => {
    const registry = iconsRegistryRef?.current
    if (!registry || registry.size === 0) return

    const safeDelta = Math.min(delta, 0.05)
    _activeIcons.length = 0

    // Reduced motion graceful fallback: full visibility, default stacking
    if (shouldReduceMotion) {
      for (let i = 0; i < STATIC_ALL_ICONS.length; i++) {
        const entry = registry.get(STATIC_ALL_ICONS[i].key)
        if (entry && !entry.isInitialized && entry.containerRef?.current) {
          entry.containerRef.current.style.opacity = '1.0'
          entry.containerRef.current.style.webkitMaskImage = ''
          entry.containerRef.current.style.maskImage = ''
          if (entry.rootRef?.current) {
            entry.rootRef.current.style.zIndex = '20'
          }
          entry.isInitialized = true
        }
      }
      return
    }

    // Collect valid active icons without allocating a Map iterator
    for (let i = 0; i < STATIC_ALL_ICONS.length; i++) {
      const entry = registry.get(STATIC_ALL_ICONS[i].key)
      if (entry && entry.anchorObj && entry.rootRef?.current && entry.containerRef?.current) {
        _activeIcons.push(entry)
      }
    }

    if (_activeIcons.length === 0) return

    // Update camera matrices once per frame (replaces 6x Drei Html camera updates)
    state.camera.updateMatrixWorld()

    // 1. Globe center, screen projection, core radius, and outer dim atmospheric radius
    state.camera.getWorldPosition(_tempCamWorld)

    _tempGlobeProj.set(0, 0, 0).project(state.camera)
    const globeScreenX = (_tempGlobeProj.x * 0.5 + 0.5) * state.size.width
    const globeScreenY = (-_tempGlobeProj.y * 0.5 + 0.5) * state.size.height
    _tempGlobeCam.copy(_vGlobeWorld).applyMatrix4(state.camera.matrixWorldInverse)

    // Projected globe boundary radius (where icon converts fully to 20% opacity at globe limb)
    _tempRimWorld.set(2.05 * scale, 0, 0)
    _tempRimProj.copy(_tempRimWorld).project(state.camera)
    const rCoreScreen = Math.abs((_tempRimProj.x - _tempGlobeProj.x) * (state.size.width * 0.5))

    // Projected outer dim atmospheric radius (where dynamic mask begins softening before reaching globe dim)
    // Calibrated to 2.48 * scale: begins masking smoothly just before reaching the globe's outer dimming halo
    _tempRimWorld.set(2.48 * scale, 0, 0)
    _tempRimProj.copy(_tempRimWorld).project(state.camera)
    const rOuterDimScreen = Math.abs((_tempRimProj.x - _tempGlobeProj.x) * (state.size.width * 0.5))

    // 2. Compute 3D occlusion, screen projection, and depth for each icon independently
    for (let i = 0; i < _activeIcons.length; i++) {
      const entry = _activeIcons[i]
      const anchor = entry.anchorObj

      // Ensure anchor world matrix reflects frame N movement from OrbitalRing
      anchor.updateWorldMatrix(true, false)

      // World position of icon
      anchor.getWorldPosition(_tempIconWorld)

      // Unit vector from camera to icon
      _tempRayDir.subVectors(_tempIconWorld, _tempCamWorld)
      const camDist = _tempRayDir.length()
      entry.camDist = camDist
      if (camDist > 0.0001) {
        _tempRayDir.divideScalar(camDist)
      }

      // Camera-space position of icon
      _tempIconCam.copy(_tempIconWorld).applyMatrix4(state.camera.matrixWorldInverse)

      // Physical camera-space line-of-sight check
      const zDepthFromCenter = (_tempIconCam.z - _tempGlobeCam.z) / scale
      const isBehindGlobe = zDepthFromCenter < 0.55
      entry.isBehindGlobe = isBehindGlobe
      entry.zDepthFromCenter = zDepthFromCenter

      // Screen-space projected coordinates
      _tempIconProj.copy(_tempIconWorld).project(state.camera)
      entry.screenX = (_tempIconProj.x * 0.5 + 0.5) * state.size.width
      entry.screenY = (-_tempIconProj.y * 0.5 + 0.5) * state.size.height
      entry.dScreen = Math.hypot(entry.screenX - globeScreenX, entry.screenY - globeScreenY)

      // Normalized depth across orbital space (-2.45 to +2.45) for perspective scale
      const camZ = state.camera.position.z || 8.0
      const zRel = (_tempIconCam.z + camZ) / scale
      entry.normalizedDepth = THREE.MathUtils.clamp((zRel + 2.45) / 4.90, 0, 1)

      // Crossing & deep behind zones: calibrated 34px band covers 40px icon box + outer shadow falloff
      const ICON_HALF_SIZE = 34.0
      entry.isDeeplyBehind = isBehindGlobe && (entry.dScreen <= rCoreScreen - ICON_HALF_SIZE)
      entry.isCrossingLimb = isBehindGlobe && !entry.isDeeplyBehind && (entry.dScreen < rOuterDimScreen + ICON_HALF_SIZE)
    }

    // 3. Stable Depth Ordering with Hysteresis (zero-allocation comparator & index loop)
    _activeIcons.sort(compareIconsByDepth)

    for (let rank = 0; rank < _activeIcons.length; rank++) {
      const entry = _activeIcons[rank]
      entry.depthRank = rank
      entry.prevDepthRank = rank
      entry.stableZIndex = entry.hoverRef?.current ? 1010 + rank * 10 : 10 + rank * 10
    }

    // 4. Frame-Rate Independent Interpolation and Strictly Dirty-Checked DOM Updates
    const isThemeChanged = lastColorVersion.current !== globalTheme.version

    for (let i = 0; i < _activeIcons.length; i++) {
      const entry = _activeIcons[i]
      const hovered = Boolean(entry.hoverRef?.current)

      // Hover glow factor
      const targetGlow = hovered ? 1.0 : 0.0
      const glowSpeed = hovered ? LERP.hoverGlowIn : LERP.hoverGlowOut
      entry.hoverGlowFactor = lerpFI(entry.hoverGlowFactor, targetGlow, glowSpeed, safeDelta)

      // Perspective scale (0.94 in back to 1.02 in front, slightly boosted on hover)
      const baseScale = 0.94 + entry.normalizedDepth * 0.08
      const targetScale = baseScale * (1.0 + entry.hoverGlowFactor * 0.04)

      if (!entry.isInitialized) {
        entry.currentScale = targetScale
        entry.isInitialized = true
      } else {
        entry.currentScale = lerpFI(entry.currentScale, targetScale, 14.0, safeDelta)
      }

      // Position & z-index on root overlay element (0.1px quantization)
      const rootEl = entry.rootRef.current
      if (rootEl) {
        const qx = Math.round(entry.screenX * 10) / 10
        const qy = Math.round(entry.screenY * 10) / 10
        if (entry.lastPosX !== qx || entry.lastPosY !== qy) {
          rootEl.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -50%)`
          entry.lastPosX = qx
          entry.lastPosY = qy
        }

        if (entry.lastZIndex !== entry.stableZIndex) {
          rootEl.style.zIndex = entry.stableZIndex
          entry.lastZIndex = entry.stableZIndex
        }

        if (!entry.isRootVisible) {
          rootEl.style.opacity = '1'
          rootEl.style.visibility = 'visible'
          entry.isRootVisible = true
        }
      }

      // Apply opacity, maskImage, willChange, and pointerEvents to container DOM
      const container = entry.containerRef.current
      if (container) {
        let targetOpacity = '1.00'
        if (hovered) {
          if (entry.lastMask) {
            container.style.webkitMaskImage = ''
            container.style.maskImage = ''
            entry.lastMask = null
          }
        } else if (entry.isCrossingLimb) {
          const zFrontLimb = 0.55
          const zBackLimb = -0.05
          const depthT = Math.max(0, Math.min(1, (entry.zDepthFromCenter - zBackLimb) / (zFrontLimb - zBackLimb)))
          const smoothDepth = depthT * depthT * (3 - 2 * depthT)
          const coreAlpha = (Math.round((0.20 + 0.80 * smoothDepth) * 50) / 50).toFixed(2)

          const cx = Math.round(40.0 + (globeScreenX - entry.screenX))
          const cy = Math.round(40.0 + (globeScreenY - entry.screenY))
          const rInner = rCoreScreen.toFixed(1)
          const rOuter = rOuterDimScreen.toFixed(1)
          const mask = `radial-gradient(circle at ${cx}px ${cy}px, rgba(0,0,0,${coreAlpha}) 0px, rgba(0,0,0,${coreAlpha}) ${rInner}px, rgba(0,0,0,1.0) ${rOuter}px)`

          if (entry.lastMask !== mask) {
            container.style.webkitMaskImage = mask
            container.style.maskImage = mask
            entry.lastMask = mask
          }
        } else if (entry.isDeeplyBehind) {
          if (entry.lastMask) {
            container.style.webkitMaskImage = ''
            container.style.maskImage = ''
            entry.lastMask = null
          }
          targetOpacity = '0.20'
        } else {
          if (entry.lastMask) {
            container.style.webkitMaskImage = ''
            container.style.maskImage = ''
            entry.lastMask = null
          }
        }

        if (entry.lastOpacity !== targetOpacity) {
          container.style.opacity = targetOpacity
          entry.lastOpacity = targetOpacity
        }

        const targetWillChange = (!hovered && entry.isCrossingLimb) ? 'opacity, mask-image' : 'opacity'
        if (entry.lastWillChange !== targetWillChange) {
          container.style.willChange = targetWillChange
          entry.lastWillChange = targetWillChange
        }

        const targetPointer = entry.isDeeplyBehind ? 'none' : 'auto'
        if (entry.htmlRef?.current && entry.currentPointerEvents !== targetPointer) {
          entry.htmlRef.current.style.pointerEvents = targetPointer
          entry.currentPointerEvents = targetPointer
        }
      }

      // Apply perspective + hover scale to inner button / link element (0.002 quantization)
      const htmlEl = entry.htmlRef?.current
      if (htmlEl) {
        const qScale = Math.round(entry.currentScale * 500) / 500
        if (entry.lastScale !== qScale) {
          htmlEl.style.transform = `scale(${qScale.toFixed(3)})`
          entry.lastScale = qScale
        }
      }

      // Apply to glow element (0.01 quantization)
      const glow = entry.glowRef?.current
      if (glow) {
        const qGlow = Math.round(entry.hoverGlowFactor * (entry.isBehindGlobe ? 0.30 : 1.0) * 100) / 100
        if (entry.lastGlowOpacity !== qGlow) {
          glow.style.opacity = qGlow.toFixed(2)
          entry.lastGlowOpacity = qGlow
        }
        if (isThemeChanged) {
          glow.style.boxShadow = `0 0 16px ${globalTheme.primary}`
        }
      }
    }

    if (isThemeChanged) {
      lastColorVersion.current = globalTheme.version
    }
  })

  return null
}

function syncSceneThemeMaterials() {
  const primaryCol = new THREE.Color(globalTheme.primary)
  const secondaryCol = new THREE.Color(globalTheme.secondary)
  const isViolet = globalTheme.key === 'midnight-violet'

  // 1. Cosmic Obsidian Glass Core - theme undertone on dark obsidian with luminance compensation
  staticMatGlassCore.color
    .copy(primaryCol)
    .multiplyScalar(GLASS_CORE_TINT * globalTheme.lumComp)
    .add(GLASS_CORE_BASE)
  staticMatGlassCore.emissive.setHex(0x000000)

  // 2. Secondary Depth Network
  staticMatInnerWire.color
    .copy(secondaryCol)
    .multiplyScalar(0.70)
    .lerp(primaryCol, 0.30)
  if (isViolet) {
    staticMatInnerWire.color.lerp(new THREE.Color('#a5b4fc'), 0.18)
  }

  // 3. Primary Outer Geodesic Network (crisp cool-lavender lift on violet only)
  staticMatOuterWire.color.copy(primaryCol)
  if (isViolet) {
    staticMatOuterWire.color.lerp(new THREE.Color('#ddd6fe'), 0.28)
  }
  const outerWireAlpha = isViolet
    ? SCENE_CONFIG.globe.wireframeOpacity * 1.15
    : SCENE_CONFIG.globe.wireframeOpacity * Math.min(1.2, Math.max(0.85, globalTheme.lumComp))
  staticMatOuterWire.opacity = toSinglePassLineOpacity(outerWireAlpha)

  // 4. Constellation Stars (delicate nodes with restrained luminous theme tint)
  staticMatOuterPoints.color
    .copy(primaryCol)
    .lerp(new THREE.Color(isViolet ? '#eef2ff' : '#ffffff'), isViolet ? 0.38 : 0.22)
  staticMatOuterPoints.opacity = SCENE_CONFIG.globe.pointsOpacity

  // 5. Atmospheric Rim Halo (prevent muddy suppression on violet only)
  const haloCol = isViolet ? primaryCol.clone().lerp(new THREE.Color('#c7d2fe'), 0.22) : primaryCol
  staticMatAtmosphericHalo.uniforms.color.value.copy(haloCol)
  if (staticMatAtmosphericHalo.color) {
    staticMatAtmosphericHalo.color.copy(haloCol)
  }
  staticMatAtmosphericHalo.uniforms.glowIntensity.value = isViolet
    ? SCENE_CONFIG.globe.glowIntensity * 1.04
    : SCENE_CONFIG.globe.glowIntensity * globalTheme.lumComp

  // 6. Orbital Rings (100% consistent theme accent across all 3 rings in both depth passes)
  const ringUniforms = computeRingThemeUniforms(primaryCol)
  applyRingThemeUniforms(sharedRingMaterialBg, ringUniforms)
  applyRingThemeUniforms(sharedRingMaterialFg, ringUniforms)

  // 7. Floating MicroParticles
  staticMatMicroParticles.color
    .copy(secondaryCol)
    .lerp(new THREE.Color('#ffffff'), 0.15)
}

function Scene({ theme, distanceFactor, hoveredCountRef, iconsRegistryRef, contactSystemState = 'dormant', isActive = true, onContextLost }) {
  const isTransmit = contactSystemState === 'transmit'
  const { gl, size } = useThree()
  const width = size.width
  const store = useStore()

  useLayoutEffect(() => {
    if (!isActive) {
      store.getState().internal.frames = 0
    }
  }, [isActive, store])

  useEffect(() => {
    const canvasEl = gl.domElement
    const handleContextLost = (e) => {
      e.preventDefault()
      onContextLost?.()
    }
    canvasEl.addEventListener('webglcontextlost', handleContextLost)
    return () => {
      canvasEl.removeEventListener('webglcontextlost', handleContextLost)
    }
  }, [gl, onContextLost])

  const scale = useMemo(() => {
    if (width < 300) return 0.55
    if (width > 380) return 0.78
    return 0.55 + ((width - 300) / 80) * 0.23
  }, [width])

  // Event-driven material color update on theme state transitions
  useLayoutEffect(() => {
    applyThemeColors(theme)
    syncSceneThemeMaterials()
    return subscribeGlobalTheme(syncSceneThemeMaterials)
  }, [theme])

  return (
    <group scale={scale}>
      <Lights theme={theme} />
      <CameraRig distanceFactor={distanceFactor} />
      <Globe distanceFactor={distanceFactor} isTransmit={isTransmit} />
      <MicroParticles distanceFactor={distanceFactor} isTransmit={isTransmit} />

      {/* 3 Mathematically Calibrated 3D Orbital Rings: Ring 0 (0°), Ring 1 (-60°), Ring 2 (+60°) */}
      <OrbitalRing
        myRingIndex={0}
        angle={ORBIT_RING_ANGLES[0]}
        quaternion={ORBIT_RING_QUATERNIONS[0]}
        ringSpeed={0.0287}
        iconSpeed={0.238}
        icons={STATIC_RING_ICONS[0]}
        zOffset={0.00}
        distanceFactor={distanceFactor}
        hoveredCountRef={hoveredCountRef}
        isTransmit={isTransmit}
        iconsRegistryRef={iconsRegistryRef}
      />
      <OrbitalRing
        myRingIndex={1}
        angle={ORBIT_RING_ANGLES[1]}
        quaternion={ORBIT_RING_QUATERNIONS[1]}
        ringSpeed={-0.0223}
        iconSpeed={-0.198}
        icons={STATIC_RING_ICONS[1]}
        zOffset={0.00}
        distanceFactor={distanceFactor}
        hoveredCountRef={hoveredCountRef}
        isTransmit={isTransmit}
        iconsRegistryRef={iconsRegistryRef}
      />
      <OrbitalRing
        myRingIndex={2}
        angle={ORBIT_RING_ANGLES[2]}
        quaternion={ORBIT_RING_QUATERNIONS[2]}
        ringSpeed={0.0331}
        iconSpeed={0.271}
        icons={STATIC_RING_ICONS[2]}
        zOffset={0.00}
        distanceFactor={distanceFactor}
        hoveredCountRef={hoveredCountRef}
        isTransmit={isTransmit}
        iconsRegistryRef={iconsRegistryRef}
      />

      <SocialIconsCoordinator
        iconsRegistryRef={iconsRegistryRef}
        scale={scale}
      />
    </group>
  )
}

const Contact3DObject = memo(function Contact3DObject({ isInView, contactSystemState = 'dormant' }) {
  const isDocumentHidden = useDocumentHidden()
  const shouldReduceMotion = useReactiveReducedMotion()
  const containerRef = useRef(null)
  const distanceFactor = useRef(1.0)
  const hoveredCountRef = useRef(0)
  const iconsRegistryRef = useRef(new Map())
  const cachedRect = useRef(null)

  // WebGL Context Loss graceful UI recovery handler
  const [webglSupported, setWebglSupported] = useState(true)
  const isCanvasActive = isInView && !isDocumentHidden && !shouldReduceMotion && webglSupported

  const handleContextLost = useCallback(() => {
    setWebglSupported(false)
  }, [])

  // React ThemeContext synchronization
  const themeCtx = useThemeContext()
  const currentThemeKey = themeCtx?.theme || (typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null) || 'obsidian'

  useLayoutEffect(() => {
    applyThemeColors(currentThemeKey)
  }, [currentThemeKey])

  // MutationObserver on <html> (retains theme synchronization if changed outside React)
  useEffect(() => {
    const handleMutation = () => {
      const docTheme = document.documentElement.getAttribute('data-theme')
      if (docTheme) {
        applyThemeColors(docTheme)
      }
    }
    const observer = new MutationObserver(handleMutation)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] })
    return () => observer.disconnect()
  }, [])

  // Cache rect only while visible and animated; refresh immediately when returning to view
  useEffect(() => {
    if (!isInView || shouldReduceMotion) return

    const update = () => {
      if (containerRef.current) {
        cachedRect.current = containerRef.current.getBoundingClientRect()
      }
    }
    update()

    const resizeObserver = new ResizeObserver(() => {
      update()
    })
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current)
    }

    window.addEventListener("resize", update, { passive: true })
    window.addEventListener("scroll", update, { passive: true })
    return () => {
      resizeObserver.disconnect()
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update)
    }
  }, [isInView, shouldReduceMotion])

  useEffect(() => {
    if (!isInView || shouldReduceMotion || !webglSupported) return

    const { maxDistance, minDistance, minFactor } = SCENE_CONFIG.proximity
    let ticking = false

    const handleMouseMove = (e) => {
      if (ticking || !cachedRect.current) return
      ticking = true

      window.requestAnimationFrame(() => {
        const r = cachedRect.current
        if (r) {
          const dx = e.clientX - (r.left + r.width / 2)
          const dy = e.clientY - (r.top + r.height / 2)
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d > maxDistance) {
            distanceFactor.current = 1.0
          } else if (d < minDistance) {
            distanceFactor.current = minFactor
          } else {
            const t = (d - minDistance) / (maxDistance - minDistance)
            const eased = t * t * (3 - 2 * t)
            distanceFactor.current = minFactor + eased * (1.0 - minFactor)
          }
        }
        ticking = false
      })
    }
    window.addEventListener("mousemove", handleMouseMove, { passive: true })
    return () => window.removeEventListener("mousemove", handleMouseMove)
  }, [shouldReduceMotion, webglSupported, isInView])

  if (shouldReduceMotion) return null

  return (
    <>
      {/* Issue #14: Accessibility Fallback Nav Links - descriptive screen-reader text */}
      <nav aria-label="Social media links and contact options" className="sr-only">
        {STATIC_ALL_ICONS.map(icon => {
          if (icon.specialType === 'email') {
            return <button key={icon.key} onClick={() => navigator.clipboard.writeText(icon.url)}>Copy email: {icon.url}</button>
          }
          if (icon.specialType === 'resume') {
            return <a key={icon.key} href={icon.url} download>Download resume</a>
          }
          return (
            <a key={icon.key} href={icon.url} target="_blank" rel="noopener noreferrer">
              Visit Sai Pallav's {icon.platform} profile
            </a>
          )
        })}
      </nav>

      {/* Re-render wrapper only hidden on mobile (hidden md:flex) */}
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0, scale: 0.92 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full aspect-square max-w-[380px] lg:max-w-[420px] z-10 pointer-events-none flex items-center justify-center"
      >
        <div
          className="absolute w-[60%] h-[60%] rounded-full blur-[100px] pointer-events-none -z-10 transition-colors duration-500"
          style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)', opacity: 0.08 }}
        />

        <div className="absolute inset-0 pointer-events-none">
          {webglSupported ? (
            <>
              <Canvas
                frameloop={isInView && !isDocumentHidden && !shouldReduceMotion ? "always" : "never"}
                events={NOOP_EVENTS}
                dpr={[1, 1.5]}
                gl={{
                  depth: false,
                  stencil: false,
                  powerPreference: "high-performance",
                  antialias: true,
                  alpha: true
                }}
                camera={SCENE_CONFIG.camera}
                style={{ pointerEvents: 'none', opacity: 1 }}
              >
                <Scene
                  theme={currentThemeKey}
                  distanceFactor={distanceFactor}
                  hoveredCountRef={hoveredCountRef}
                  iconsRegistryRef={iconsRegistryRef}
                  contactSystemState={contactSystemState}
                  isActive={isCanvasActive}
                  onContextLost={handleContextLost}
                />
              </Canvas>
              {ENABLE_ORBITING_ICONS && (
                <div className="absolute inset-0 pointer-events-none overflow-visible">
                  {STATIC_ALL_ICONS.map((icon) => (
                    <OrbitingIconBadge
                      key={icon.key}
                      iconData={icon}
                      hoveredCountRef={hoveredCountRef}
                      iconsRegistryRef={iconsRegistryRef}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            // Robust 2D recovery fallback: elegant animated list in place of crashed WebGL canvas
            <div className="flex items-center justify-center w-full h-full pointer-events-auto">
              <div className="flex gap-4 p-4 rounded-2xl bg-bg-surface/50 border border-white/5 backdrop-blur-md shadow-2xl animate-fade-in">
                {STATIC_ALL_ICONS.map(icon => {
                  if (icon.specialType === 'email') {
                    return (
                      <button
                        key={icon.key}
                        onClick={() => navigator.clipboard.writeText(icon.url)}
                        aria-label="Copy email address"
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-bg-surface border border-white/10 text-secondary hover:text-accent hover:border-accent/40 transition-all duration-300"
                      >
                        <SocialIcon platform={icon.platform} className="h-5 w-5" />
                      </button>
                    )
                  }
                  if (icon.specialType === 'resume') {
                    return (
                      <a
                        key={icon.key}
                        href={icon.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        aria-label="Download resume"
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-bg-surface border border-white/10 text-secondary hover:text-accent hover:border-accent/40 transition-all duration-300"
                      >
                        <SocialIcon platform={icon.platform} className="h-5 w-5" />
                      </a>
                    )
                  }
                  return (
                    <a
                      key={icon.key}
                      href={icon.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${icon.platform} profile`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-bg-surface border border-white/10 text-secondary hover:text-accent hover:border-accent/40 transition-all duration-300"
                    >
                      <SocialIcon platform={icon.platform} className="h-5 w-5" />
                    </a>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </>
  )
})

export default Contact3DObject;
