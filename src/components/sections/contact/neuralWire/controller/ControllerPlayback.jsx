import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { useShellReducedMotion } from '../../../../../hooks/useShellReducedMotion'
import { DEFAULT_ANIMATION_SPEEDS, useWireframeConfig } from '../WireframeConfigContext'
import {
  FLOW_PERIOD, SIGNAL_CYCLE_SECONDS, getNeuralScrubberPhase,
  setWaveAnimationPaused, setNeuralAnimationPaused, seekWaveAnimationTime, seekNeuralAnimationTime,
} from '../animationContract'
import {
  ANIMATION_SPEED_SPECS, SPEED_QUICK_PRESETS, WAVE_FREEZE_MARKS, formatCycleLabel, snapToStep,
} from './controllerSchema'
import ControlSection from './ControlSection'
import ControlSlider from './ControlSlider'

function PauseButton({ waves, paused, compact }) {
  const { clockStore } = useWireframeConfig()
  const label = waves ? 'Waves' : 'Neural'
  const action = paused ? 'Resume' : 'Pause'
  const description = waves ? 'waves animation' : 'neural network animation'
  const toggle = () => {
    const state = clockStore.getSnapshot()
    if (waves) setWaveAnimationPaused(!state.wavesPaused)
    else setNeuralAnimationPaused(!state.neuralPaused)
  }
  const pillStyle = paused
    ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
    : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
  const panelStyle = paused
    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.22)]'
    : 'bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white border-white/10'

  return (
    <button
      type="button"
      data-pill-action={compact ? (waves ? 'wave' : 'neural') : undefined}
      data-pause-control={compact ? undefined : (waves ? 'waves' : 'neural')}
      onClick={toggle}
      aria-pressed={paused}
      aria-label={compact ? `${action} ${description}` : undefined}
      title={`${action} ${description}`}
      className={compact
        ? `px-2.5 last:pr-3 py-2 border-l border-white/10 inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${pillStyle}`
        : `text-[10px] px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1.5 transition-all border ${panelStyle}`}
    >
      {paused ? <Play aria-hidden="true" className="w-2.5 h-2.5 fill-current" /> : <Pause aria-hidden="true" className="w-2.5 h-2.5" />}
      <span>{compact ? label : `${action} ${label}`}</span>
    </button>
  )
}

export function MinimizedPlayback({ playback, totalModifiedCount, triggerProps }) {
  const { wavesPaused: isWavePaused, neuralPaused: isNeuralPaused } = playback
  const prefersReducedMotion = useShellReducedMotion()
  const anyPaused = isWavePaused || isNeuralPaused
  const pausedStatusLabel =
    isWavePaused && isNeuralPaused
      ? 'All Paused'
      : isWavePaused
        ? 'Waves Paused'
        : isNeuralPaused
          ? 'Neural Paused'
          : null

  return (
    <div
      style={{
        borderColor: anyPaused ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-glow)',
        boxShadow: anyPaused
          ? '0 8px 32px rgba(245, 158, 11, 0.2)'
          : '0 8px 32px var(--accent-glow)',
      }}
      className="wf-pill flex items-center rounded-full bg-neutral-950/90 backdrop-blur-xl border text-white overflow-hidden"
    >
      <button
        {...triggerProps}
        type="button"
        aria-label={`Expand Side Ribbon Controls${pausedStatusLabel ? ', ' + pausedStatusLabel : ''}${totalModifiedCount ? `, ${totalModifiedCount} edited` : ''}. Arrow keys move, Home resets position and size.`}
        title="Expand Side Ribbon Controls (drag pill to reposition)"
        className="group flex items-center gap-2 pl-3.5 pr-2.5 py-2 text-left hover:bg-white/[0.06] transition-colors min-w-0 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <span aria-hidden="true" className="relative flex h-2.5 w-2.5 shrink-0">
          {!anyPaused && !prefersReducedMotion && (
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
          <span className="sm:hidden">Ribbons</span>
          <span className="hidden sm:inline">Side Ribbon Controls</span>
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
        <ArrowUpRight aria-hidden="true" className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
      </button>
      <PauseButton compact waves paused={isWavePaused} />
      <PauseButton compact paused={isNeuralPaused} />
    </div>
  )
}

function Scrubber({ waves, time }) {
  const label = waves ? 'Waves' : 'Neural'
  const max = waves ? FLOW_PERIOD : SIGNAL_CYCLE_SECONDS
  const step = waves ? 0.05 : 0.2
  const marks = waves ? WAVE_FREEZE_MARKS : [0, 6, 12, 18]
  const value = snapToStep(waves ? time % FLOW_PERIOD : getNeuralScrubberPhase(time), 0, max, step)
  const seek = seconds => {
    if (!Number.isFinite(seconds)) return
    const clamped = Math.max(0, Math.min(max, seconds))
    if (waves) seekWaveAnimationTime(clamped)
    else seekNeuralAnimationTime(clamped)
  }

  return (
    <div
      data-scrubber={waves ? 'waves' : 'neural'}
      className="px-3 py-1.5 border-b border-amber-500/25 bg-amber-950/25 flex items-center justify-between text-[11px] gap-2 shrink-0"
    >
      <div className="flex items-center gap-1.5 text-amber-300 font-medium shrink-0 tabular-nums">
        <Pause aria-hidden="true" className="w-2.5 h-2.5" />
        <span className="text-[10px]">{label} {value.toFixed(waves ? 2 : 1)}s</span>
      </div>
      <input
        id={waves ? 'wf-wave-scrubber' : 'wf-neural-scrubber'}
        name={waves ? 'waveFreezeTime' : 'neuralFreezeTime'}
        aria-label={waves ? 'Wave freeze time' : 'Neural freeze time'}
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={event => seek(event.target.valueAsNumber)}
        className="flex-1 min-w-0 max-w-[160px] accent-amber-400 cursor-pointer h-1.5 bg-white/20 rounded"
        title={`Scrub ${label} phase (0s to ${max}s)`}
      />
      <div className="flex items-center gap-1 shrink-0">
        {marks.map(sec => {
          const selected = Math.abs(value - sec) < (waves ? 0.06 : 0.3)
          return (
            <button
              key={sec}
              type="button"
              aria-pressed={selected}
              aria-label={`${sec}s — freeze ${label}`}
              onClick={() => seek(sec)}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${selected
                ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40'
                : 'bg-white/10 hover:bg-white/20 text-neutral-200'}`}
            >
              {sec}s
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ControllerPlayback({ playback }) {
  const { wavesPaused, neuralPaused, waveTime, neuralTime } = playback
  return (
    <>
      <div className="px-3 py-1.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400 shrink-0">
          Playback
        </span>
        <div className="flex items-center gap-1.5 flex-1 justify-end">
          <PauseButton waves paused={wavesPaused} />
          <PauseButton paused={neuralPaused} />
        </div>
      </div>
      {wavesPaused && <Scrubber waves time={waveTime} />}
      {neuralPaused && <Scrubber time={neuralTime} />}
    </>
  )
}

export function SpeedControls({ playback, collapsedSections, toggleSectionCollapse, announce }) {
  const { wavesPaused: isWavePaused, neuralPaused: isNeuralPaused } = playback
  const { animationSpeeds, updateAnimationSpeed, resetAnimationSpeeds } = useWireframeConfig()
  const handleSpeedReset = key => {
    resetAnimationSpeeds([key])
    announce('Speed reset to default.')
  }

  return (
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
            onResetSection={() => handleSpeedReset(spec.paramKey)}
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
              <span className="text-[9px] uppercase tracking-wider text-neutral-400 shrink-0">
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
                      aria-pressed={isRateActive}
                      aria-label={`${rate}x ${spec.title}`}
                      onClick={() => {
                        updateAnimationSpeed(spec.paramKey, rate)
                        announce(`${spec.title} set to ${rate}x.`)
                      }}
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
  )
}
