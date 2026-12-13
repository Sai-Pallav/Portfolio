import { memo, useCallback, useMemo, useLayoutEffect, useContext } from 'react'
import * as THREE from 'three'
import { useCommittedResource } from './wireResources'
import {
  FlowTimeContext,
  FlowTrigContext,
  TRAVEL_DEFORMATION_GLSL,
  DEPTH_DIM_MIN,
  DEPTH_DIM_MAX,
} from './animationContract'

const LineFeatherShader = {
  vertexShader: `
    attribute float aU;
    attribute float aAlpha;
    attribute float aUseGlow;
    attribute vec3 color;
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uGlowIntensity;
    uniform float uDepthDimMin;
    uniform float uDepthDimMax;
    varying float vAlpha;
    varying float vU;
    varying vec3 vColor;
    ${TRAVEL_DEFORMATION_GLSL}

    void main() {
      float depthFactor = flowDepthFactor(uDepthDimMin, uDepthDimMax);
      float rgbScale = min(sqrt(depthFactor), 1.0);
      float alphaScale = depthFactor / rgbScale;
      float glowFactor = mix(1.0, uGlowIntensity, aUseGlow);
      vAlpha = (aAlpha * uOpacity * glowFactor) * alphaScale;
      vU = aU;
      vColor = (dot(color, color) > 0.0001 ? color : uColor) * rgbScale;
      gl_Position = flowClipPosition(position);
    }
  `,
  fragmentShader: `
    uniform float uInvFadeDist;
    uniform float uInvEDist;
    uniform float uInvTipEnergy;
    uniform float uMaxAlpha;
    varying float vAlpha;
    varying float vU;
    varying vec3 vColor;

    void main() {
      float uRatio = clamp(vU * uInvFadeDist, 0.0, 1.0);
      // C1 smooth fade from 0 at u = 0 without over-extending the pinched inner tail
      float feather = uRatio * uRatio * (3.0 - 2.0 * uRatio);
      float esRaw = clamp(vU * uInvEDist, 0.0, 1.0);
      float es = esRaw * esRaw * (3.0 - 2.0 * esRaw);
      float invEnergy = mix(uInvTipEnergy, 1.0, es * es * mix(1.0, es, 0.35));
      gl_FragColor = vec4(vColor, clamp(vAlpha * feather * invEnergy, 0.0, uMaxAlpha));
    }
  `,
}

/**
 * Merged 1-Draw-Call Additive Ribbon Rendering for all Hero Waves
 * + 44 Companion Silk Strands:
 * 1. 6-pass micro-offset Royal-Blue (#0048ff) aura bundle for Hero Waves 0, 1, 3
 * 2. Crisp White-Cyan (#e0ffff) core filaments
 * 3. Violet/Magenta (#b83dff) Hero 2 core & aura
 * 4. 44 Companion Silk Strands in Royal-Blue (#0a52ff), Cyan (#30d5ff), and Violet (#9d30ff)
 */
export const WirePaths = memo(function WirePaths({
  mergedLineGeo,
  themeConfig = {},
  innerFade = 0.04,
}) {
  const timeUniform = useContext(FlowTimeContext)
  const flowTrigUniform = useContext(FlowTrigContext)
  const glow = themeConfig.glowIntensity ?? 1.0
  const opacity = themeConfig.wireOpacity ?? 0.94
  const maxAlpha = themeConfig.ribbonMaxAlpha ?? 1.0

  const haloColor = useMemo(
    () => new THREE.Color(themeConfig.primaryWire || '#0048ff').multiplyScalar(0.55),
    [themeConfig.primaryWire]
  )

  // Single unified ShaderMaterial for all 5 line layers (uniforms updated in-place)
  const mergedMat = useCommittedResource(useCallback(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 1.0 },
        uGlowIntensity: { value: 1.0 },
        uInvFadeDist: { value: 1.0 / 0.06 },
        uInvEDist: { value: 1.0 / 0.17 },
        uInvTipEnergy: { value: 1.0 },
        uMaxAlpha: { value: 1.0 },
        uTime: timeUniform,
        uFlowTrig: flowTrigUniform,
        uDepthDimMin: { value: DEPTH_DIM_MIN },
        uDepthDimMax: { value: DEPTH_DIM_MAX },
      },
      vertexShader: LineFeatherShader.vertexShader,
      fragmentShader: LineFeatherShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  }, [timeUniform, flowTrigUniform]))

  useLayoutEffect(() => {
    if (!mergedMat) return
    const effectiveOpacity = Math.max(0.0, Math.min(2.0, opacity))
    const fadeDist = Math.max(0.06, innerFade)
    const eDist = Math.min(0.22, Math.max(0.17, fadeDist * 0.78))
    const tipEnergy =
      ((mergedLineGeo?.userData.tipEnergyBase ?? 0) +
        (mergedLineGeo?.userData.tipEnergyGlow ?? 1) * glow) *
      effectiveOpacity
    mergedMat.uniforms.uColor.value.copy(haloColor)
    mergedMat.uniforms.uOpacity.value = effectiveOpacity
    mergedMat.uniforms.uGlowIntensity.value = glow
    mergedMat.uniforms.uInvFadeDist.value = 1.0 / fadeDist
    mergedMat.uniforms.uInvEDist.value = 1.0 / eDist
    mergedMat.uniforms.uInvTipEnergy.value = 1.0 / Math.max(1.0, tipEnergy)
    mergedMat.uniforms.uMaxAlpha.value = maxAlpha
  }, [mergedMat, opacity, glow, maxAlpha, innerFade, mergedLineGeo, haloColor])

  if (!mergedLineGeo || !mergedMat) return null

  return (
    <lineSegments
      dispose={null}
      geometry={mergedLineGeo}
      material={mergedMat}
      matrixAutoUpdate={false}
      frustumCulled={false}
      onUpdate={(self) => self.updateMatrix()}
    />
  )
})
