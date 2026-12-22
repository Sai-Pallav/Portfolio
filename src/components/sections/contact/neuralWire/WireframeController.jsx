import { memo, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { GripVertical, Maximize2, Minus, RotateCcw } from 'lucide-react'
import { useWireframeConfig } from './WireframeConfigContext'
import { ALL_PARAM_KEYS, SPEED_KEYS, getModifiedCounts } from './controller/controllerSchema'
import { MinimizedPlayback } from './controller/ControllerPlayback'
import ControllerSettings from './controller/ControllerSettings'
import { useControllerGestures } from './controller/useControllerGestures'
import '../contact.css'

const PANEL_ID = 'wireframe-controller-panel'

function onPanelWheel(event) {
  const { target, currentTarget, deltaX, deltaY } = event
  if (target.closest('[data-scroll-x]')) return
  event.stopPropagation()

  const text = target.closest('pre, textarea')
  if (text && (Math.abs(deltaX) > Math.abs(deltaY) || event.shiftKey)) {
    event.preventDefault()
    text.scrollLeft += deltaX || deltaY
    return
  }
  if (text && text.scrollHeight > text.clientHeight) return

  event.preventDefault()
  const content = currentTarget.querySelector('[data-panel-content]')
  const body = content.querySelector('[role="tabpanel"]:not([hidden])')
  // At minimum height the playback and preset rows may also need to scroll.
  const remaining = content.scrollHeight - content.clientHeight - content.scrollTop
  if ((deltaY > 0 && remaining > 1) || (deltaY < 0 && body.scrollTop === 0)) {
    content.scrollTop += deltaY
  } else {
    body.scrollTop += deltaY
  }
}

function PanelHeader({ gestures, minimize, minimizeRef }) {
  const { position, size, moveHandle, dock, resetSize } = gestures
  return (
    <div className="flex items-center justify-between pr-3.5 border-b border-white/10 bg-white/[0.03] shrink-0">
      <button
        type="button"
        {...moveHandle}
        onDoubleClick={minimize}
        aria-label="Side Ribbon Controls. Move panel with arrow keys. Home resets position and size."
        title="Drag header to move · Double-click to minimize"
        className="flex flex-1 items-center text-left gap-2 min-w-0 pl-3.5 py-2.5 wf-header"
      >
        <GripVertical aria-hidden="true" className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
        <span className="min-w-0">
          <span className="text-xs font-semibold tracking-wide text-white flex items-center gap-1.5 truncate">
            <span>Side Ribbon Controls</span>
            {position && (
              <span className="text-[9px] wf-accent-text font-normal px-1.5 rounded wf-accent-bg-soft border wf-accent-border-soft">
                Floating
              </span>
            )}
          </span>
          <span className="block text-[10px] text-neutral-400 leading-none mt-0.5 truncate">
            Drag header · Resize corner · {ALL_PARAM_KEYS.length + SPEED_KEYS.length} controls
          </span>
        </span>
      </button>
      <div className="flex items-center gap-1 shrink-0">
        {position && (
          <button
            type="button"
            onClick={dock}
            className="text-[10px] px-1.5 py-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors border border-white/10 inline-flex items-center gap-1"
            title="Dock back to bottom-left corner"
          >
            <RotateCcw aria-hidden="true" className="w-2.5 h-2.5" />
            <span>Dock</span>
          </button>
        )}
        {(size.width !== 390 || size.height !== null) && (
          <button
            type="button"
            onClick={resetSize}
            aria-label="Reset panel size"
            className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors border border-white/10 inline-flex items-center justify-center"
            title="Reset panel size"
          >
            <Maximize2 aria-hidden="true" className="w-2.5 h-2.5" />
          </button>
        )}
        <button
          type="button"
          ref={minimizeRef}
          onClick={minimize}
          className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
          title="Minimize to pill"
          aria-label="Minimize controller"
        >
          <Minus aria-hidden="true" className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

export default memo(function WireframeController({ isInView = true }) {
  const reducedMotion = useShellReducedMotion()
  const config = useWireframeConfig()
  const { clockStore, leftConfig, rightConfig, linkSides, activeSideTab } = config
  const playback = useSyncExternalStore(clockStore.subscribeControls, clockStore.getControlSnapshot, clockStore.getControlSnapshot)
  const currentConfig = !linkSides && activeSideTab === 'right' ? rightConfig : leftConfig
  const counts = getModifiedCounts(config, currentConfig)
  const [isExpanded, setExpanded] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const minimizeRef = useRef(null)
  const wasExpanded = useRef(false)
  const gestures = useControllerGestures(rootRef, isInView, isExpanded)
  const { position, size, startGesture, resizeHandle } = gestures
  const minimize = () => setExpanded(false)

  useLayoutEffect(() => {
    const root = rootRef.current
    if (isInView && wasExpanded.current !== isExpanded) {
      const target = isExpanded ? minimizeRef.current : triggerRef.current
      target?.focus({ preventScroll: true })
    }
    wasExpanded.current = isExpanded
    if (!isInView && root.contains(document.activeElement)) document.activeElement.blur()
    if (!isExpanded || !isInView) return
    root.addEventListener('wheel', onPanelWheel, { passive: false })
    return () => root.removeEventListener('wheel', onPanelWheel)
  }, [isExpanded, isInView])

  const visibility = isInView
    ? 'opacity-100 pointer-events-auto translate-y-0'
    : 'opacity-0 pointer-events-none translate-y-2'
  const placement = position ? '' : 'left-4 bottom-6 md:left-8 md:bottom-8'
  const appearance = isExpanded
    ? 'flex flex-col bg-neutral-950/92 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-[0_12px_48px_rgba(0,0,0,0.85)] text-white overflow-hidden font-sans transition-[opacity,transform,translate,box-shadow]'
    : 'transition-[opacity,transform,translate]'
  const maxHeight = position ? 'calc(100vh - 32px)' : 'calc(100vh - 48px)'

  const controller = (
    <div
      ref={rootRef}
      inert={!isInView}
      role={isExpanded ? 'region' : undefined}
      aria-describedby={isExpanded && reducedMotion ? 'wf-motion-note' : undefined}
      aria-label={isExpanded ? 'Neural wireframe studio' : undefined}
      id={isExpanded ? PANEL_ID : undefined}
      data-lenis-prevent={isExpanded ? true : undefined}
      className={`wf-controller-root fixed z-[60] max-w-[92vw] select-none duration-200 ${placement} ${appearance} ${visibility}`}
      style={{
        left: position?.x,
        top: position?.y,
        ...(isExpanded && {
          width: size.width,
          height: size.height,
          maxHeight: size.height ? maxHeight : `min(620px, ${maxHeight})`,
        }),
      }}
      onKeyDown={event => {
        if (isExpanded && event.key === 'Escape') {
          event.stopPropagation()
          minimize()
        }
      }}
    >
      {reducedMotion && (
        <span
          id="wf-motion-note"
          className={isExpanded
            ? 'shrink-0 text-center text-xs text-neutral-200 bg-neutral-900 py-1'
            : 'pointer-events-none absolute bottom-full mb-1 left-0 rounded-md bg-neutral-950 px-2 py-1 text-xs text-neutral-200'}
        >
          {isExpanded ? 'Reduced motion is on. Playback settings apply when motion resumes.' : 'Reduced motion · Static preview'}
        </span>
      )}
      {isExpanded ? (
        <PanelHeader gestures={gestures} minimize={minimize} minimizeRef={minimizeRef} />
      ) : (
        <>
          <MinimizedPlayback
            playback={playback}
            totalModifiedCount={counts.total}
            triggerProps={{
              ...gestures.moveHandle,
              ref: triggerRef,
              'aria-expanded': isExpanded,
              'aria-controls': PANEL_ID,
              'aria-describedby': reducedMotion ? 'wf-motion-note' : undefined,
              onClick: event => { if (gestures.shouldExpand(event)) setExpanded(true) },
            }}
          />
          <div hidden id={PANEL_ID} />
        </>
      )}
      <ControllerSettings
        isExpanded={isExpanded}
        isInView={isInView}
        currentConfig={currentConfig}
        counts={counts}
        playback={playback}
        size={size}
        startGesture={startGesture}
      />
      {isExpanded && (
        <button
          type="button"
          {...resizeHandle}
          aria-label="Resize panel with arrow keys. Home resets position and size."
          title="Drag to resize panel"
          className="wf-resize absolute bottom-0 right-0 w-6 h-6 flex items-end justify-end pb-1 pr-1 opacity-55 hover:opacity-100 transition-opacity z-10"
        >
          <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M9 1L1 9M9 5L5 9M9 9" stroke="var(--accent, #22d3ee)" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  )
  return typeof document === 'undefined' ? controller : createPortal(controller, document.body)
})
