import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  Copy,
  Eye,
  Grid,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Minus,
  RotateCcw,
  Sliders,
} from 'lucide-react'
import {
  CHEVRON_LIMITS,
  clamp,
  DEFAULT_ABOUT_CONFIG,
  DEFAULT_CUBE_STYLE,
  DEFAULT_IMAGE_CONFIG,
  hasOutdatedPositions,
  IMAGE_LIMITS,
  persistableConfig,
  PORTRAIT_REFERENCE,
  ROW_OFFSET_LIMITS,
  sanitizeAboutConfig,
  saveAboutConfig,
  STYLE_LIMITS,
} from './aboutConfig'
import {
  CHEVRON_COLUMNS,
  CHEVRON_COUNT,
  CHEVRON_ROWS,
  DEFAULT_CHEVRON,
  DEFAULT_ROW_OFFSETS,
  rowOffsetKey,
} from './cubeWall/chevronDefaults'

const CHEVRON_KEYS = /** @type {(keyof typeof DEFAULT_CHEVRON)[]} */ (Object.keys(DEFAULT_CHEVRON))
const ROWS = Array.from({ length: CHEVRON_ROWS }, (_, row) => row)
/** What dragging a cube on the canvas moves. */
const DRAG_TARGETS = /** @type {const} */ ([['all', 'All rows'], ['row', 'One row']])
const ROW_AXES = /** @type {const} */ ([
  { axis: 'X', label: 'Move X' },
  { axis: 'Y', label: 'Move Y' },
])

/**
 * @param {{
 *   label: string,
 *   value: number,
 *   min: number,
 *   max: number,
 *   step: number,
 *   unit?: string,
 *   onChange: (value: number) => void,
 *   onReset?: () => void,
 *   defaultValue?: number,
 * }} props
 */
function SliderRow({ label, value, min, max, step, unit = '', onChange, onReset, defaultValue }) {
  const modified = defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.25
  return (
    <div className="space-y-1 py-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className={modified ? 'text-white font-medium' : 'text-neutral-300'}>{label}</span>
        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <span className="text-[var(--accent-hover,#a5f3fc)] tabular-nums">
            {Number.isInteger(step) ? Math.round(value) : value.toFixed(step < 0.05 ? 2 : 1)}
            {unit}
          </span>
          {modified && onReset && (
            <button
              type="button"
              onClick={onReset}
              title={`Reset ${label}`}
              className="text-neutral-500 hover:text-white transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 rounded bg-white/15 cursor-pointer accent-[var(--accent-hover,#22d3ee)]"
      />
    </div>
  )
}

/**
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   config: ReturnType<typeof sanitizeAboutConfig>,
 *   setConfig: import('react').Dispatch<import('react').SetStateAction<ReturnType<typeof sanitizeAboutConfig>>>,
 *   snapshot: { layout: any, portraitRect: { x: number, y: number, width: number, height: number }, chevron: ReturnType<typeof import('./cubeWall/chevronLayout').computeChevron> | null } | null,
 * }} props
 */
export default function AboutController({ sectionRef, config, setConfig, snapshot }) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState(/** @type {'cubes' | 'image' | 'json'} */ ('cubes'))
  const [activeRow, setActiveRow] = useState(0)
  const [dragTarget, setDragTarget] = useState(/** @type {'all' | 'row'} */ ('all'))
  const [panelPos, setPanelPos] = useState(/** @type {{ x: number, y: number } | null} */ (null))
  const [panelWidth, setPanelWidth] = useState(372)
  const [isDraggingPanel, setIsDraggingPanel] = useState(false)
  const [overlayHost, setOverlayHost] = useState(/** @type {HTMLElement | null} */ (null))
  const [copyStatus, setCopyStatus] = useState(/** @type {'idle' | 'copied' | 'error'} */ ('idle'))
  const [saveFeedback, setSaveFeedback] = useState(false)
  const [pasteInput, setPasteInput] = useState('')
  const [pasteStatus, setPasteStatus] = useState(/** @type {{ type: 'ok' | 'warn' | 'error', text: string } | null} */ (null))

  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const inViewRef = useRef(false)
  // Kept on the element, because a state update would render the whole panel mid-scroll.
  const attachPanel = useCallback((/** @type {HTMLDivElement | null} */ node) => {
    panelRef.current = node
    if (node) node.dataset.inView = String(inViewRef.current)
  }, [])
  const dragRef = useRef(/** @type {any} */ (null))

  useEffect(() => {
    const el = sectionRef.current
    setOverlayHost(el)
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        inViewRef.current = entry.isIntersecting
        if (panelRef.current) panelRef.current.dataset.inView = String(entry.isIntersecting)
      },
      { threshold: 0.05 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [sectionRef])

  const setChevron = useCallback((/** @type {Partial<typeof DEFAULT_CHEVRON>} */ patch) => {
    setConfig((prev) => ({ ...prev, chevron: { ...prev.chevron, ...patch } }))
  }, [setConfig])

  const setRows = useCallback((/** @type {Record<string, number>} */ patch) => {
    setConfig((prev) => ({ ...prev, rows: { ...prev.rows, ...patch } }))
  }, [setConfig])

  // Auto-save to localStorage when config updates.
  useEffect(() => {
    saveAboutConfig(config)
  }, [config])

  // Draggable panel header handlers.
  const handleHeaderPointerDown = useCallback((e) => {
    if (e.target.closest('button') || e.target.closest('input')) return
    const rect = panelRef.current?.getBoundingClientRect()
    if (!rect) return
    e.preventDefault()
    setIsDraggingPanel(true)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
    }

    const onMove = (ev) => {
      const d = dragRef.current
      if (!d) return
      const x = clamp(d.originX + (ev.clientX - d.startX), 8, window.innerWidth - d.width - 8)
      const y = clamp(d.originY + (ev.clientY - d.startY), 8, window.innerHeight - Math.min(d.height, 200) - 8)
      setPanelPos({ x, y })
    }
    const onUp = () => {
      setIsDraggingPanel(false)
      dragRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [])

  const handleCopyJson = useCallback(async () => {
    const payload = JSON.stringify(persistableConfig(config), null, 2)
    try {
      await navigator.clipboard.writeText(payload)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('error')
    }
    window.setTimeout(() => setCopyStatus('idle'), 1800)
  }, [config])

  const handleSaveNow = useCallback(() => {
    if (saveAboutConfig(config)) {
      setSaveFeedback(true)
      window.setTimeout(() => setSaveFeedback(false), 1800)
    }
  }, [config])

  const handleApplyJson = useCallback(() => {
    try {
      const parsed = JSON.parse(pasteInput)
      const next = sanitizeAboutConfig({
        ...parsed,
        previewSettled: config.previewSettled,
        editOverlay: config.editOverlay,
      })
      setConfig(next)
      setPasteStatus(hasOutdatedPositions(parsed)
        ? { type: 'warn', text: 'Applied, except the cube positions: they were made for an older layout.' }
        : { type: 'ok', text: 'Applied configuration!' })
    } catch {
      setPasteStatus({ type: 'error', text: 'Invalid JSON payload' })
    }
  }, [config.editOverlay, config.previewSettled, pasteInput, setConfig])

  const handleResetAll = useCallback(() => {
    setConfig((prev) => ({
      ...DEFAULT_ABOUT_CONFIG,
      style: { ...DEFAULT_CUBE_STYLE },
      chevron: { ...DEFAULT_CHEVRON },
      rows: { ...DEFAULT_ROW_OFFSETS },
      image: { ...DEFAULT_IMAGE_CONFIG },
      previewSettled: prev.previewSettled,
      editOverlay: prev.editOverlay,
    }))
  }, [setConfig])

  // Dragging any cube moves the whole formation, so spacing never changes. See startRowDrag for one row.
  const startChevronDrag = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()
    const chevron = snapshot?.chevron
    if (!chevron) return
    const unit = chevron.cubeSize / config.chevron.cubeScale
    const startX = e.clientX
    const startY = e.clientY
    const { originX, originY } = config.chevron

    const onMove = (ev) => setChevron({
      originX: clamp(originX + (ev.clientX - startX) / unit, CHEVRON_LIMITS.originX.min, CHEVRON_LIMITS.originX.max),
      originY: clamp(originY + (ev.clientY - startY) / unit, CHEVRON_LIMITS.originY.min, CHEVRON_LIMITS.originY.max),
    })
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.chevron, setChevron, snapshot?.chevron])

  const startRowDrag = useCallback((/** @type {any} */ e, /** @type {number} */ row) => {
    e.stopPropagation()
    e.preventDefault()
    const unit = snapshot?.chevron?.cubeSize
    if (!unit) return
    setActiveRow(row)
    const startX = e.clientX
    const startY = e.clientY
    const keyX = rowOffsetKey(row, 'X')
    const keyY = rowOffsetKey(row, 'Y')
    const originX = config.rows[keyX]
    const originY = config.rows[keyY]
    const { min, max } = ROW_OFFSET_LIMITS

    const onMove = (ev) => setRows({
      [keyX]: clamp(originX + (ev.clientX - startX) / unit, min, max),
      [keyY]: clamp(originY + (ev.clientY - startY) / unit, min, max),
    })
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.rows, setRows, snapshot?.chevron?.cubeSize])

  const startImageDrag = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()
    setActiveTab('image')
    const startX = e.clientX
    const startY = e.clientY
    const origX = config.image.x
    const origY = config.image.y
    // Offsets are stored for the reference size, see PORTRAIT_REFERENCE.
    const unit = (snapshot?.portraitRect?.width || PORTRAIT_REFERENCE.width) / config.image.scale / PORTRAIT_REFERENCE.width

    const onMove = (ev) => {
      const nextX = Math.round(clamp(origX + (ev.clientX - startX) / unit, IMAGE_LIMITS.x.min, IMAGE_LIMITS.x.max))
      const nextY = Math.round(clamp(origY + (ev.clientY - startY) / unit, IMAGE_LIMITS.y.min, IMAGE_LIMITS.y.max))
      setConfig((prev) => ({ ...prev, image: { ...prev.image, x: nextX, y: nextY } }))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.image.scale, config.image.x, config.image.y, setConfig, snapshot?.portraitRect?.width])

  const startImageResize = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()
    setActiveTab('image')
    const startX = e.clientX
    const startY = e.clientY
    const origScale = config.image.scale
    const baseW = snapshot?.portraitRect?.width || 400

    const onMove = (ev) => {
      const delta = ((ev.clientX - startX) + (ev.clientY - startY)) * 0.5
      const nextScale = Math.round(clamp(origScale + (delta / (baseW / origScale)) * 2, IMAGE_LIMITS.scale.min, IMAGE_LIMITS.scale.max) * 100) / 100
      setConfig((prev) => ({ ...prev, image: { ...prev.image, scale: nextScale } }))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.image.scale, setConfig, snapshot?.portraitRect?.width])

  if (typeof document === 'undefined') return null

  const overlay = config.editOverlay && overlayHost && snapshot?.layout
    ? createPortal(
      <div
        className="absolute inset-0 z-[20] pointer-events-auto select-none"
        style={{ overflow: 'visible' }}
      >
        {/* Portrait bounding box drag & scale handle */}
        {snapshot.portraitRect && (
          <div
            onPointerDown={startImageDrag}
            style={{
              left: snapshot.portraitRect.x,
              top: snapshot.portraitRect.y,
              width: snapshot.portraitRect.width,
              height: snapshot.portraitRect.height,
            }}
            className="absolute border-2 border-dashed border-amber-400/60 bg-amber-400/[0.03] cursor-move z-[21] group"
            title="Drag to reposition portrait image"
          >
            <span className="absolute top-1.5 left-2 px-1.5 py-0.5 rounded bg-black/80 text-amber-300 text-[10px] font-mono border border-amber-400/40 pointer-events-none">
              Image · {config.image.scale.toFixed(2)}x ({config.image.x}, {config.image.y})
            </span>
            <button
              type="button"
              onPointerDown={startImageResize}
              title="Drag to resize portrait image"
              className="absolute -bottom-2.5 -right-2.5 w-6 h-6 rounded-full bg-amber-400 text-black flex items-center justify-center shadow-lg cursor-nwse-resize hover:scale-110 transition-transform"
            >
              <svg width="11" height="11" viewBox="0 0 10 10" fill="none">
                <path d="M9 1L1 9M9 5L5 9M9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}

        {/* Chevron handles */}
        {snapshot.chevron && Array.from(snapshot.chevron.x, (x, i) => {
          const { cubeSize, y } = snapshot.chevron
          const row = Math.floor(i / CHEVRON_COLUMNS)
          const byRow = dragTarget === 'row'
          return (
            <div
              key={i}
              onPointerDown={(e) => (byRow ? startRowDrag(e, row) : startChevronDrag(e))}
              style={{ left: x - cubeSize / 2, top: y[i] - cubeSize / 2, width: cubeSize, height: cubeSize }}
              className={`absolute rounded-md border-2 ${byRow && row === activeRow ? 'border-[var(--accent-hover,#22d3ee)]' : 'border-white/45'} bg-white/[0.04] hover:border-[var(--accent-hover,#22d3ee)] cursor-grab active:cursor-grabbing z-[22] transition-colors`}
              title={byRow ? `Drag to move row ${row + 1}` : 'Drag to move the whole chevron'}
            />
          )
        })}
      </div>,
      overlayHost,
    )
    : null

  const visibilityClass = 'invisible opacity-0 translate-y-3 pointer-events-none data-[in-view=true]:visible data-[in-view=true]:opacity-100 data-[in-view=true]:translate-y-0 data-[in-view=true]:pointer-events-auto'

  if (!isOpen) {
    return (
      <>
        {overlay}
        {createPortal(
          <div ref={attachPanel} className={`fixed bottom-6 left-4 md:bottom-8 md:left-8 z-[60] transition-all duration-200 ${visibilityClass}`}>
            <div className="inline-flex items-center rounded-full bg-neutral-950/92 backdrop-blur-xl border border-white/15 shadow-[0_8px_28px_rgba(0,0,0,0.75)] overflow-hidden text-white">
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="px-3.5 py-2 inline-flex items-center gap-2 text-[11px] font-medium hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-hover,#22d3ee)]" />
                <span>About Studio</span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {CHEVRON_COUNT} · Chevron
                </span>
              </button>
              <button
                type="button"
                onClick={() => setConfig((prev) => ({
                  ...prev,
                  editOverlay: !prev.editOverlay,
                  previewSettled: !prev.editOverlay ? true : prev.previewSettled,
                }))}
                title="Toggle direct click & drag overlay on canvas"
                className={`px-2.5 py-2 border-l border-white/10 inline-flex items-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${config.editOverlay
                  ? 'bg-[var(--accent,#06b6d4)]/25 text-[var(--accent-hover,#a5f3fc)]'
                  : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
              >
                <Grid className="w-3 h-3" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, previewSettled: !prev.previewSettled }))}
                title="Lock settled state while editing"
                className={`px-2.5 pr-3 py-2 border-l border-white/10 inline-flex items-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${config.previewSettled
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
              >
                <Eye className="w-3 h-3" />
                <span>Settled</span>
              </button>
            </div>
          </div>,
          document.body,
        )}
      </>
    )
  }

  return (
    <>
      {overlay}
      {createPortal(
        <div
          ref={attachPanel}
          data-lenis-prevent
          style={panelPos
            ? { left: panelPos.x, top: panelPos.y, width: panelWidth, maxHeight: 'min(640px, calc(100vh - 32px))' }
            : { width: panelWidth, maxHeight: 'min(640px, calc(100vh - 48px))' }}
          className={`fixed ${!panelPos ? 'bottom-6 left-4 md:bottom-8 md:left-8' : ''} z-[60] max-w-[92vw] flex flex-col bg-neutral-950/94 backdrop-blur-2xl border ${isDraggingPanel ? 'border-[var(--border-glow,#22d3ee)]' : 'border-white/12'} rounded-2xl shadow-[0_14px_50px_rgba(0,0,0,0.88)] text-white overflow-hidden select-none font-sans transition-[opacity,transform,visibility] duration-200 ${visibilityClass}`}
        >
          {/* Header */}
          <div
            onPointerDown={handleHeaderPointerDown}
            style={{ touchAction: 'none' }}
            className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] cursor-grab active:cursor-grabbing shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripVertical className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-xs font-semibold tracking-wide text-white truncate">
                  About Scene Studio
                </h3>
                <p className="text-[10px] text-neutral-400 leading-none mt-0.5 truncate">
                  {CHEVRON_COUNT} resting cubes · Image {config.image.scale.toFixed(2)}x
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {panelPos && (
                <button
                  type="button"
                  onClick={() => setPanelPos(null)}
                  className="text-[10px] px-1.5 py-1 rounded bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10"
                  title="Dock back to corner"
                >
                  Dock
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-white/10 text-neutral-400 hover:text-white"
                title="Minimize"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Canvas Bar */}
          <div className="px-3 py-1.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfig((prev) => ({
                ...prev,
                editOverlay: !prev.editOverlay,
                previewSettled: !prev.editOverlay ? true : prev.previewSettled,
              }))}
              className={`flex-1 py-1 px-2 rounded-md text-[10.5px] font-medium border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${config.editOverlay
                ? 'bg-[var(--accent,#06b6d4)]/20 border-[var(--accent-hover,#22d3ee)]/60 text-[var(--accent-hover,#a5f3fc)]'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                }`}
            >
              <Grid className="w-3 h-3" />
              <span>{config.editOverlay ? 'Hide Canvas Handles' : 'Edit on Canvas'}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, previewSettled: !prev.previewSettled }))}
              className={`py-1 px-2.5 rounded-md text-[10.5px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${config.previewSettled
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                }`}
            >
              <Eye className="w-3 h-3" />
              <span>{config.previewSettled ? 'Settled' : 'Scroll'}</span>
            </button>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 border-b border-white/10 bg-black/40 text-xs shrink-0">
            {[
              { id: 'cubes', label: 'Cubes', icon: Layers },
              { id: 'image', label: 'Image', icon: ImageIcon },
              { id: 'json', label: 'JSON', icon: Copy },
            ].map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(/** @type {'cubes' | 'image' | 'json'} */ (tab.id))}
                  className={`py-2 inline-flex items-center justify-center gap-1.5 border-b-2 font-medium transition-colors cursor-pointer ${active
                    ? 'border-[var(--accent-hover,#22d3ee)] text-[var(--accent-hover,#a5f3fc)] bg-white/[0.04]'
                    : 'border-transparent text-neutral-400 hover:text-white'
                    }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {/* Body */}
          <div data-lenis-prevent className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3 text-xs overscroll-contain">
            {activeTab === 'cubes' && (
              <>
                {/* Shared chevron parameters: every slider moves all cubes together. */}
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="flex items-center justify-between pb-1 border-b border-white/10">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                      Chevron (× cube size)
                    </span>
                    <button
                      type="button"
                      onClick={() => setChevron(DEFAULT_CHEVRON)}
                      className="text-[10px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 cursor-pointer"
                    >
                      Reset Chevron
                    </button>
                  </div>
                  {CHEVRON_KEYS.map((key) => {
                    const { label, min, max, step, unit } = CHEVRON_LIMITS[key]
                    return (
                      <SliderRow
                        key={key}
                        label={label}
                        value={config.chevron[key]}
                        min={min}
                        max={max}
                        step={step}
                        unit={unit}
                        defaultValue={DEFAULT_CHEVRON[key]}
                        onChange={(v) => setChevron({ [key]: v })}
                        onReset={() => setChevron({ [key]: DEFAULT_CHEVRON[key] })}
                      />
                    )
                  })}
                </div>

                {/* Row offsets: the three cubes of a row always move together. */}
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="flex items-center justify-between pb-1 border-b border-white/10">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                      Rows (× cube size)
                    </span>
                    <button
                      type="button"
                      onClick={() => setRows(DEFAULT_ROW_OFFSETS)}
                      className="text-[10px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 cursor-pointer"
                    >
                      Reset Rows
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 pt-1.5" role="group" aria-label="Row to move, from the top">
                    {ROWS.map((row) => {
                      const moved = ROW_AXES.some(({ axis }) => config.rows[rowOffsetKey(row, axis)] !== 0)
                      return (
                        <button
                          key={row}
                          type="button"
                          aria-pressed={row === activeRow}
                          aria-label={`Row ${row + 1}${moved ? ', moved' : ''}`}
                          onClick={() => setActiveRow(row)}
                          className={`relative py-1 rounded-md border text-[10.5px] font-mono transition-colors cursor-pointer ${row === activeRow
                            ? 'bg-[var(--accent,#06b6d4)]/20 border-[var(--accent-hover,#22d3ee)]/60 text-[var(--accent-hover,#a5f3fc)]'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                            }`}
                        >
                          {row + 1}
                          {moved && <span className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-amber-400" />}
                        </button>
                      )
                    })}
                  </div>
                  {ROW_AXES.map(({ axis, label }) => {
                    const key = rowOffsetKey(activeRow, axis)
                    return (
                      <SliderRow
                        key={axis}
                        label={`Row ${activeRow + 1} ${label}`}
                        value={config.rows[key]}
                        {...ROW_OFFSET_LIMITS}
                        defaultValue={DEFAULT_ROW_OFFSETS[key]}
                        onChange={(v) => setRows({ [key]: v })}
                        onReset={() => setRows({ [key]: DEFAULT_ROW_OFFSETS[key] })}
                      />
                    )
                  })}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-neutral-300">Canvas drag moves</span>
                    <div className="flex gap-1">
                      {DRAG_TARGETS.map(([target, label]) => (
                        <button
                          key={target}
                          type="button"
                          aria-pressed={dragTarget === target}
                          onClick={() => {
                            setDragTarget(target)
                            if (target === 'row') setConfig((prev) => ({ ...prev, editOverlay: true, previewSettled: true }))
                          }}
                          className={`text-[10px] px-2 py-0.5 rounded border transition-colors cursor-pointer ${dragTarget === target
                            ? 'bg-[var(--accent,#06b6d4)]/20 border-[var(--accent-hover,#22d3ee)]/60 text-[var(--accent-hover,#a5f3fc)]'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                            }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="flex items-center justify-between pb-1 border-b border-white/10">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                      Wall & Tone
                    </span>
                  </div>
                  <SliderRow
                    label="Wall Tile Size"
                    value={config.style.targetDesktop}
                    {...STYLE_LIMITS.targetDesktop}
                    defaultValue={DEFAULT_CUBE_STYLE.targetDesktop}
                    onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, targetDesktop: v } }))}
                    onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, targetDesktop: DEFAULT_CUBE_STYLE.targetDesktop } }))}
                  />
                  <SliderRow
                    label="Tip Row Brightness"
                    value={config.style.behindCopyTone}
                    {...STYLE_LIMITS.behindCopyTone}
                    defaultValue={DEFAULT_CUBE_STYLE.behindCopyTone}
                    onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, behindCopyTone: v } }))}
                    onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, behindCopyTone: DEFAULT_CUBE_STYLE.behindCopyTone } }))}
                  />
                </div>
              </>
            )}

            {activeTab === 'image' && (
              <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                <div className="flex items-center justify-between pb-1 border-b border-white/10">
                  <span className="text-[11px] font-semibold text-white">Portrait Size & Position</span>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, image: { ...DEFAULT_IMAGE_CONFIG } }))}
                    className="text-[10px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 cursor-pointer"
                  >
                    Reset Image
                  </button>
                </div>
                <SliderRow
                  label="Size (Scale)"
                  value={config.image.scale}
                  {...IMAGE_LIMITS.scale}
                  defaultValue={DEFAULT_IMAGE_CONFIG.scale}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, scale: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, scale: DEFAULT_IMAGE_CONFIG.scale } }))}
                />
                <SliderRow
                  label="Position X"
                  value={config.image.x}
                  {...IMAGE_LIMITS.x}
                  defaultValue={DEFAULT_IMAGE_CONFIG.x}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, x: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, x: DEFAULT_IMAGE_CONFIG.x } }))}
                />
                <SliderRow
                  label="Position Y"
                  value={config.image.y}
                  {...IMAGE_LIMITS.y}
                  defaultValue={DEFAULT_IMAGE_CONFIG.y}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, y: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, y: DEFAULT_IMAGE_CONFIG.y } }))}
                />
                <SliderRow
                  label="Bottom Feather"
                  value={config.image.feather}
                  {...IMAGE_LIMITS.feather}
                  defaultValue={DEFAULT_IMAGE_CONFIG.feather}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, feather: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, feather: DEFAULT_IMAGE_CONFIG.feather } }))}
                />
                <p className="text-[10px] text-neutral-400 pt-1">
                  Tip: Enable <strong>Edit on Canvas</strong> above to drag the portrait frame or pull its corner handle directly.
                </p>
              </div>
            )}

            {activeTab === 'json' && (
              <div className="space-y-2.5">
                <pre className="text-[10px] font-mono text-neutral-200 bg-black/60 p-2.5 rounded-xl border border-white/10 overflow-auto max-h-48 select-text">
                  {JSON.stringify(persistableConfig(config), null, 2)}
                </pre>
                <button
                  type="button"
                  onClick={handleSaveNow}
                  className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium cursor-pointer"
                >
                  {saveFeedback ? '✓ Saved to Browser Storage' : 'Save to Browser Storage'}
                </button>
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <textarea
                    value={pasteInput}
                    onChange={(e) => {
                      setPasteInput(e.target.value)
                      setPasteStatus(null)
                    }}
                    placeholder="Paste About Studio JSON here..."
                    className="w-full h-20 p-2 rounded-lg bg-black/50 border border-white/10 text-[11px] font-mono text-neutral-200 focus:outline-none select-text"
                  />
                  {pasteStatus && (
                    <p className={`text-[10px] ${{ ok: 'text-emerald-400', warn: 'text-amber-300', error: 'text-red-400' }[pasteStatus.type]}`}>
                      {pasteStatus.text}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!pasteInput.trim()}
                    onClick={handleApplyJson}
                    className="w-full py-1.5 rounded-lg bg-[var(--accent,#06b6d4)]/20 border border-[var(--accent-hover,#22d3ee)]/45 text-[var(--accent-hover,#a5f3fc)] disabled:opacity-40 text-xs font-medium cursor-pointer"
                  >
                    Apply Pasted JSON
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-3.5 py-2 border-t border-white/10 bg-black/60 text-[11px] shrink-0">
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 text-[var(--accent-hover,#a5f3fc)] hover:brightness-125 font-medium cursor-pointer"
            >
              {copyStatus === 'copied' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copyStatus === 'copied' ? 'Copied JSON' : copyStatus === 'error' ? 'Copy Failed' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              Reset All
            </button>
          </div>

          {/* Resize Handle */}
          <div
            onPointerDown={(e) => {
              e.preventDefault()
              const startX = e.clientX
              const startW = panelWidth
              const onMove = (ev) => setPanelWidth(Math.round(clamp(startW + (ev.clientX - startX), 310, 560)))
              const onUp = () => {
                window.removeEventListener('pointermove', onMove)
                window.removeEventListener('pointerup', onUp)
              }
              window.addEventListener('pointermove', onMove)
              window.addEventListener('pointerup', onUp)
            }}
            title="Drag to resize panel width"
            className="absolute bottom-0 right-0 w-5 h-5 cursor-ew-resize flex items-end justify-end pb-1 pr-1 opacity-55 hover:opacity-100"
          >
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
              <path d="M9 1L1 9M9 5L5 9M9 9" stroke="var(--accent, #22d3ee)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
