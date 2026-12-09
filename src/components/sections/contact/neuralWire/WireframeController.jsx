import { useState, useCallback, useRef, useEffect, useMemo, memo } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GripVertical,
  Maximize2,
  Minus,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import {
  useWireframeConfig,
  DEFAULT_SIDE_CONFIG,
  DEFAULT_ANIMATION_SPEEDS,
  PRESETS,
} from './WireframeConfigContext'
import {
  isWaveAnimationPaused,
  setWaveAnimationPaused,
  seekWaveAnimationTime,
  currentWaveAnimationTime,
  FLOW_PERIOD,
  NEURAL_TIME_SCALE,
  isNeuralAnimationPaused,
  setNeuralAnimationPaused,
  seekNeuralAnimationTime,
  getNeuralScrubberPhase,
  currentNeuralAnimationTime,
  SIGNAL_CYCLE_SECONDS,
} from './animationContract'

/* ─── Thin scrollbar & theme accent helpers injected once ─────────────── */
const SCROLLBAR_STYLE = `
  .wf-scroll::-webkit-scrollbar { width: 5px; }
  .wf-scroll::-webkit-scrollbar-track { background: transparent; }
  .wf-scroll::-webkit-scrollbar-thumb {
    background: color-mix(in srgb, var(--accent, #22d3ee) 32%, transparent);
    border-radius: 10px;
  }
  .wf-scroll::-webkit-scrollbar-thumb:hover {
    background: color-mix(in srgb, var(--accent-hover, #38bdf8) 62%, transparent);
  }
  .wf-scroll {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--accent, #22d3ee) 32%, transparent) transparent;
  }

  .wf-scroll-x::-webkit-scrollbar { height: 4px; width: 4px; }
  .wf-scroll-x::-webkit-scrollbar-track { background: rgba(255,255,255,0.02); border-radius: 4px; }
  .wf-scroll-x::-webkit-scrollbar-thumb {
    background: color-mix(in srgb, var(--accent, #22d3ee) 36%, transparent);
    border-radius: 4px;
  }
  .wf-scroll-x::-webkit-scrollbar-thumb:hover {
    background: color-mix(in srgb, var(--accent-hover, #38bdf8) 68%, transparent);
  }
  .wf-scroll-x {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--accent, #22d3ee) 36%, transparent) transparent;
  }

  .wf-accent-text { color: var(--accent-hover, #67e8f9); }
  .wf-accent-bg-soft { background: color-mix(in srgb, var(--accent, #06b6d4) 14%, transparent); }
  .wf-accent-border-soft { border-color: color-mix(in srgb, var(--accent, #06b6d4) 32%, transparent); }
  .wf-accent-pill-active {
    background: color-mix(in srgb, var(--accent, #06b6d4) 22%, transparent);
    border-color: color-mix(in srgb, var(--accent-hover, #22d3ee) 58%, transparent);
    color: var(--accent-hover, #a5f3fc);
  }
  .wf-accent-tab-active {
    border-color: var(--accent-hover, #22d3ee);
    color: var(--accent-hover, #67e8f9);
    background: rgba(255,255,255,0.04);
  }
  .wf-range { accent-color: var(--accent-hover, #22d3ee); }
`
let _styleInjected = false
function injectScrollbarStyle() {
  if (_styleInjected || typeof document === 'undefined') return
  _styleInjected = true
  const s = document.createElement('style')
  s.textContent = SCROLLBAR_STYLE
  document.head.appendChild(s)
}

/* ─── Single-source-of-truth parameter schema (47 unique params, 0 duplicates) ─── */
const CONTROLLER_TABS = [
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

const TAB_KEYS_MAP = Object.fromEntries(
  CONTROLLER_TABS.map((tab) => [
    tab.id,
    tab.sections.flatMap((sec) => sec.controls.map((c) => c.paramKey)),
  ])
)

const ALL_PARAM_KEYS = Object.keys(DEFAULT_SIDE_CONFIG)
const SPEED_KEYS = Object.keys(DEFAULT_ANIMATION_SPEEDS)
const SPEED_QUICK_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3]
const WAVE_FREEZE_MARKS = [0, 0.25, 0.5, 0.75].map(fraction => Number((FLOW_PERIOD * fraction).toFixed(1)))
const ANIMATION_SPEED_SPECS = [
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

function formatCycleLabel(baseSeconds, speed, isPaused, suffix) {
  if (isPaused) return 'Paused'
  if (speed <= 0.001) return 'Frozen (0.00x)'
  if (baseSeconds === undefined) return `${speed.toFixed(2)}x`
  return `${(baseSeconds / speed).toFixed(baseSeconds >= 10 ? 1 : 2)}s ${suffix}`
}

function normalizeZero(n) {
  return Math.abs(n) < 1e-9 ? 0 : n
}

function formatSliderValue(val, step) {
  const clean = normalizeZero(Number(val))
  if (!Number.isFinite(clean)) return '0'
  if (Number.isInteger(step)) return String(Math.round(clean))
  return clean.toFixed(2)
}

function snapToStep(val, min, max, step) {
  const clamped = Math.max(min, Math.min(max, val))
  if (Number.isInteger(step)) return Math.round(clamped)
  const decimals = (String(step).split('.')[1] || '').length
  const snapped = min + Math.round((clamped - min) / step) * step
  return normalizeZero(Number(Math.max(min, Math.min(max, snapped)).toFixed(Math.max(2, decimals))))
}

function isParamModified(config, key) {
  const val = config[key] ?? DEFAULT_SIDE_CONFIG[key]
  return Math.abs(val - DEFAULT_SIDE_CONFIG[key]) > 0.001
}

function clampPositionToViewport(x, y, width, height) {
  if (typeof window === 'undefined') return { x, y }
  const margin = 10
  const maxX = Math.max(margin, window.innerWidth - width - margin)
  const maxY = Math.max(margin, window.innerHeight - height - margin)
  return {
    x: Math.max(margin, Math.min(maxX, x)),
    y: Math.max(margin, Math.min(maxY, y)),
  }
}

/* ─── Collapsible Section Container ──────────────────────────────────── */
function ControlSection({
  title,
  right,
  modifiedCount = 0,
  isCollapsed,
  onToggleCollapse,
  onResetSection,
  children,
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1.5 wf-accent-bg-soft border-b wf-accent-border-soft">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex items-center gap-1.5 text-left flex-1 min-w-0 group"
          aria-expanded={!isCollapsed}
        >
          <span className="wf-accent-text opacity-80 group-hover:opacity-100 transition-transform duration-150 inline-flex items-center justify-center w-3">
            {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider wf-accent-text truncate">
            {title}
          </span>
          {modifiedCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full wf-accent-pill-active border text-[9px] font-mono shrink-0">
              {modifiedCount}
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          {right && <span className="text-[9px] text-neutral-400 hidden sm:inline">{right}</span>}
          {modifiedCount > 0 && (
            <button
              type="button"
              onClick={onResetSection}
              title={`Reset ${title} to defaults`}
              className="p-1 rounded bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
      {!isCollapsed && <div className="p-1 space-y-0.5">{children}</div>}
    </div>
  )
}

/**
 * Smooth horizontal scroll container supporting:
 * 1. Mouse wheel horizontal scrolling (deltaY -> horizontal)
 * 2. Click-and-drag grab-to-scroll
 * 3. Left & Right chevron buttons
 * 4. ResizeObserver + MutationObserver to keep chevron visibility synced
 */
function HorizontalScrollContainer({ children, className = '' }) {
  const scrollRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const isDraggingRef = useRef(false)
  const dragInfoRef = useRef({ startX: 0, scrollLeft: 0, hasMoved: false })

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })
    window.addEventListener('resize', updateScrollState)

    const mo = new MutationObserver(updateScrollState)
    mo.observe(el, { childList: true, subtree: true })

    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollState)
      ro.observe(el)
    }

    return () => {
      el.removeEventListener('scroll', updateScrollState)
      window.removeEventListener('resize', updateScrollState)
      mo.disconnect()
      ro?.disconnect()
    }
  }, [updateScrollState])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const handleWheel = (e) => {
      e.stopPropagation()
      e.preventDefault()
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      el.scrollLeft += delta
      updateScrollState()
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [updateScrollState])

  const handlePointerDown = (e) => {
    if (e.button !== 0) return
    const el = scrollRef.current
    if (!el) return

    isDraggingRef.current = true
    dragInfoRef.current = {
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      hasMoved: false,
    }

    const onPointerMove = (ev) => {
      if (!isDraggingRef.current) return
      const dx = ev.clientX - dragInfoRef.current.startX
      if (Math.abs(dx) > 3) {
        dragInfoRef.current.hasMoved = true
      }
      el.scrollLeft = dragInfoRef.current.scrollLeft - dx
      updateScrollState()
    }

    const onPointerEnd = () => {
      isDraggingRef.current = false
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
  }

  const handleClickCapture = (e) => {
    if (dragInfoRef.current.hasMoved) {
      e.stopPropagation()
      e.preventDefault()
      dragInfoRef.current.hasMoved = false
    }
  }

  const scrollByDelta = (dx) => {
    scrollRef.current?.scrollBy({ left: dx, behavior: 'smooth' })
  }

  return (
    <div className="relative group/hscroll w-full overflow-hidden">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByDelta(-140)}
          className="absolute left-0 top-0 bottom-0 z-20 w-6 flex items-center justify-center bg-gradient-to-r from-neutral-950 via-neutral-950/90 to-transparent wf-accent-text hover:text-white font-bold text-sm transition-all"
          title="Scroll left"
        >
          ‹
        </button>
      )}

      <div
        ref={scrollRef}
        onPointerDown={handlePointerDown}
        onClickCapture={handleClickCapture}
        data-scroll-x="true"
        className={`wf-scroll-x overflow-x-auto cursor-grab active:cursor-grabbing select-none ${className}`}
      >
        {children}
      </div>

      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByDelta(140)}
          className="absolute right-0 top-0 bottom-0 z-20 w-6 flex items-center justify-center bg-gradient-to-l from-neutral-950 via-neutral-950/90 to-transparent wf-accent-text hover:text-white font-bold text-sm transition-all"
          title="Scroll right"
        >
          ›
        </button>
      )}
    </div>
  )
}

/**
 * Clean numeric slider control row with direct click-to-type precision editing
 */
function ControlSlider({
  label,
  description,
  paramKey,
  min,
  max,
  step = 0.05,
  unit = '',
  value,
  defaultValue,
  onChange,
  onReset,
}) {
  const displayVal = value !== undefined && value !== null ? value : defaultValue
  const isChanged = Math.abs(displayVal - defaultValue) > 0.001
  const [isEditing, setIsEditing] = useState(false)
  const [tempVal, setTempVal] = useState('')

  const handleStartEdit = () => {
    setTempVal(formatSliderValue(displayVal, step))
    setIsEditing(true)
  }

  const handleCommitEdit = () => {
    setIsEditing(false)
    const parsed = parseFloat(tempVal)
    if (Number.isFinite(parsed)) {
      const snapped = snapToStep(parsed, min, max, step)
      onChange(paramKey, snapped)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleCommitEdit()
    } else if (e.key === 'Escape') {
      setIsEditing(false)
    }
  }

  return (
    <div className="flex flex-col gap-1 py-1.5 px-2 rounded-lg transition-colors hover:bg-white/[0.03]">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium text-neutral-200 truncate">{label}</span>
          {isChanged && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--accent-hover, #22d3ee)' }}
              title="Modified from default"
            />
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isEditing ? (
            <input
              id={`wf-num-${paramKey}`}
              name={`${paramKey}-num`}
              type="number"
              value={tempVal}
              onChange={(e) => setTempVal(e.target.value)}
              onBlur={handleCommitEdit}
              onKeyDown={handleKeyDown}
              autoFocus
              min={min}
              max={max}
              step={step}
              className="w-16 px-1 py-0.5 text-[11px] font-mono rounded bg-black/80 border wf-accent-border-soft wf-accent-text text-right focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={handleStartEdit}
              title="Click to type exact value"
              className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 wf-accent-text min-w-[48px] text-right tabular-nums transition-colors cursor-text"
            >
              {formatSliderValue(displayVal, step)}
              {unit}
            </button>
          )}
          {isChanged && (
            <button
              type="button"
              onClick={() => onReset(paramKey, defaultValue)}
              title="Reset parameter to default"
              className="text-neutral-500 hover:text-white p-1 rounded transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
      {description && (
        <span className="text-[10px] text-neutral-500 leading-tight">{description}</span>
      )}
      <input
        id={`wf-range-${paramKey}`}
        name={paramKey}
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={displayVal}
        onChange={(e) => onChange(paramKey, parseFloat(e.target.value))}
        className="wf-range w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer focus:outline-none mt-0.5"
      />
      <div className="flex justify-between text-[9px] text-neutral-600 px-0.5">
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  )
}

export default memo(function WireframeController({ isInView = true }) {
  const {
    leftConfig,
    rightConfig,
    animationSpeeds,
    linkSides,
    activeSideTab,
    setSideMode,
    activePresetKey,
    updateParam,
    updateAnimationSpeed,
    resetAnimationSpeeds,
    resetParams,
    applyPreset,
    resetToDefaults,
    saveToLocalStorage,
    copyConfigJson,
    loadCustomJson,
  } = useWireframeConfig()

  // Start in sleek Minimize Mode by default so the Contact scene remains unobstructed on load
  const [isOpen, setIsOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState('structure')
  const [collapsedSections, setCollapsedSections] = useState({})
  const [copyStatus, setCopyStatus] = useState(null) // null | 'copied' | 'error'
  const [saveFeedback, setSaveFeedback] = useState(false)
  const [pasteInput, setPasteInput] = useState('')
  const [pasteStatus, setPasteStatus] = useState(null) // null | { type: 'error' | 'success', message: string }

  const copyTimerRef = useRef(null)
  const saveTimerRef = useRef(null)
  const pasteTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      clearTimeout(copyTimerRef.current)
      clearTimeout(saveTimerRef.current)
      clearTimeout(pasteTimerRef.current)
    }
  }, [])

  // ── SEPARATE PAUSE / FREEZE ANIMATION STATES (Waves vs Neural Network) ──
  const [isWavePaused, setIsWavePaused] = useState(() => isWaveAnimationPaused)
  const [waveFreezeTime, setWaveFreezeTime] = useState(() =>
    snapToStep(currentWaveAnimationTime % (FLOW_PERIOD || 4.0), 0, FLOW_PERIOD || 4.0, 0.05)
  )
  const [isNeuralPaused, setIsNeuralPaused] = useState(() => isNeuralAnimationPaused)
  const [neuralFreezeTime, setNeuralFreezeTime] = useState(() =>
    snapToStep(getNeuralScrubberPhase(currentNeuralAnimationTime), 0, SIGNAL_CYCLE_SECONDS, 0.2)
  )

  useEffect(() => {
    const wavePeriod = FLOW_PERIOD || 4.0
    const neuralPeriod = SIGNAL_CYCLE_SECONDS || 24.0

    const handleWavePauseChange = (e) => {
      const paused = Boolean(e.detail?.paused)
      setIsWavePaused(paused)
      if (paused && typeof e.detail?.time === 'number') {
        setWaveFreezeTime(snapToStep(e.detail.time % wavePeriod, 0, wavePeriod, 0.05))
      }
    }
    const handleWaveSeekChange = (e) => {
      if (typeof e.detail?.time === 'number') {
        setWaveFreezeTime(snapToStep(e.detail.time % wavePeriod, 0, wavePeriod, 0.05))
      }
    }
    const handleNeuralPauseChange = (e) => {
      const paused = Boolean(e.detail?.paused)
      setIsNeuralPaused(paused)
      if (paused && Number.isFinite(e.detail?.time)) {
        setNeuralFreezeTime(snapToStep(getNeuralScrubberPhase(e.detail.time), 0, neuralPeriod, 0.2))
      }
    }
    const handleNeuralSeekChange = (e) => {
      if (Number.isFinite(e.detail?.time)) {
        setNeuralFreezeTime(snapToStep(getNeuralScrubberPhase(e.detail.time), 0, neuralPeriod, 0.2))
      }
    }

    window.addEventListener('wave-animation-pause-change', handleWavePauseChange)
    window.addEventListener('wave-animation-seek', handleWaveSeekChange)
    window.addEventListener('neural-animation-pause-change', handleNeuralPauseChange)
    window.addEventListener('neural-animation-seek', handleNeuralSeekChange)
    return () => {
      window.removeEventListener('wave-animation-pause-change', handleWavePauseChange)
      window.removeEventListener('wave-animation-seek', handleWaveSeekChange)
      window.removeEventListener('neural-animation-pause-change', handleNeuralPauseChange)
      window.removeEventListener('neural-animation-seek', handleNeuralSeekChange)
    }
  }, [])

  const toggleWavePause = useCallback(() => {
    const next = !isWavePaused
    setIsWavePaused(next)
    setWaveAnimationPaused(next)
  }, [isWavePaused])

  const handleWaveSeek = useCallback((time) => {
    const period = FLOW_PERIOD || 4.0
    const t = Math.max(0, Math.min(period, Number(time)))
    setWaveFreezeTime(t)
    seekWaveAnimationTime(t)
  }, [])

  const toggleNeuralPause = useCallback(() => {
    const next = !isNeuralPaused
    setIsNeuralPaused(next)
    setNeuralAnimationPaused(next)
  }, [isNeuralPaused])

  const handleNeuralSeek = useCallback((time) => {
    if (!Number.isFinite(time)) return
    const period = SIGNAL_CYCLE_SECONDS || 24.0
    const t = Math.max(0, Math.min(period, time))
    setNeuralFreezeTime(t)
    seekNeuralAnimationTime(t)
  }, [])

  // ── DRAGGABLE PANEL & PILL POSITION STATE ──
  const [panelPos, setPanelPos] = useState(null) // null = docked bottom-left
  const [isDraggingPanel, setIsDraggingPanel] = useState(false)
  const panelRef = useRef(null)
  const pillRef = useRef(null)
  const pillDragMovedRef = useRef(false)
  const dragStartRef = useRef({ startMouseX: 0, startMouseY: 0, startPanelX: 0, startPanelY: 0 })

  // ── RESIZABLE PANEL ──
  const [panelWidth, setPanelWidth] = useState(390)
  const [panelHeight, setPanelHeight] = useState(null) // null = auto
  const isResizingRef = useRef(false)
  const resizeStartRef = useRef({ mx: 0, my: 0, w: 390, h: 520, left: 0, top: 0 })

  const handleResizePointerDown = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()
    isResizingRef.current = true
    const rect = panelRef.current?.getBoundingClientRect()
    const anchorX = panelPos ? panelPos.x : (rect ? rect.left : 16)
    const anchorY = panelPos ? panelPos.y : (rect ? rect.top : 100)

    if (!panelPos && rect) {
      setPanelPos({ x: rect.left, y: rect.top })
    }

    resizeStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      w: rect ? rect.width : panelWidth,
      h: rect ? rect.height : 520,
      left: anchorX,
      top: anchorY,
    }

    const onMove = (ev) => {
      if (!isResizingRef.current) return
      const dw = ev.clientX - resizeStartRef.current.mx
      const dh = ev.clientY - resizeStartRef.current.my
      const maxAvailableW = Math.max(300, Math.min(620, window.innerWidth - resizeStartRef.current.left - 12))
      const maxAvailableH = Math.max(280, window.innerHeight - resizeStartRef.current.top - 12)
      setPanelWidth(Math.max(300, Math.min(maxAvailableW, resizeStartRef.current.w + dw)))
      setPanelHeight(Math.max(280, Math.min(maxAvailableH, resizeStartRef.current.h + dh)))
    }

    const onEnd = () => {
      isResizingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }, [panelPos, panelWidth])

  // Inject scrollbar style once
  useEffect(() => {
    injectScrollbarStyle()
  }, [])

  const scrollContainerRef = useRef(null)

  // Auto-scroll active tab button into view when switching tabs
  useEffect(() => {
    if (!isOpen || !panelRef.current) return
    const activeBtn = panelRef.current.querySelector(`[data-tab-id="${activeCategory}"]`)
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [activeCategory, isOpen])

  // Keep floating position clamped inside viewport on window resize
  useEffect(() => {
    if (!panelPos) return
    const handleViewportResize = () => {
      const el = isOpen ? panelRef.current : pillRef.current
      const w = el ? el.offsetWidth : (isOpen ? panelWidth : 240)
      const h = el ? el.offsetHeight : (isOpen ? (panelHeight || 520) : 44)
      setPanelPos((prev) => (prev ? clampPositionToViewport(prev.x, prev.y, w, h) : null))
    }
    window.addEventListener('resize', handleViewportResize)
    return () => window.removeEventListener('resize', handleViewportResize)
  }, [panelPos, isOpen, panelWidth, panelHeight])

  // ── MOUSE WHEEL SCROLL ISOLATION (relies on data-lenis-prevent without mutating global Lenis) ──
  useEffect(() => {
    if (!isOpen || !isInView) return

    const panel = panelRef.current
    if (!panel) return

    const handleWheel = (e) => {
      if (e.target.closest('[data-scroll-x="true"]')) {
        return
      }

      const textBlock = e.target.closest('pre, textarea')
      if (textBlock) {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
          e.stopPropagation()
          e.preventDefault()
          textBlock.scrollLeft += e.deltaX || e.deltaY
          return
        }
        if (textBlock.scrollHeight > textBlock.clientHeight) {
          e.stopPropagation()
          return
        }
      }

      if (scrollContainerRef.current) {
        e.stopPropagation()
        e.preventDefault()
        scrollContainerRef.current.scrollTop += e.deltaY
      }
    }

    panel.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      panel.removeEventListener('wheel', handleWheel)
    }
  }, [isOpen, isInView])

  // Current config being edited
  const currentConfig = linkSides
    ? leftConfig
    : (activeSideTab === 'right' ? rightConfig : leftConfig)

  const speedModifiedCount = useMemo(
    () =>
      SPEED_KEYS.reduce(
        (acc, k) =>
          acc + (Math.abs((animationSpeeds?.[k] ?? DEFAULT_ANIMATION_SPEEDS[k]) - DEFAULT_ANIMATION_SPEEDS[k]) > 0.001 ? 1 : 0),
        0
      ),
    [animationSpeeds]
  )

  const totalModifiedCount = useMemo(() => {
    const leftEdits = ALL_PARAM_KEYS.reduce((acc, k) => acc + (isParamModified(leftConfig, k) ? 1 : 0), 0)
    const wingEdits = linkSides
      ? leftEdits
      : leftEdits + ALL_PARAM_KEYS.reduce((acc, k) => acc + (isParamModified(rightConfig, k) ? 1 : 0), 0)
    return wingEdits + speedModifiedCount
  }, [leftConfig, rightConfig, linkSides, speedModifiedCount])

  // Live modification counts per tab for active wing + speeds
  const tabModifiedCounts = useMemo(() => {
    const counts = {}
    for (const [tabId, keys] of Object.entries(TAB_KEYS_MAP)) {
      counts[tabId] = keys.reduce((acc, k) => acc + (isParamModified(currentConfig, k) ? 1 : 0), 0)
    }
    counts.speed = speedModifiedCount
    return counts
  }, [currentConfig, speedModifiedCount])

  const handleSpeedReset = useCallback((key) => {
    resetAnimationSpeeds([key])
  }, [resetAnimationSpeeds])

  const handleSliderChange = useCallback((key, val) => {
    updateParam(key, val)
  }, [updateParam])

  const handleSliderReset = useCallback((key, defaultVal) => {
    updateParam(key, defaultVal)
  }, [updateParam])

  const toggleSectionCollapse = useCallback((sectionId) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }))
  }, [])

  const handleCopy = useCallback(async () => {
    const success = await copyConfigJson()
    clearTimeout(copyTimerRef.current)
    setCopyStatus(success ? 'copied' : 'error')
    copyTimerRef.current = setTimeout(() => setCopyStatus(null), 2200)
  }, [copyConfigJson])

  const handleSave = useCallback(() => {
    const success = saveToLocalStorage()
    if (success) {
      clearTimeout(saveTimerRef.current)
      setSaveFeedback(true)
      saveTimerRef.current = setTimeout(() => setSaveFeedback(false), 2200)
    }
  }, [saveToLocalStorage])

  const handleLoadJson = useCallback(() => {
    if (!pasteInput.trim()) return
    const success = loadCustomJson(pasteInput)
    clearTimeout(pasteTimerRef.current)
    if (success) {
      setPasteInput('')
      setPasteStatus({ type: 'success', message: 'Configuration applied successfully.' })
      pasteTimerRef.current = setTimeout(() => setPasteStatus(null), 2500)
    } else {
      setPasteStatus({
        type: 'error',
        message: 'Invalid JSON or no recognized wave parameters found.',
      })
    }
  }, [pasteInput, loadCustomJson])

  // ── HEADER DRAG HANDLER (Expanded mode) ──
  const handleHeaderPointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('input')) return
    e.preventDefault()

    const rect = panelRef.current?.getBoundingClientRect()
    const currentX = panelPos ? panelPos.x : (rect ? rect.left : 24)
    const currentY = panelPos ? panelPos.y : (rect ? rect.top : window.innerHeight - 560)

    dragStartRef.current = {
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startPanelX: currentX,
      startPanelY: currentY,
    }

    setIsDraggingPanel(true)
  }

  useEffect(() => {
    if (!isDraggingPanel) return

    const handlePointerMove = (e) => {
      const deltaX = e.clientX - dragStartRef.current.startMouseX
      const deltaY = e.clientY - dragStartRef.current.startMouseY
      const newX = dragStartRef.current.startPanelX + deltaX
      const newY = dragStartRef.current.startPanelY + deltaY

      const w = panelRef.current ? panelRef.current.offsetWidth : 390
      const h = panelRef.current ? panelRef.current.offsetHeight : 520
      setPanelPos(clampPositionToViewport(newX, newY, w, h))
    }

    const handlePointerEnd = () => {
      setIsDraggingPanel(false)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerEnd)
    window.addEventListener('pointercancel', handlePointerEnd)
    window.addEventListener('blur', handlePointerEnd)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerEnd)
      window.removeEventListener('pointercancel', handlePointerEnd)
      window.removeEventListener('blur', handlePointerEnd)
    }
  }, [isDraggingPanel])

  // ── MINIMIZED PILL DRAG + EXPAND HANDLERS ──
  const handlePillPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('[data-pill-action]')) return
    const rect = pillRef.current?.getBoundingClientRect()
    if (!rect) return

    pillDragMovedRef.current = false
    const startX = e.clientX
    const startY = e.clientY
    const originX = panelPos ? panelPos.x : rect.left
    const originY = panelPos ? panelPos.y : rect.top
    const pillW = rect.width
    const pillH = rect.height

    const onMove = (ev) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!pillDragMovedRef.current && Math.hypot(dx, dy) > 4) {
        pillDragMovedRef.current = true
      }
      if (pillDragMovedRef.current) {
        setPanelPos(clampPositionToViewport(originX + dx, originY + dy, pillW, pillH))
      }
    }

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      if (pillDragMovedRef.current) {
        setTimeout(() => {
          pillDragMovedRef.current = false
        }, 0)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  const handleExpandFromMinimized = useCallback(() => {
    if (pillDragMovedRef.current) {
      pillDragMovedRef.current = false
      return
    }
    if (panelPos && typeof window !== 'undefined') {
      const estW = Math.min(panelWidth, window.innerWidth * 0.9)
      const estH = panelHeight || Math.min(620, window.innerHeight - 36)
      setPanelPos(clampPositionToViewport(panelPos.x, panelPos.y, estW, estH))
    }
    setIsOpen(true)
  }, [panelPos, panelWidth, panelHeight])

  const handleMinimize = useCallback(() => {
    if (panelPos && typeof window !== 'undefined') {
      setPanelPos((prev) => (prev ? clampPositionToViewport(prev.x, prev.y, 260, 44) : null))
    }
    setIsOpen(false)
  }, [panelPos])

  const visibilityClass = isInView
    ? 'opacity-100 pointer-events-auto translate-y-0'
    : 'opacity-0 pointer-events-none translate-y-2'

  const anyPaused = isWavePaused || isNeuralPaused
  const pausedStatusLabel =
    isWavePaused && isNeuralPaused
      ? 'All Paused'
      : isWavePaused
        ? 'Waves Paused'
        : isNeuralPaused
          ? 'Neural Paused'
          : null

  const renderWithPortal = (node) =>
    typeof document !== 'undefined' ? createPortal(node, document.body) : node

  // ── MINIMIZED MODE (Sleek floating pill docked bottom-left, clear of right FABs) ──
  if (!isOpen) {
    return renderWithPortal(
      <div
        ref={pillRef}
        onPointerDown={handlePillPointerDown}
        style={{
          touchAction: 'none',
          ...(panelPos
            ? {
              left: `${panelPos.x}px`,
              top: `${panelPos.y}px`,
              right: 'auto',
              bottom: 'auto',
            }
            : {}),
        }}
        className={`fixed ${!panelPos ? 'bottom-6 left-4 md:bottom-8 md:left-8' : ''} z-[60] max-w-[92vw] select-none transition-[opacity,transform] duration-200 ${visibilityClass}`}
      >
        <div
          style={{
            borderColor: anyPaused ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-glow)',
            boxShadow: anyPaused
              ? '0 8px 32px rgba(245, 158, 11, 0.2)'
              : '0 8px 32px var(--accent-glow)',
          }}
          className="flex items-center rounded-full bg-neutral-950/90 backdrop-blur-xl border text-white overflow-hidden"
        >
          {/* First button is always the primary expand control */}
          <button
            type="button"
            onClick={handleExpandFromMinimized}
            title="Expand Side Ribbon Controls (drag pill to reposition)"
            className="group flex items-center gap-2 pl-3.5 pr-2.5 py-2 text-left hover:bg-white/[0.06] transition-colors cursor-pointer min-w-0"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {!anyPaused && (
                <span
                  className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                  style={{ backgroundColor: 'var(--accent-hover)' }}
                />
              )}
              <span
                className="relative inline-flex rounded-full h-2.5 w-2.5"
                style={{ backgroundColor: anyPaused ? '#f59e0b' : 'var(--accent)' }}
              />
            </span>
            <span className="text-xs font-medium tracking-wide text-neutral-200 group-hover:text-white whitespace-nowrap truncate">
              Side Ribbon Controls
            </span>
            {pausedStatusLabel && (
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[9px] font-mono text-amber-300 shrink-0">
                {pausedStatusLabel}
              </span>
            )}
            {totalModifiedCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full wf-accent-pill-active border text-[9px] font-mono shrink-0">
                {totalModifiedCount}
              </span>
            )}
            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
          </button>

          {/* Separate inline Pause/Resume buttons for Waves and Neural Network */}
          <button
            type="button"
            data-pill-action="wave"
            onClick={toggleWavePause}
            title={isWavePaused ? 'Resume waves animation' : 'Pause waves animation'}
            aria-label={isWavePaused ? 'Resume waves animation' : 'Pause waves animation'}
            className={`px-2.5 py-2 border-l border-white/10 inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${isWavePaused
              ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
              : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
              }`}
          >
            {isWavePaused ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5" />}
            <span>Waves</span>
          </button>

          <button
            type="button"
            data-pill-action="neural"
            onClick={toggleNeuralPause}
            title={isNeuralPaused ? 'Resume neural network animation' : 'Pause neural network animation'}
            aria-label={isNeuralPaused ? 'Resume neural network animation' : 'Pause neural network animation'}
            className={`px-2.5 pr-3 py-2 border-l border-white/10 inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${isNeuralPaused
              ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
              : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
              }`}
          >
            {isNeuralPaused ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5" />}
            <span>Neural</span>
          </button>
        </div>
      </div>
    )
  }

  // ── EXPANDED MODE ──
  const activeTabSchema = CONTROLLER_TABS.find((t) => t.id === activeCategory)

  return renderWithPortal(
    <div
      ref={panelRef}
      data-lenis-prevent
      style={{
        ...(panelPos
          ? {
            left: `${panelPos.x}px`,
            top: `${panelPos.y}px`,
            right: 'auto',
            bottom: 'auto',
            width: `${panelWidth}px`,
            maxHeight: panelHeight ? `${panelHeight}px` : 'min(620px, calc(100vh - 32px))',
            ...(panelHeight ? { height: `${panelHeight}px` } : {}),
          }
          : {
            width: `${panelWidth}px`,
            maxHeight: panelHeight ? `${panelHeight}px` : 'min(620px, calc(100vh - 48px))',
            ...(panelHeight ? { height: `${panelHeight}px` } : {}),
          }),
        ...(isDraggingPanel
          ? {
            borderColor: 'var(--border-glow)',
            boxShadow: '0 20px 60px var(--accent-glow)',
          }
          : {}),
      }}
      className={`fixed ${!panelPos ? 'bottom-6 left-4 md:bottom-8 md:left-8' : ''} z-[60] max-w-[92vw] flex flex-col bg-neutral-950/92 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-[0_12px_48px_rgba(0,0,0,0.85)] text-white overflow-hidden select-none font-sans transition-[opacity,transform,box-shadow] duration-200 ${visibilityClass}`}
    >
      {/* ── DRAGGABLE HEADER ── */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={(e) => {
          if (!e.target.closest('button') && !e.target.closest('input')) handleMinimize()
        }}
        style={{ touchAction: 'none' }}
        className={`flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] cursor-grab active:cursor-grabbing select-none shrink-0 ${isDraggingPanel ? 'wf-accent-bg-soft' : ''
          }`}
        title="Drag header to move · Double-click to minimize"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripVertical className="w-3.5 h-3.5 text-neutral-500 shrink-0" title="Drag Handle" />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold tracking-wide text-white flex items-center gap-1.5 truncate">
              <span>Side Ribbon Controls</span>
              {panelPos && (
                <span className="text-[9px] wf-accent-text font-normal px-1.5 py-0.2 rounded wf-accent-bg-soft border wf-accent-border-soft">
                  Floating
                </span>
              )}
            </h3>
            <p className="text-[10px] text-neutral-400 leading-none mt-0.5 truncate">
              Drag header · Resize corner · {ALL_PARAM_KEYS.length + SPEED_KEYS.length} controls
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {panelPos && (
            <button
              type="button"
              onClick={() => setPanelPos(null)}
              className="text-[10px] px-1.5 py-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors border border-white/10 inline-flex items-center gap-1"
              title="Dock back to bottom-left corner"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Dock</span>
            </button>
          )}
          {(panelWidth !== 390 || panelHeight !== null) && (
            <button
              type="button"
              onClick={() => {
                setPanelWidth(390)
                setPanelHeight(null)
              }}
              className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors border border-white/10 inline-flex items-center justify-center"
              title="Reset panel size"
            >
              <Maximize2 className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleMinimize}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
            title="Minimize to pill"
            aria-label="Minimize controller"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── SEPARATE ANIMATION PLAYBACK BAR (Waves & Neural Network) ── */}
      <div className="px-3 py-1.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400 shrink-0">
          Playback
        </span>
        <div className="flex items-center gap-1.5 flex-1 justify-end">
          <button
            type="button"
            data-pause-control="waves"
            onClick={toggleWavePause}
            className={`text-[10px] px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1.5 transition-all border ${isWavePaused
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.22)]'
              : 'bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white border-white/10'
              }`}
            title={isWavePaused ? 'Resume wave ribbon motion' : 'Pause wave ribbon motion'}
          >
            {isWavePaused ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5" />}
            <span>{isWavePaused ? 'Resume Waves' : 'Pause Waves'}</span>
          </button>
          <button
            type="button"
            data-pause-control="neural"
            onClick={toggleNeuralPause}
            className={`text-[10px] px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1.5 transition-all border ${isNeuralPaused
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.22)]'
              : 'bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white border-white/10'
              }`}
            title={isNeuralPaused ? 'Resume neural network drift & signals' : 'Pause neural network drift & signals'}
          >
            {isNeuralPaused ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5" />}
            <span>{isNeuralPaused ? 'Resume Neural' : 'Pause Neural'}</span>
          </button>
        </div>
      </div>

      {/* ── WAVES FREEZE PHASE SCRUBBER (Active when waves are paused) ── */}
      {isWavePaused && (
        <div
          data-scrubber="waves"
          className="px-3 py-1.5 border-b border-amber-500/25 bg-amber-950/25 flex items-center justify-between text-[11px] gap-2 shrink-0"
        >
          <div className="flex items-center gap-1.5 text-amber-300 font-medium shrink-0 tabular-nums">
            <Pause className="w-2.5 h-2.5" />
            <span className="text-[10px]">Waves {waveFreezeTime.toFixed(2)}s</span>
          </div>
          <div className="flex items-center flex-1 max-w-[160px]">
            <input
              id="wf-wave-scrubber"
              name="waveFreezeTime"
              aria-label="Wave freeze time"
              type="range"
              min={0}
              max={FLOW_PERIOD || 4.0}
              step={0.05}
              value={waveFreezeTime}
              onChange={(e) => handleWaveSeek(parseFloat(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer h-1.5 bg-white/20 rounded"
              title={`Scrub frozen wave phase (0.0s to ${(FLOW_PERIOD || 4.0).toFixed(1)}s)`}
            />
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {WAVE_FREEZE_MARKS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => handleWaveSeek(sec)}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${Math.abs(waveFreezeTime - sec) < 0.06
                  ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40'
                  : 'bg-white/10 hover:bg-white/20 text-neutral-200'
                  }`}
                title={`Freeze waves at t = ${sec.toFixed(1)}s`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── NEURAL NETWORK FREEZE PHASE SCRUBBER (Active when neural network is paused) ── */}
      {isNeuralPaused && (
        <div
          data-scrubber="neural"
          className="px-3 py-1.5 border-b border-amber-500/25 bg-amber-950/25 flex items-center justify-between text-[11px] gap-2 shrink-0"
        >
          <div className="flex items-center gap-1.5 text-amber-300 font-medium shrink-0 tabular-nums">
            <Pause className="w-2.5 h-2.5" />
            <span className="text-[10px]">Neural {neuralFreezeTime.toFixed(1)}s</span>
          </div>
          <div className="flex items-center flex-1 max-w-[155px]">
            <input
              id="wf-neural-scrubber"
              name="neuralFreezeTime"
              aria-label="Neural freeze time"
              type="range"
              min={0}
              max={SIGNAL_CYCLE_SECONDS || 24.0}
              step={0.2}
              value={neuralFreezeTime}
              onChange={(e) => handleNeuralSeek(parseFloat(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer h-1.5 bg-white/20 rounded"
              title={`Scrub frozen neural signal phase (0s to ${SIGNAL_CYCLE_SECONDS || 24}s)`}
            />
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {[0, 6, 12, 18].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => handleNeuralSeek(sec)}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${Math.abs(neuralFreezeTime - sec) < 0.3
                  ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40'
                  : 'bg-white/10 hover:bg-white/20 text-neutral-200'
                  }`}
                title={`Freeze neural network at t = ${sec}s`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── PRESETS BAR ── */}
      <div className="px-3 py-2 border-b border-white/5 bg-white/[0.01] shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
            Quick Presets
          </span>
          <span className="text-[10px] wf-accent-text opacity-85 font-mono">
            {activePresetKey ? PRESETS[activePresetKey].name : 'Custom'}
          </span>
        </div>
        <HorizontalScrollContainer className="flex gap-1.5 pb-1">
          {Object.entries(PRESETS).map(([key, item]) => {
            const isActive = activePresetKey === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                title={item.description}
                className={`shrink-0 px-2 py-1 text-[10.5px] rounded-full whitespace-nowrap border transition-all duration-200 ${isActive
                  ? 'wf-accent-pill-active font-medium'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
                  }`}
              >
                {item.name}
              </button>
            )
          })}
        </HorizontalScrollContainer>
      </div>

      {/* ── SIDE TARGET & SYMMETRY CONTROL ── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/5 wf-accent-bg-soft text-[11px] shrink-0 gap-2">
        <span className="text-[10px] wf-accent-text font-medium truncate">
          {linkSides
            ? 'Symmetrical (Left & Right Mirrored)'
            : `Independent (${activeSideTab === 'right' ? 'Right' : 'Left'} Wing)`}
        </span>
        <div className="inline-flex rounded-md bg-black/50 p-0.5 border border-white/10 shrink-0">
          {[
            { id: 'both', label: 'Both' },
            { id: 'left', label: 'Left' },
            { id: 'right', label: 'Right' },
          ].map((mode) => {
            const isSelected = linkSides ? mode.id === 'both' : activeSideTab === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSideMode(mode.id)}
                title={
                  mode.id === 'both'
                    ? 'Mirror active settings across both wings'
                    : `Edit ${mode.label} wing independently`
                }
                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${isSelected
                  ? 'wf-accent-pill-active border'
                  : 'text-neutral-400 hover:text-white border border-transparent'
                  }`}
              >
                {mode.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── CATEGORY TABS ── */}
      <div className="border-b border-white/10 bg-black/40 shrink-0">
        <HorizontalScrollContainer className="flex text-[11px]">
          {[
            ...CONTROLLER_TABS.map((t) => ({ id: t.id, label: t.label, count: tabModifiedCounts[t.id] || 0 })),
            { id: 'speed', label: 'Speed', count: tabModifiedCounts.speed || 0 },
            { id: 'json', label: 'JSON', count: 0 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-tab-id={tab.id}
              onClick={() => setActiveCategory(tab.id)}
              className={`shrink-0 px-2.5 py-2 flex items-center gap-1 whitespace-nowrap border-b-2 text-xs font-medium transition-all duration-200 ${activeCategory === tab.id
                ? 'wf-accent-tab-active font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.02]'
                }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span className="px-1 rounded-full wf-accent-pill-active text-[9px] font-mono">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </HorizontalScrollContainer>
      </div>

      {/* ── SCROLLABLE CONTROLS BODY ── */}
      <div
        ref={scrollContainerRef}
        data-lenis-prevent
        className="wf-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 py-2 space-y-2 text-xs overscroll-contain"
      >
        {activeTabSchema &&
          activeTabSchema.sections.map((section) => {
            const sectionKeys = section.controls.map((c) => c.paramKey)
            const secModified = sectionKeys.reduce(
              (acc, k) => acc + (isParamModified(currentConfig, k) ? 1 : 0),
              0
            )
            return (
              <ControlSection
                key={section.id}
                title={section.title}
                right={section.right}
                modifiedCount={secModified}
                isCollapsed={Boolean(collapsedSections[section.id])}
                onToggleCollapse={() => toggleSectionCollapse(section.id)}
                onResetSection={() => resetParams(sectionKeys)}
              >
                {section.controls.map((ctrl) => (
                  <ControlSlider
                    key={ctrl.paramKey}
                    label={ctrl.label}
                    description={ctrl.description}
                    paramKey={ctrl.paramKey}
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    unit={ctrl.unit}
                    value={currentConfig[ctrl.paramKey]}
                    defaultValue={DEFAULT_SIDE_CONFIG[ctrl.paramKey]}
                    onChange={handleSliderChange}
                    onReset={handleSliderReset}
                  />
                ))}
              </ControlSection>
            )
          })}

        {activeCategory === 'speed' && (
          <div data-section-group="animation-speeds" className="space-y-2">
            <div className="px-2.5 py-1.5 rounded-lg wf-accent-bg-soft border wf-accent-border-soft text-[10px] text-neutral-300 flex items-center justify-between gap-2">
              <span>Controls temporal speed across both wings</span>
            </div>
            {ANIMATION_SPEED_SPECS.map((spec) => {
              const currentSpeed = animationSpeeds?.[spec.paramKey] ?? DEFAULT_ANIMATION_SPEEDS[spec.paramKey]
              const defaultSpeed = DEFAULT_ANIMATION_SPEEDS[spec.paramKey]
              const isChanged = Math.abs(currentSpeed - defaultSpeed) > 0.001
              const isPausedAnim = spec.paramKey === 'waveSpeed' ? isWavePaused : isNeuralPaused
              const cycleStatus = formatCycleLabel(spec.baseCycleSeconds, currentSpeed, isPausedAnim, spec.cycleLabel)
              return (
                <ControlSection
                  key={spec.sectionId}
                  title={spec.title}
                  right={cycleStatus}
                  modifiedCount={isChanged ? 1 : 0}
                  isCollapsed={Boolean(collapsedSections[spec.sectionId])}
                  onToggleCollapse={() => toggleSectionCollapse(spec.sectionId)}
                  onResetSection={() => resetAnimationSpeeds([spec.paramKey])}
                >
                  <ControlSlider
                    label={spec.label}
                    description={spec.description}
                    paramKey={spec.paramKey}
                    min={0.0}
                    max={4.0}
                    step={0.05}
                    unit="x"
                    value={currentSpeed}
                    defaultValue={defaultSpeed}
                    onChange={updateAnimationSpeed}
                    onReset={handleSpeedReset}
                  />
                  <div className="flex items-center justify-between gap-1 px-2 pb-1.5 pt-0.5">
                    <span className="text-[9px] uppercase tracking-wider text-neutral-500 shrink-0">
                      Presets
                    </span>
                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {SPEED_QUICK_PRESETS.map((rate) => {
                        const isRateActive = Math.abs(currentSpeed - rate) < 0.001
                        return (
                          <button
                            key={rate}
                            type="button"
                            data-speed-preset={`${spec.paramKey}:${rate}`}
                            onClick={() => updateAnimationSpeed(spec.paramKey, rate)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors border ${isRateActive
                              ? 'wf-accent-pill-active'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
                              }`}
                            title={`Set ${spec.title} to ${rate}x`}
                          >
                            {rate}x
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </ControlSection>
              )
            })}
          </div>
        )}

        {activeCategory === 'json' && (
          <div className="space-y-2.5 px-0.5 py-0.5">
            <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold wf-accent-text">
                  Active Parameters JSON
                </span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {linkSides ? 'Mirrored' : 'Split L/R'}
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 mb-2">
                Export current values via Copy below or save persistently in browser storage.
              </p>
              <pre
                className="wf-scroll text-[10px] text-neutral-200 font-mono bg-neutral-900/90 p-2.5 rounded border border-white/5 overflow-auto max-h-48 select-text"
              >
                {JSON.stringify(
                  linkSides
                    ? { ...currentConfig, animationSpeeds }
                    : { left: leftConfig, right: rightConfig, animationSpeeds },
                  null,
                  2
                )}
              </pre>
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-neutral-100 font-medium text-xs transition-colors border border-white/10"
            >
              {saveFeedback ? '✓ Saved to Browser Storage!' : 'Save to Browser Storage'}
            </button>

            <div className="pt-2 border-t border-white/10">
              <label
                htmlFor="wf-json-import"
                className="text-[10px] uppercase font-semibold tracking-wider text-neutral-400 block mb-1"
              >
                Load Custom Config JSON
              </label>
              <textarea
                id="wf-json-import"
                name="customJson"
                value={pasteInput}
                onChange={(e) => {
                  setPasteInput(e.target.value)
                  if (pasteStatus) setPasteStatus(null)
                }}
                placeholder='Paste JSON here e.g. {"innerExtension": 1.2, "outerExtension": 2.0, ...}'
                className="w-full h-20 p-2 rounded-lg bg-black/50 border border-white/10 text-[11px] font-mono text-neutral-300 focus:outline-none wf-accent-border-soft select-text"
              />
              {pasteStatus && (
                <span
                  className={`text-[10px] block mt-1 ${pasteStatus.type === 'error' ? 'text-red-400' : 'text-emerald-400'
                    }`}
                >
                  {pasteStatus.message}
                </span>
              )}
              <button
                type="button"
                onClick={handleLoadJson}
                disabled={!pasteInput.trim()}
                className="mt-1.5 w-full py-1.5 rounded-lg wf-accent-pill-active border disabled:opacity-40 text-xs font-medium transition-colors hover:brightness-110"
              >
                Apply Pasted JSON
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── FOOTER ACTIONS (Single canonical Copy & Reset All controls) ── */}
      <div className="flex items-center justify-between px-3.5 py-2 border-t border-white/10 bg-black/60 text-[11px] shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className={`font-medium inline-flex items-center gap-1.5 transition-colors ${copyStatus === 'error'
            ? 'text-red-400'
            : copyStatus === 'copied'
              ? 'text-emerald-400'
              : 'wf-accent-text hover:brightness-125'
            }`}
        >
          {copyStatus === 'copied' ? (
            <>
              <Check className="w-3 h-3" />
              <span>Copied JSON</span>
            </>
          ) : copyStatus === 'error' ? (
            <span>Copy Failed</span>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy JSON</span>
            </>
          )}
        </button>
        <div className="flex items-center gap-2 text-neutral-500 text-[10px] font-mono">
          <span>{totalModifiedCount > 0 ? `${totalModifiedCount} edited` : 'Default'}</span>
          <span>·</span>
          <span>W:{Math.round(panelWidth)}px</span>
          {panelHeight && <span>H:{Math.round(panelHeight)}px</span>}
        </div>
        <button
          type="button"
          onClick={resetToDefaults}
          disabled={totalModifiedCount === 0 && linkSides && !anyPaused}
          className="text-neutral-400 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          Reset All
        </button>
      </div>

      {/* ── RESIZE HANDLE (bottom-right corner) ── */}
      <div
        onPointerDown={handleResizePointerDown}
        title="Drag to resize panel"
        className="absolute bottom-0 right-0 w-6 h-6 cursor-se-resize flex items-end justify-end pb-1 pr-1 opacity-55 hover:opacity-100 transition-opacity z-10"
        style={{ touchAction: 'none' }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M9 1L1 9M9 5L5 9M9 9" stroke="var(--accent, #22d3ee)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  )
})
