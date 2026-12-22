import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { DEFAULT_SIDE_CONFIG, PRESETS, useWireframeConfig } from '../WireframeConfigContext'
import { CATEGORIES, isParamModified } from './controllerSchema'
import ControlSection from './ControlSection'
import ControlSlider from './ControlSlider'
import HorizontalScrollContainer from './HorizontalScrollContainer'
import { ControllerPlayback, SpeedControls } from './ControllerPlayback'

function useControllerFeedback(active) {
  const [feedback, setFeedback] = useState(null)
  const isMountedRef = useRef(false)
  const request = useRef({ id: 0, timer: null })

  if (!active && feedback) setFeedback(null)

  useLayoutEffect(() => {
    const pending = request.current
    isMountedRef.current = active
    return () => {
      isMountedRef.current = false
      pending.id++
      clearTimeout(pending.timer)
    }
  }, [active])

  function beginRequest() {
    clearTimeout(request.current.timer)
    setFeedback(null)
    return ++request.current.id
  }

  function announce(message, action, success = true, id = beginRequest()) {
    if (!isMountedRef.current || id !== request.current.id) return
    setFeedback({ message, action, success, id })
    request.current.timer = setTimeout(() => setFeedback(null), 2500)
  }

  // The provider awaits clipboard.writeText and reports the actual fallback
  // result if the browser denies clipboard access. Both views use this action.
  async function copy(copyConfigJson) {
    const id = beginRequest()
    let success = false
    try {
      success = await copyConfigJson()
    } catch {
      // A rejected copy must never produce a success announcement.
    }
    announce(success ? 'Copied JSON.' : 'Copy failed.', 'copy', success, id)
  }

  return { feedback, announce, copy, clear: beginRequest }
}

function PresetBar({ startGesture, announce }) {
  const { activePresetKey, applyPreset } = useWireframeConfig()
  return (
    <div className="px-3 py-2 border-b border-white/5 bg-white/[0.01] shrink-0">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
          Quick Presets
        </span>
        <span className="text-[10px] wf-accent-text font-mono">
          {activePresetKey ? PRESETS[activePresetKey].name : 'Custom'}
        </span>
      </div>
      <HorizontalScrollContainer startGesture={startGesture} className="flex gap-1.5 pb-1">
        {Object.entries(PRESETS).map(([key, item]) => {
          const isActive = activePresetKey === key
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                applyPreset(key)
                announce(`${item.name} preset applied.`)
              }}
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
  )
}

function SideSelector() {
  const { linkSides, activeSideTab, setSideMode } = useWireframeConfig()
  return (
    <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/5 wf-accent-bg-soft text-[11px] shrink-0 gap-2">
      <span className="text-[10px] wf-accent-text font-medium truncate">
        {linkSides
          ? 'Symmetrical (Left & Right Mirrored)'
          : `Independent (${activeSideTab === 'right' ? 'Right' : 'Left'} Wing)`}
      </span>
      <div className="inline-flex rounded-md bg-black/50 p-0.5 border border-white/10 shrink-0">
        {[
          { id: 'both', label: 'Linked' },
          { id: 'left', label: 'Left' },
          { id: 'right', label: 'Right' },
        ].map((mode) => {
          const isSelected = linkSides ? mode.id === 'both' : activeSideTab === mode.id
          return (
            <button
              key={mode.id}
              type="button"
              aria-pressed={isSelected}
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
  )
}

function CategoryTabs({ activeCategory, selectCategory, counts, startGesture }) {
  function navigate(event, index) {
    const last = CATEGORIES.length - 1
    const keys = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    const next = keys[event.key]
    selectCategory(CATEGORIES[next].id)
    event.currentTarget.parentElement.children[next].focus({ preventScroll: true })
  }

  return (
    <div className="border-b border-white/10 bg-black/40 shrink-0">
      <HorizontalScrollContainer
        activeTab={activeCategory}
        startGesture={startGesture}
        className="flex text-[11px]"
      >
        {CATEGORIES.map(({ id, label }, index) => {
          const selected = activeCategory === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`wf-tab-${id}`}
              aria-selected={selected}
              aria-controls={`wf-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              data-tab-id={id}
              onClick={() => selectCategory(id)}
              onKeyDown={event => navigate(event, index)}
              className={`shrink-0 px-2.5 py-2 flex items-center gap-1 whitespace-nowrap border-b-2 text-xs font-medium transition-all duration-200 ${selected
                ? 'wf-accent-tab-active font-semibold'
                : 'border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.02]'
                }`}
            >
              <span>{label}</span>
              {counts[id] > 0 && (
                <span className="px-1 rounded-full wf-accent-pill-active text-[9px] font-mono">
                  {counts[id]}
                </span>
              )}
            </button>
          )
        })}
      </HorizontalScrollContainer>
    </div>
  )
}

function ParameterSections({ sections, currentConfig, collapsedSections, toggleSectionCollapse, announce }) {
  const { resetParams, updateParam } = useWireframeConfig()
  return sections.map(section => {
    const sectionKeys = section.controls.map(control => control.paramKey)
    const modified = sectionKeys.filter(key => isParamModified(currentConfig, key)).length
    return (
      <ControlSection
        key={section.id}
        title={section.title}
        right={section.right}
        modifiedCount={modified}
        isCollapsed={Boolean(collapsedSections[section.id])}
        onToggleCollapse={() => toggleSectionCollapse(section.id)}
        onResetSection={() => {
          resetParams(sectionKeys)
          announce(`${section.title} reset to defaults.`)
        }}
      >
        {section.controls.map(control => (
          <ControlSlider
            key={control.paramKey}
            {...control}
            value={currentConfig[control.paramKey]}
            defaultValue={DEFAULT_SIDE_CONFIG[control.paramKey]}
            onChange={updateParam}
            onReset={(key, value) => {
              updateParam(key, value)
              announce(`${control.label} reset to default.`)
            }}
          />
        ))}
      </ControlSection>
    )
  })
}

function JsonSettings({ pasteInput, setPasteInput, feedback, announce, clear }) {
  const { linkSides, leftConfig, rightConfig, animationSpeeds, saveToLocalStorage, loadCustomJson } = useWireframeConfig()
  const pasteStatus = feedback?.action === 'import' ? feedback : null

  function handleSave() {
    const saved = saveToLocalStorage()
    announce(saved ? 'Saved to browser storage.' : 'Save failed.', 'save', saved)
  }

  function handleLoadJson() {
    if (!pasteInput.trim()) return
    const applied = loadCustomJson(pasteInput)
    if (applied) setPasteInput('')
    announce(applied ? 'JSON configuration applied.' : 'Invalid JSON or no recognized wave parameters found.', 'import', applied)
  }

  return (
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
          role="group"
          tabIndex={0}
          aria-label="Active parameters JSON"
          className="wf-scroll overscroll-contain text-[10px] text-neutral-200 font-mono bg-neutral-900/90 p-2.5 rounded border border-white/5 overflow-auto max-h-48 select-text"
        >
          {JSON.stringify(
            linkSides
              ? { ...leftConfig, animationSpeeds }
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
        {feedback?.action === 'save'
          ? (feedback.success ? '✓ Saved to Browser Storage!' : 'Save Failed')
          : 'Save to Browser Storage'}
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
            if (pasteStatus) clear()
          }}
          placeholder='Paste JSON here e.g. {"innerExtension": 1.2, "outerExtension": 2.0, ...}'
          className="overscroll-contain w-full h-20 p-2 rounded-lg bg-black/50 border border-white/10 text-[11px] font-mono text-neutral-300 wf-accent-border-soft placeholder:text-neutral-400 select-text"
        />
        {pasteStatus && (
          <span
            className={`text-[10px] block mt-1 ${!pasteStatus.success ? 'text-red-400' : 'text-emerald-400'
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
  )
}

function SettingsFooter({ totalModifiedCount, size, playback, feedback, announce, copy }) {
  const { resetToDefaults, copyConfigJson, linkSides } = useWireframeConfig()
  const { width: panelWidth, height: panelHeight } = size
  const anyPaused = playback.wavesPaused || playback.neuralPaused
  const copyStatus = feedback?.action === 'copy' ? (feedback.success ? 'copied' : 'error') : null

  return (
    <div className="flex items-center justify-between pl-3.5 pr-6 py-2 border-t border-white/10 bg-black/60 text-[11px] shrink-0">
      <button
        type="button"
        onClick={() => copy(copyConfigJson)}
        className={`font-medium inline-flex items-center gap-1.5 transition-colors ${copyStatus === 'error'
          ? 'text-red-400'
          : copyStatus === 'copied'
            ? 'text-emerald-400'
            : 'wf-accent-text hover:brightness-125'
          }`}
      >
        {copyStatus === 'copied' ? (
          <>
            <Check aria-hidden="true" className="w-3 h-3" />
            <span>Copied JSON</span>
          </>
        ) : copyStatus === 'error' ? (
          <span>Copy Failed</span>
        ) : (
          <>
            <Copy aria-hidden="true" className="w-3 h-3" />
            <span>Copy JSON</span>
          </>
        )}
      </button>
      <div className="flex items-center gap-1 flex-wrap justify-center text-neutral-400 text-[10px] font-mono">
        <span>{totalModifiedCount > 0 ? `${totalModifiedCount} edited` : 'Default'}</span>
        <span>·</span>
        <span>W:{Math.round(panelWidth)}px</span>
        {panelHeight && <span>H:{Math.round(panelHeight)}px</span>}
      </div>
      <button
        type="button"
        onClick={() => {
          resetToDefaults()
          announce('All settings reset to defaults.')
        }}
        disabled={totalModifiedCount === 0 && linkSides && !anyPaused}
        className="text-neutral-400 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
      >
        Reset All
      </button>
    </div>
  )
}

export default function ControllerSettings({
  isExpanded, isInView, currentConfig, counts, playback, size, startGesture,
}) {
  const [activeCategory, selectCategory] = useState('structure')
  const [collapsedSections, setCollapsedSections] = useState({})
  const [pasteInput, setPasteInput] = useState('')
  const responses = useControllerFeedback(isExpanded && isInView)
  const { feedback, announce } = responses
  const toggleSectionCollapse = id => setCollapsedSections(prev => ({ ...prev, [id]: !prev[id] }))
  const sectionProps = { collapsedSections, toggleSectionCollapse, announce }

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {feedback && <span key={feedback.id}>{feedback.message}</span>}
      </div>
      {isExpanded && (
        <>
          <div data-panel-content className="flex flex-col flex-1 min-h-0 overflow-y-auto overscroll-contain wf-scroll">
            <ControllerPlayback playback={playback} />
            <PresetBar startGesture={startGesture} announce={announce} />
            <SideSelector />
            <CategoryTabs
              activeCategory={activeCategory}
              selectCategory={selectCategory}
              counts={counts.tabs}
              startGesture={startGesture}
            />
            {CATEGORIES.map(({ id, sections }) => (
              <div
                key={id}
                role="tabpanel"
                id={`wf-panel-${id}`}
                aria-labelledby={`wf-tab-${id}`}
                hidden={activeCategory !== id}
                data-lenis-prevent
                className="wf-scroll flex-1 min-h-28 overflow-y-auto overflow-x-hidden px-2 py-2 space-y-2 text-xs overscroll-contain"
              >
                {activeCategory === id && (
                  sections ? <ParameterSections sections={sections} currentConfig={currentConfig} {...sectionProps} />
                    : id === 'speed' ? <SpeedControls playback={playback} {...sectionProps} />
                      : <JsonSettings pasteInput={pasteInput} setPasteInput={setPasteInput} {...responses} />
                )}
              </div>
            ))}
          </div>
          <SettingsFooter totalModifiedCount={counts.total} size={size} playback={playback} {...responses} />
        </>
      )}
    </>
  )
}
