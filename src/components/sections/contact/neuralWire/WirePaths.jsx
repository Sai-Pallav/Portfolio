import { memo, useCallback, useMemo, useLayoutEffect, useContext } from 'react'
import * as THREE from 'three'
import { useCommittedResource } from './wireResources'
import { computeWireRibbonPalette } from './wireRibbonPalette'
import {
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
    attribute float aColorSlot;
    uniform vec3 uPaletteColors[7];
    uniform float uAuraScale;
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
      float isAura = step(2.5, aColorSlot) * (1.0 - step(4.5, aColorSlot));
      float auraMult = mix(1.0, uAuraScale, isAura);
      vec3 slotColor;
      if (aColorSlot < 0.5) slotColor = uPaletteColors[0];
      else if (aColorSlot < 1.5) slotColor = uPaletteColors[1];
      else if (aColorSlot < 2.5) slotColor = uPaletteColors[2];
      else if (aColorSlot < 3.5) slotColor = uPaletteColors[3];
      else if (aColorSlot < 4.5) slotColor = uPaletteColors[4];
      else if (aColorSlot < 5.5) slotColor = uPaletteColors[5];
      else slotColor = uPaletteColors[6];
      vAlpha = (aAlpha * auraMult * uOpacity * glowFactor) * alphaScale;
      vU = aU;
      vColor = slotColor * rgbScale;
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
 * Merged 1-Draw-Call Additive Ribbon Rendering for all Hero Waves + Companion Silk Strands.
 * Theme palette colors and aura scaling update via shader uniforms in place.
 */
export const WirePaths = memo(function WirePaths({
  mergedLineGeo,
  themeConfig = {},
  innerFade = 0.04,
}) {
  const flowTrigUniform = useContext(FlowTrigContext)
  const glow = themeConfig.glowIntensity ?? 0.72
  const opacity = themeConfig.wireOpacity ?? 0.78
  const maxAlpha = themeConfig.ribbonMaxAlpha ?? 0.72
  const {
    primaryWire,
    secondaryWire,
    connectionNode,
    highlightNode,
    ribbonAuraScale,
  } = themeConfig

  const { colors, auraScale } = useMemo(
    () => computeWireRibbonPalette({ primaryWire, secondaryWire, connectionNode, highlightNode, ribbonAuraScale }),
    [primaryWire, secondaryWire, connectionNode, highlightNode, ribbonAuraScale]
  )

  // Single unified ShaderMaterial for all 5 line layers (uniforms updated in-place)
  const mergedMat = useCommittedResource(useCallback(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uPaletteColors: { value: Array.from({ length: 7 }, () => new THREE.Color()) },
        uAuraScale: { value: 0.64 },
        uOpacity: { value: 1.0 },
        uGlowIntensity: { value: 1.0 },
        uInvFadeDist: { value: 1.0 / 0.06 },
        uInvEDist: { value: 1.0 / 0.17 },
        uInvTipEnergy: { value: 1.0 },
        uMaxAlpha: { value: 1.0 },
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
  }, [flowTrigUniform]))

  useLayoutEffect(() => {
    if (!mergedMat) return
    const effectiveOpacity = Math.max(0.0, Math.min(2.0, opacity))
    const fadeDist = Math.max(0.06, innerFade)
    const eDist = Math.min(0.22, Math.max(0.17, fadeDist * 0.78))

    const paletteUniform = mergedMat.uniforms.uPaletteColors.value
    const tipAlphaBySlot = mergedLineGeo?.userData.tipAlphaBySlot
    let tipEnergyBase = 0
    let tipEnergyGlow = 0
    for (let s = 0; s < 7; s++) {
      const col = colors[s]
      paletteUniform[s].copy(col)
      if (tipAlphaBySlot) {
        const slotAura = (s === 3 || s === 4) ? auraScale : 1.0
        const energy = tipAlphaBySlot[s] * slotAura * Math.max(col.r, col.g, col.b)
        if (s <= 4) tipEnergyGlow += energy
        else tipEnergyBase += energy
      }
    }

    const tipEnergy = (tipAlphaBySlot ? (tipEnergyBase + tipEnergyGlow * glow) : 1) * effectiveOpacity
    mergedMat.uniforms.uAuraScale.value = auraScale
    mergedMat.uniforms.uOpacity.value = effectiveOpacity
    mergedMat.uniforms.uGlowIntensity.value = glow
    mergedMat.uniforms.uInvFadeDist.value = 1.0 / fadeDist
    mergedMat.uniforms.uInvEDist.value = 1.0 / eDist
    mergedMat.uniforms.uInvTipEnergy.value = 1.0 / Math.max(1.0, tipEnergy)
    mergedMat.uniforms.uMaxAlpha.value = maxAlpha
  }, [mergedMat, opacity, glow, maxAlpha, innerFade, mergedLineGeo, colors, auraScale])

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
