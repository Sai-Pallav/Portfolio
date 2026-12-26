import * as THREE from 'three'
import { shaderMaterial } from '@react-three/drei'
import { extend } from '@react-three/fiber'
import { SCENE_CONFIG } from './globeConfig'
import { computeRingThemeUniforms } from './globeTheme'

// Only defaults for the shader class. Every material receives its scene's own uniforms.
const initialRingThemeUniforms = computeRingThemeUniforms(new THREE.Color('#2563eb'))

// Fresnel Atmospheric Glow
export const FresnelGlowMaterial = shaderMaterial(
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
     #include <colorspace_fragment>
   }`
)
extend({ FresnelGlowMaterial })

// Premium Glass-Like Orbital Ring Shader Material
// Architecture: TorusGeometry(R=2.45, r=0.0346, 32 radial, 256 tubular)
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
export const RingGlowMaterial = shaderMaterial(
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
