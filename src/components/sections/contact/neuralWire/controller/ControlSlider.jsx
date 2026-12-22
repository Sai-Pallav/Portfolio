import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { GeometryInputContext } from './useGeometryInputScheduler'
import { formatSliderValue, snapToStep } from './controllerSchema'

export default function ControlSlider({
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
  const inputs = useContext(GeometryInputContext)
  const scheduler = inputs?.scheduler
  const geometry = scheduler?.keys.has(paramKey) ? scheduler : null
  const [draft, setDraft] = useState(null)
  const displayVal = draft ?? value ?? defaultValue
  const isChanged = Math.abs(displayVal - defaultValue) > 0.001
  // An inline edit belongs to the committed configuration that opened it.
  // A preset, import or target change must not let a later blur undo it.
  const [edit, setEdit] = useState(null)
  const isEditing = edit !== null && edit.config === inputs?.config
  const sliderId = `wf-range-${paramKey}`
  const valueButton = useRef(null)
  const restoreFocus = useRef(false)
  const formatted = formatSliderValue(displayVal, step) + unit

  useLayoutEffect(() => {
    if (geometry) return () => geometry.release(setDraft)
  }, [geometry])

  useLayoutEffect(() => {
    if (!isEditing && restoreFocus.current) {
      restoreFocus.current = false
      valueButton.current?.focus({ preventScroll: true })
    }
  }, [isEditing])

  const handleStartEdit = () => {
    setEdit({ config: inputs?.config, text: formatSliderValue(displayVal, step) })
  }

  const finishEdit = (commit, returnFocus) => {
    restoreFocus.current = returnFocus
    setEdit(null)
    const parsed = parseFloat(edit.text)
    if (commit && Number.isFinite(parsed)) onChange(paramKey, snapToStep(parsed, min, max, step))
  }

  const handleKeyDown = (event) => {
    if (event.key !== 'Escape' && event.key !== 'Enter') return
    event.preventDefault()
    event.stopPropagation()
    finishEdit(event.key === 'Enter', true)
  }

  return (
    <div className="flex flex-col gap-1 py-1.5 px-2 rounded-lg transition-colors hover:bg-white/[0.03]">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <label htmlFor={sliderId} className="font-medium text-neutral-200 truncate">{label}</label>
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
              aria-label={`${label} numeric value`}
              value={edit.text}
              onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              onBlur={() => { if (!restoreFocus.current) finishEdit(true, false) }}
              onKeyDown={handleKeyDown}
              autoFocus
              min={min}
              max={max}
              step={step}
              className="w-16 px-1 py-0.5 text-[11px] font-mono rounded bg-black/80 border wf-accent-border-soft wf-accent-text text-right"
            />
          ) : (
            <button
              type="button"
              ref={valueButton}
              aria-label={`${formatted} — edit ${label}`}
              onClick={handleStartEdit}
              title="Click to type exact value"
              className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 wf-accent-text min-w-[48px] text-right tabular-nums transition-colors cursor-text"
            >
              {formatted}
            </button>
          )}
          {isChanged && (
            <button
              type="button"
              onClick={() => onReset(paramKey, defaultValue)}
              aria-label={`Reset ${label} to default`}
              title="Reset parameter to default"
              className="text-neutral-400 hover:text-white p-1 rounded transition-colors"
            >
              <RotateCcw aria-hidden="true" className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
      {description && (
        <span className="text-[10px] text-neutral-400 leading-tight">{description}</span>
      )}
      <input
        id={sliderId}
        name={paramKey}
        type="range"
        min={min}
        max={max}
        step={step}
        value={displayVal}
        onPointerDown={geometry ? (event) => {
          const input = event.currentTarget
          if (input.hasPointerCapture(event.pointerId)) return
          if (event.isTrusted) input.setPointerCapture(event.pointerId)
        } : undefined}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber
          if (geometry) geometry.schedule(paramKey, next, setDraft)
          else onChange(paramKey, next)
        }}
        onPointerUp={geometry?.flush}
        onPointerCancel={geometry?.flush}
        onLostPointerCapture={geometry?.flush}
        onKeyUp={geometry?.flush}
        onBlur={geometry?.flush}
        className="wf-range w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer mt-0.5"
      />
      <div className="flex justify-between text-[9px] text-neutral-400 px-0.5">
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  )
}
