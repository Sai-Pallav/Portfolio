import { DEFAULT_ANIMATION_SPEEDS, DEFAULT_SIDE_CONFIG } from '../WireframeConfigContext'
import { FLOW_PERIOD, NEURAL_TIME_SCALE, SIGNAL_CYCLE_SECONDS } from '../animationContract'

/* ─── Single-source-of-truth parameter schema (47 unique params, 0 duplicates) ─── */
export const CONTROLLER_TABS = [
  {
    id: 'structure',
    label: 'Structure',
    sections: [
      {
        id: 'scale',
        title: 'Overall Scale & Volume',
        right: 'Span · Height · Depth',
        controls: [
          {
            paramKey: 'lengthMultiplier',
            label: 'Total Length',
            description: 'Proportional horizontal scale across the entire ribbon span',
            min: 0.2,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'breadthMultiplier',
            label: 'Ribbon Height (Breadth)',
            description: 'Vertical height and overall envelope spread of the wave ribbons',
            min: 0.2,
            max: 3.5,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'depthMultiplier',
            label: 'Depth (Z-Spread)',
            description: 'Volumetric thickness along the camera Z-depth axis',
            min: 0.1,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'filaments',
        title: 'Silk Filaments',
        right: 'Strands & Fiber Width',
        controls: [
          {
            paramKey: 'stringCount',
            label: 'Strings per Ribbon',
            description: 'Number of bundled silk filaments per hero wave (2 to 30)',
            min: 2,
            max: 30,
            step: 1,
            unit: ' strings',
          },
          {
            paramKey: 'stringWidth',
            label: 'String Width & Aura',
            description: 'Thickness of individual companion strands and halo aura spread',
            min: 0.2,
            max: 4.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'strandSpread',
            label: 'Companion Filament Spread',
            description: 'Radial fullness of companion silk strands around each wave',
            min: 0.1,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'spacing',
        title: 'Inter-Ribbon Spacing',
        right: 'Taper & Pair Gaps',
        controls: [
          {
            paramKey: 'ribbonSpacingInner',
            label: 'Inner Globe Spacing',
            description: 'Ribbon convergence spacing where waves enter the central globe',
            min: 0.0,
            max: 2.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'ribbonSpacingOuter',
            label: 'Outer Wingtip Spacing',
            description: 'Ribbon fan-out multiplier at the outer wingtips',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'distRibbon01',
            label: 'Gap: Ribbon 1 ↔ Ribbon 2',
            description: 'Vertical gap between Ribbon 1 (Upper Arch) and Ribbon 2 (Lower Arch)',
            min: -0.8,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'distRibbon12',
            label: 'Gap: Ribbon 2 ↔ Ribbon 3',
            description: 'Vertical gap between Ribbon 2 (Lower Arch) and Ribbon 3 (Violet Accent)',
            min: -0.8,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'distRibbon23',
            label: 'Gap: Ribbon 3 ↔ Ribbon 4',
            description: 'Vertical gap between Ribbon 3 (Violet Accent) and Ribbon 4 (Counter-Braid)',
            min: -0.8,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
        ],
      },
    ],
  },
  {
    id: 'waves',
    label: 'Waves',
    sections: [
      {
        id: 'masterWave',
        title: 'Master Waveform',
        right: 'Global Oscillation',
        controls: [
          {
            paramKey: 'amplitude',
            label: 'Master Wave Amplitude',
            description: 'Scales vertical wave crests across all 4 ribbons simultaneously',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'frequency',
            label: 'Master Frequency / Cycles',
            description: 'Oscillation cycles per span — higher values produce tighter loops',
            min: 0.2,
            max: 5.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'zAmplitude',
            label: 'Z-Depth Wave Amplitude',
            description: 'Oscillation depth into and out of the screen plane',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'wingSweep',
            label: 'Wing Sweep Curvature',
            description: 'Parabolic upward or downward sweep of the outer wing arc',
            min: -0.8,
            max: 1.5,
            step: 0.02,
            unit: '',
          },
        ],
      },
      {
        id: 'ribbon1',
        title: 'Ribbon 1 · Upper Arch',
        right: 'Primary Arch',
        controls: [
          {
            paramKey: 'ribbon1Amp',
            label: 'Amplitude',
            description: 'Crest height multiplier for the Upper Arch ribbon',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'ribbon1YOffset',
            label: 'Vertical Shift (Y)',
            description: 'Vertical offset for the Upper Arch ribbon',
            min: -1.5,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'ribbon1Freq',
            label: 'Frequency Multiplier',
            description: 'Relative oscillation density for Ribbon 1',
            min: 0.2,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'ribbon2',
        title: 'Ribbon 2 · Lower Arch',
        right: 'Primary Arch',
        controls: [
          {
            paramKey: 'ribbon2Amp',
            label: 'Amplitude',
            description: 'Trough depth multiplier for the Lower Arch ribbon',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'ribbon2YOffset',
            label: 'Vertical Shift (Y)',
            description: 'Vertical offset for the Lower Arch ribbon',
            min: -1.5,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'ribbon2Freq',
            label: 'Frequency Multiplier',
            description: 'Relative oscillation density for Ribbon 2',
            min: 0.2,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'ribbon3',
        title: 'Ribbon 3 · Secondary Wave',
        right: 'Secondary Accent',
        controls: [
          {
            paramKey: 'ribbon3Amp',
            label: 'Amplitude',
            description: 'Wave amplitude multiplier for the violet accent ribbon',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'ribbon3YOffset',
            label: 'Vertical Shift (Y)',
            description: 'Vertical offset for the violet accent ribbon',
            min: -1.5,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'ribbon3Freq',
            label: 'Frequency Multiplier',
            description: 'Relative oscillation density for Ribbon 3',
            min: 0.2,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'ribbon4',
        title: 'Ribbon 4 · Counter-Braid',
        right: 'Counter-Braid',
        controls: [
          {
            paramKey: 'ribbon4Amp',
            label: 'Amplitude',
            description: 'Wave amplitude multiplier for the secondary counter-braid ribbon',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'ribbon4YOffset',
            label: 'Vertical Shift (Y)',
            description: 'Vertical offset for the counter-braid ribbon',
            min: -1.5,
            max: 1.5,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'ribbon4Freq',
            label: 'Frequency Multiplier',
            description: 'Relative oscillation density for Ribbon 4',
            min: 0.2,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
    ],
  },
  {
    id: 'ends',
    label: 'Ends & Tilt',
    sections: [
      {
        id: 'innerEnd',
        title: 'Inner End (Globe Socket)',
        right: 'Entry & Feather',
        controls: [
          {
            paramKey: 'innerExtension',
            label: 'Inner End Length',
            description: 'Extends inner tip inward towards or into the central globe',
            min: -2.0,
            max: 3.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'innerGap',
            label: 'Inner Gap Fine Offset',
            description: 'Fine horizontal clearance where ribbon enters the globe rim',
            min: -1.0,
            max: 1.0,
            step: 0.02,
            unit: 'u',
          },
          {
            paramKey: 'innerYOffset',
            label: 'Inner Height Offset (Y)',
            description: 'Raises or lowers the inner connection point',
            min: -2.0,
            max: 2.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'innerFade',
            label: 'Inner Tip Feather Fade',
            description: 'Smoothstep alpha fade distance at the inner globe entry',
            min: 0.01,
            max: 0.80,
            step: 0.01,
            unit: '',
          },
        ],
      },
      {
        id: 'outerEnd',
        title: 'Outer End (Wingtips)',
        right: 'Reach · Flutter · Flare',
        controls: [
          {
            paramKey: 'outerExtension',
            label: 'Outer End Length (Extension)',
            description: 'Extends outer wingtips further outward past screen borders',
            min: -2.0,
            max: 12.0,
            step: 0.10,
            unit: 'u',
          },
          {
            paramKey: 'outerXOffset',
            label: 'Outer X Fine Offset',
            description: 'Fine horizontal nudge of the outer wingtip boundary',
            min: -2.0,
            max: 2.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'outerYOffset',
            label: 'Outer Height Offset (Y)',
            description: 'Lifts or drops the outer wingtip elevation',
            min: -4.0,
            max: 4.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'outerZOffset',
            label: 'Outer Depth Offset (Z)',
            description: 'Shifts outer wingtip depth towards or away from camera',
            min: -3.0,
            max: 3.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'outerFlexibility',
            label: 'Outer Ends Flexibility',
            description: 'Staggered silk trail length & harmonic expansion at outer tips',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'outerFlare',
            label: 'Outer Ends Flare (Fan-Out)',
            description: 'Vertical separation & fan-out of ribbons at outer tips',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'outerFade',
            label: 'Outer Tip Soft Fade',
            description: 'Feather fade distance so outer tips dissolve smoothly',
            min: 0.0,
            max: 0.45,
            step: 0.01,
            unit: '',
          },
        ],
      },
      {
        id: 'globalTransform',
        title: 'Global Position & 3D Tilt',
        right: 'Offset & Rotation',
        controls: [
          {
            paramKey: 'xOffset',
            label: 'Horizontal Shift (X)',
            description: 'Moves the entire wing assembly inward or outward',
            min: -2.0,
            max: 2.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'yOffset',
            label: 'Vertical Shift (Y)',
            description: 'Moves the entire ribbon assembly up or down',
            min: -2.5,
            max: 2.5,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'zOffset',
            label: 'Depth Shift (Z)',
            description: 'Pushes the assembly towards or away from the camera',
            min: -3.0,
            max: 3.0,
            step: 0.05,
            unit: 'u',
          },
          {
            paramKey: 'tiltZ',
            label: '2D Tilt (Z-Rotation)',
            description: 'In-plane screen tilt angle',
            min: -60,
            max: 60,
            step: 1,
            unit: '°',
          },
          {
            paramKey: 'pitchX',
            label: '3D Pitch (X-Rotation)',
            description: 'Forward/backward 3D tilt angle',
            min: -60,
            max: 60,
            step: 1,
            unit: '°',
          },
          {
            paramKey: 'yawY',
            label: '3D Yaw (Y-Rotation)',
            description: 'Left/right 3D perspective yaw angle',
            min: -60,
            max: 60,
            step: 1,
            unit: '°',
          },
        ],
      },
    ],
  },
  {
    id: 'style',
    label: 'Glow',
    sections: [
      {
        id: 'luminance',
        title: 'Luminance & Opacity',
        right: 'Filaments & Halo',
        controls: [
          {
            paramKey: 'wireOpacity',
            label: 'Wire Opacity',
            description: 'Overall line opacity of hero ribbons and companion silk strands',
            min: 0.0,
            max: 2.0,
            step: 0.05,
            unit: 'x',
          },
          {
            paramKey: 'glowIntensity',
            label: 'Glow Intensity',
            description: 'Halo bloom, neural constellation brightness, and stardust glow',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
      {
        id: 'particles',
        title: 'Constellation & Beads',
        right: 'Nodes & Dots',
        controls: [
          {
            paramKey: 'nodeScale',
            label: 'Node & Bead Scale',
            description: 'Scale of neural constellation stars, mist, and beaded dot streams',
            min: 0.0,
            max: 3.0,
            step: 0.05,
            unit: 'x',
          },
        ],
      },
    ],
  },
]

export const TAB_KEYS_MAP = Object.fromEntries(
  CONTROLLER_TABS.map((tab) => [
    tab.id,
    tab.sections.flatMap((sec) => sec.controls.map((c) => c.paramKey)),
  ])
)

export const ALL_PARAM_KEYS = Object.keys(DEFAULT_SIDE_CONFIG)
export const SPEED_KEYS = Object.keys(DEFAULT_ANIMATION_SPEEDS)
export const SPEED_QUICK_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3]
export const WAVE_FREEZE_MARKS = [0, 0.25, 0.5, 0.75].map(fraction => Number((FLOW_PERIOD * fraction).toFixed(1)))
export const ANIMATION_SPEED_SPECS = [
  {
    sectionId: 'waveAnimSpeed',
    paramKey: 'waveSpeed',
    title: 'Wave Animation Speed',
    label: 'Wave Speed Multiplier',
    description: 'Controls playback rate of ribbon flow, silk filaments, stardust, and pocket travel',
    baseCycleSeconds: FLOW_PERIOD || 4.0,
    cycleLabel: 'cycle',
  },
  {
    sectionId: 'neuralAnimSpeed',
    paramKey: 'neuralSpeed',
    title: 'Travelling Signal Speed',
    label: 'Signal Speed Multiplier',
    description: 'Controls travelling pulses and arrival flashes',
    baseCycleSeconds: SIGNAL_CYCLE_SECONDS / NEURAL_TIME_SCALE,
    cycleLabel: 'signal loop',
  },
  {
    sectionId: 'nodeWanderSpeed',
    paramKey: 'nodeWanderSpeed',
    title: 'Node Wander Speed',
    label: 'Wander Speed Multiplier',
    description: 'Controls how fast nodes drift along their orbits',
  },
]

export function formatCycleLabel(baseSeconds, speed, isPaused, suffix) {
  if (isPaused) return 'Paused'
  if (speed <= 0.001) return 'Frozen (0.00x)'
  if (baseSeconds === undefined) return `${speed.toFixed(2)}x`
  return `${(baseSeconds / speed).toFixed(baseSeconds >= 10 ? 1 : 2)}s ${suffix}`
}

function normalizeZero(n) {
  return Math.abs(n) < 1e-9 ? 0 : n
}

export function formatSliderValue(val, step) {
  const clean = normalizeZero(Number(val))
  if (!Number.isFinite(clean)) return '0'
  if (Number.isInteger(step)) return String(Math.round(clean))
  return clean.toFixed(2)
}

export function snapToStep(val, min, max, step) {
  const clamped = Math.max(min, Math.min(max, val))
  if (Number.isInteger(step)) return Math.round(clamped)
  const decimals = (String(step).split('.')[1] || '').length
  const snapped = min + Math.round((clamped - min) / step) * step
  return normalizeZero(Number(Math.max(min, Math.min(max, snapped)).toFixed(Math.max(2, decimals))))
}

export function isParamModified(config, key) {
  const val = config[key] ?? DEFAULT_SIDE_CONFIG[key]
  return Math.abs(val - DEFAULT_SIDE_CONFIG[key]) > 0.001
}

export function clampPositionToViewport(x, y, width, height) {
  if (typeof window === 'undefined') return { x, y }
  const margin = 10
  const maxX = Math.max(margin, window.innerWidth - width - margin)
  const maxY = Math.max(margin, window.innerHeight - height - margin)
  return {
    x: Math.max(margin, Math.min(maxX, x)),
    y: Math.max(margin, Math.min(maxY, y)),
  }
}

export const CATEGORIES = [
  ...CONTROLLER_TABS,
  { id: 'speed', label: 'Speed' },
  { id: 'json', label: 'JSON' },
]

export function getModifiedCounts({ leftConfig, rightConfig, linkSides, animationSpeeds }, currentConfig) {
  const speed = SPEED_KEYS.filter(key =>
    Math.abs((animationSpeeds?.[key] ?? DEFAULT_ANIMATION_SPEEDS[key]) - DEFAULT_ANIMATION_SPEEDS[key]) > 0.001
  ).length
  const count = (config, keys) => keys.filter(key => isParamModified(config, key)).length
  const total = count(leftConfig, ALL_PARAM_KEYS) + (linkSides ? 0 : count(rightConfig, ALL_PARAM_KEYS)) + speed
  const tabs = { speed }
  for (const [id, keys] of Object.entries(TAB_KEYS_MAP)) tabs[id] = count(currentConfig, keys)
  return { total, tabs }
}
