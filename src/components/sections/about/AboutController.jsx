import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react'
import {
  clamp,
  clearAboutConfigStorage,
  DEFAULT_ABOUT_CONFIG,
  DEFAULT_AUTO_SETTINGS,
  DEFAULT_CUBE_STYLE,
  DEFAULT_CUSTOM_CUBES,
  DEFAULT_IMAGE_CONFIG,
  sanitizeAboutConfig,
  saveAboutConfig,
} from './aboutConfig'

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
 *   snapshot: { layout: any, portraitRect: { x: number, y: number, width: number, height: number }, autoCubes: any[] } | null,
 * }} props
 */
export default function AboutController({ sectionRef, config, setConfig, snapshot }) {
  const [isInView, setIsInView] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState(/** @type {'cubes' | 'image' | 'json'} */ ('cubes'))
  const [selectedCubeId, setSelectedCubeId] = useState(/** @type {string | null} */ (null))
  const [panelPos, setPanelPos] = useState(/** @type {{ x: number, y: number } | null} */ (null))
  const [panelWidth, setPanelWidth] = useState(372)
  const [isDraggingPanel, setIsDraggingPanel] = useState(false)
  const [overlayHost, setOverlayHost] = useState(/** @type {HTMLElement | null} */ (null))
  const [copyStatus, setCopyStatus] = useState(/** @type {'idle' | 'copied' | 'error'} */ ('idle'))
  const [saveFeedback, setSaveFeedback] = useState(false)
  const [pasteInput, setPasteInput] = useState('')
  const [pasteStatus, setPasteStatus] = useState(/** @type {{ type: 'ok' | 'error', text: string } | null} */ (null))

  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const dragRef = useRef(/** @type {any} */ (null))
  const uidCounter = useRef(1)

  useEffect(() => {
    const el = sectionRef.current
    setOverlayHost(el)
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => setIsInView(entry.isIntersecting),
      { threshold: 0.05 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [sectionRef])

  const makeCubeId = useCallback(() => {
    uidCounter.current += 1
    return `custom-${Date.now().toString(36)}-${uidCounter.current}`
  }, [])

  const snapshotAutoIntoCustom = useCallback((/** @type {any[]} */ autoCubes) => {
    return autoCubes.map((c, i) => ({
      ...c,
      id: `cube-${c.row}-${c.col}-${i}`,
      offsetX: c.offsetX ?? 0,
      offsetY: c.offsetY ?? 0,
      scale: c.scale ?? 1,
      toneMode: c.toneMode ?? 'auto',
    }))
  }, [])

  const ensureCustomCubes = useCallback((/** @type {ReturnType<typeof sanitizeAboutConfig>} */ prev) => {
    if (prev.cubeMode === 'custom') return prev.customCubes
    const seeded = snapshotAutoIntoCustom(snapshot?.autoCubes ?? [])
    return seeded
  }, [snapshot?.autoCubes, snapshotAutoIntoCustom])

  const switchMode = useCallback((/** @type {'auto' | 'custom'} */ mode) => {
    setConfig((prev) => {
      if (mode === 'auto') return { ...prev, cubeMode: 'auto' }
      const customCubes = prev.customCubes.length > 0
        ? prev.customCubes
        : snapshotAutoIntoCustom(snapshot?.autoCubes ?? [])
      return { ...prev, cubeMode: 'custom', customCubes }
    })
  }, [setConfig, snapshot?.autoCubes, snapshotAutoIntoCustom])

  const syncFromAuto = useCallback(() => {
    const autoList = snapshot?.autoCubes ?? []
    setConfig((prev) => ({
      ...prev,
      cubeMode: 'custom',
      customCubes: snapshotAutoIntoCustom(autoList),
    }))
    if (autoList.length > 0) setSelectedCubeId(`cube-${autoList[0].row}-${autoList[0].col}-0`)
  }, [setConfig, snapshot?.autoCubes, snapshotAutoIntoCustom])

  const addCubeAt = useCallback((row, col) => {
    const id = makeCubeId()
    setConfig((prev) => {
      const base = ensureCustomCubes(prev)
      const exists = base.find((c) => c.row === row && c.col === col)
      if (exists) {
        setSelectedCubeId(exists.id)
        return { ...prev, cubeMode: 'custom', customCubes: base }
      }
      const nextCube = {
        id,
        row,
        col,
        offsetX: 0,
        offsetY: 0,
        pitch: prev.style.pitch,
        yaw: prev.style.yaw,
        recess: 0.1,
        scale: 1,
        toneMode: /** @type {'auto'} */ ('auto'),
        tone: 1,
      }
      return { ...prev, cubeMode: 'custom', customCubes: [...base, nextCube] }
    })
    setSelectedCubeId(id)
  }, [ensureCustomCubes, makeCubeId, setConfig])

  const addCubeSmart = useCallback(() => {
    const rows = snapshot?.layout?.rows ?? 10
    const cols = snapshot?.layout?.columns ?? 12
    const occupied = new Set(
      (config.cubeMode === 'custom' ? config.customCubes : snapshot?.autoCubes ?? [])
        .map((c) => `${c.row},${c.col}`),
    )
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < Math.max(1, Math.floor(cols * 0.55)); c += 1) {
        if (!occupied.has(`${r},${c}`)) {
          addCubeAt(r, c)
          return
        }
      }
    }
    addCubeAt(0, 0)
  }, [addCubeAt, config.cubeMode, config.customCubes, snapshot?.autoCubes, snapshot?.layout?.columns, snapshot?.layout?.rows])

  const updateCube = useCallback((id, patch) => {
    setConfig((prev) => {
      const base = ensureCustomCubes(prev)
      return {
        ...prev,
        cubeMode: 'custom',
        customCubes: base.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }
    })
  }, [ensureCustomCubes, setConfig])

  const deleteCube = useCallback((id) => {
    setConfig((prev) => {
      const base = ensureCustomCubes(prev)
      const next = base.filter((c) => c.id !== id)
      return { ...prev, cubeMode: 'custom', customCubes: next }
    })
  }, [ensureCustomCubes, setConfig])

  const clearAllCubes = useCallback(() => {
    setConfig((prev) => ({ ...prev, cubeMode: 'custom', customCubes: [] }))
    setSelectedCubeId(null)
  }, [setConfig])

  const activeCubes = useMemo(
    () => (config.cubeMode === 'custom' ? config.customCubes : snapshot?.autoCubes ?? []),
    [config.cubeMode, config.customCubes, snapshot?.autoCubes],
  )

  const selectedCube = useMemo(
    () => activeCubes.find((c) => c.id === selectedCubeId) ?? activeCubes[0] ?? null,
    [activeCubes, selectedCubeId],
  )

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
    const payload = JSON.stringify({
      cubeMode: config.cubeMode,
      auto: config.auto,
      style: config.style,
      customCubes: config.customCubes,
      image: config.image,
    }, null, 2)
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
      setPasteStatus({ type: 'ok', text: 'Applied configuration!' })
    } catch {
      setPasteStatus({ type: 'error', text: 'Invalid JSON payload' })
    }
  }, [config.editOverlay, config.previewSettled, pasteInput, setConfig])

  const handleResetAll = useCallback(() => {
    clearAboutConfigStorage()
    setConfig((prev) => ({
      ...DEFAULT_ABOUT_CONFIG,
      auto: { ...DEFAULT_AUTO_SETTINGS },
      style: { ...DEFAULT_CUBE_STYLE },
      customCubes: DEFAULT_CUSTOM_CUBES.map((c) => ({ ...c })),
      image: { ...DEFAULT_IMAGE_CONFIG },
      previewSettled: prev.previewSettled,
      editOverlay: prev.editOverlay,
    }))
    setSelectedCubeId(null)
  }, [setConfig])

  // Canvas overlay drag handlers for resting cubes and portrait image.
  const startCubeDrag = useCallback((e, cube) => {
    e.stopPropagation()
    e.preventDefault()
    const targetId = cube.id
    let resolvedId = targetId
    if (config.cubeMode !== 'custom') {
      const seeded = snapshotAutoIntoCustom(snapshot?.autoCubes ?? [])
      const match = seeded.find((c) => c.row === cube.row && c.col === cube.col)
      resolvedId = match?.id ?? targetId
      setConfig((prev) => ({ ...prev, cubeMode: 'custom', customCubes: seeded }))
    }
    setSelectedCubeId(resolvedId)
    const startX = e.clientX
    const startY = e.clientY
    const origOffX = cube.offsetX ?? 0
    const origOffY = cube.offsetY ?? 0

    const onMove = (ev) => {
      const dx = Math.round(clamp(origOffX + (ev.clientX - startX), -400, 400))
      const dy = Math.round(clamp(origOffY + (ev.clientY - startY), -400, 400))
      setConfig((prev) => ({
        ...prev,
        cubeMode: 'custom',
        customCubes: prev.customCubes.map((c) => (c.id === resolvedId ? { ...c, offsetX: dx, offsetY: dy } : c)),
      }))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.cubeMode, setConfig, snapshot?.autoCubes, snapshotAutoIntoCustom])

  const startImageDrag = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()
    setActiveTab('image')
    const startX = e.clientX
    const startY = e.clientY
    const origX = config.image.x
    const origY = config.image.y

    const onMove = (ev) => {
      const nextX = Math.round(clamp(origX + (ev.clientX - startX), -400, 400))
      const nextY = Math.round(clamp(origY + (ev.clientY - startY), -400, 400))
      setConfig((prev) => ({ ...prev, image: { ...prev.image, x: nextX, y: nextY } }))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [config.image.x, config.image.y, setConfig])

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
      const nextScale = Math.round(clamp(origScale + (delta / (baseW / origScale)) * 2, 0.4, 1.8) * 100) / 100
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

  const overlay = config.editOverlay && isInView && overlayHost && snapshot?.layout
    ? createPortal(
      <div
        className="absolute inset-0 z-[20] pointer-events-auto select-none"
        style={{ overflow: 'visible' }}
      >
        {/* Grid cells for click-to-add */}
        {Array.from({ length: snapshot.layout.rows * snapshot.layout.columns }, (_, idx) => {
          const row = Math.floor(idx / snapshot.layout.columns)
          const col = idx % snapshot.layout.columns
          const x = snapshot.layout.left + col * snapshot.layout.pitch
          const y = snapshot.layout.top + row * snapshot.layout.pitch
          const size = snapshot.layout.size
          const occupied = activeCubes.some((c) => c.row === row && c.col === col)
          return (
            <button
              key={`cell-${row}-${col}`}
              type="button"
              onClick={() => addCubeAt(row, col)}
              title={occupied ? `Cell (${row}, ${col})` : `Click to add cube at (${row}, ${col})`}
              style={{ left: x, top: y, width: size, height: size }}
              className="absolute border border-dashed border-white/[0.08] hover:border-[var(--accent-hover,#38bdf8)]/50 hover:bg-[var(--accent,#06b6d4)]/[0.06] transition-colors flex items-start justify-start p-1 cursor-crosshair"
            >
              <span className="text-[9px] font-mono text-white/25 pointer-events-none">
                {row},{col}
              </span>
            </button>
          )
        })}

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

        {/* Active cube handles */}
        {activeCubes.map((cube, i) => {
          const size = snapshot.layout.size * (cube.scale ?? 1)
          const baseCx = snapshot.layout.left + cube.col * snapshot.layout.pitch + snapshot.layout.size / 2
          const baseCy = snapshot.layout.top + cube.row * snapshot.layout.pitch + snapshot.layout.size / 2
          const x = baseCx + (cube.offsetX ?? 0) - size / 2
          const y = baseCy + (cube.offsetY ?? 0) - size / 2
          const isSelected = selectedCube?.id === cube.id
          return (
            <div
              key={cube.id}
              onPointerDown={(e) => startCubeDrag(e, cube)}
              style={{ left: x, top: y, width: size, height: size }}
              className={`absolute rounded-md border-2 cursor-grab active:cursor-grabbing z-[22] transition-colors ${isSelected
                ? 'border-[var(--accent-hover,#22d3ee)] bg-[var(--accent,#06b6d4)]/15 shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                : 'border-white/45 bg-white/[0.04] hover:border-[var(--accent-hover,#22d3ee)]/80'
                }`}
              title={`Cube #${i + 1} (${cube.row}, ${cube.col}) — drag to arrange`}
            >
              <span className="absolute -top-2.5 -left-2 px-1.5 py-0.5 rounded bg-neutral-950/90 border border-white/25 text-[9px] font-mono text-white pointer-events-none">
                #{i + 1}
              </span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  deleteCube(cube.id)
                }}
                title={`Delete cube #${i + 1}`}
                className="absolute -top-2.5 -right-2 w-5 h-5 rounded-full bg-red-500/90 hover:bg-red-400 text-white flex items-center justify-center text-[11px] shadow cursor-pointer"
              >
                ×
              </button>
            </div>
          )
        })}
      </div>,
      overlayHost,
    )
    : null

  const visibilityClass = isInView
    ? 'opacity-100 translate-y-0 pointer-events-auto'
    : 'opacity-0 translate-y-3 pointer-events-none'

  if (!isOpen) {
    return (
      <>
        {overlay}
        {createPortal(
          <div className={`fixed bottom-6 left-4 md:bottom-8 md:left-8 z-[60] transition-all duration-200 ${visibilityClass}`}>
            <div className="inline-flex items-center rounded-full bg-neutral-950/92 backdrop-blur-xl border border-white/15 shadow-[0_8px_28px_rgba(0,0,0,0.75)] overflow-hidden text-white">
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="px-3.5 py-2 inline-flex items-center gap-2 text-[11px] font-medium hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-hover,#22d3ee)]" />
                <span>About Studio</span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {activeCubes.length} · {config.cubeMode === 'custom' ? 'Custom' : 'Auto'}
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
                <span>Edit Grid</span>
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
          ref={panelRef}
          data-lenis-prevent
          style={panelPos
            ? { left: panelPos.x, top: panelPos.y, width: panelWidth, maxHeight: 'min(640px, calc(100vh - 32px))' }
            : { width: panelWidth, maxHeight: 'min(640px, calc(100vh - 48px))' }}
          className={`fixed ${!panelPos ? 'bottom-6 left-4 md:bottom-8 md:left-8' : ''} z-[60] max-w-[92vw] flex flex-col bg-neutral-950/94 backdrop-blur-2xl border ${isDraggingPanel ? 'border-[var(--border-glow,#22d3ee)]' : 'border-white/12'} rounded-2xl shadow-[0_14px_50px_rgba(0,0,0,0.88)] text-white overflow-hidden select-none font-sans transition-[opacity,transform] duration-200 ${visibilityClass}`}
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
                  {activeCubes.length} resting cubes · Image {config.image.scale.toFixed(2)}x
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
              <span>{config.editOverlay ? 'Hide Canvas Grid' : 'Edit on Canvas'}</span>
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
                {/* Mode & Actions */}
                <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                      Arrangement Mode
                    </span>
                    <div className="inline-flex rounded-md bg-black/50 p-0.5 border border-white/10">
                      {['auto', 'custom'].map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => switchMode(/** @type {'auto' | 'custom'} */ (mode))}
                          className={`px-2.5 py-0.5 rounded text-[10px] font-medium capitalize cursor-pointer ${config.cubeMode === mode
                            ? 'bg-[var(--accent,#06b6d4)]/25 text-[var(--accent-hover,#a5f3fc)] border border-[var(--accent-hover,#22d3ee)]/45'
                            : 'text-neutral-400 hover:text-white border border-transparent'
                            }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={addCubeSmart}
                      className="py-1.5 px-2 rounded-lg bg-[var(--accent,#06b6d4)]/20 hover:bg-[var(--accent,#06b6d4)]/30 border border-[var(--accent-hover,#22d3ee)]/45 text-[var(--accent-hover,#a5f3fc)] text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Cube</span>
                    </button>
                    <button
                      type="button"
                      onClick={syncFromAuto}
                      className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[10.5px] font-medium cursor-pointer"
                      title="Snapshot current Auto cascade into editable Custom cubes"
                    >
                      Load Auto
                    </button>
                    <button
                      type="button"
                      onClick={clearAllCubes}
                      className="py-1.5 px-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300 text-[10.5px] font-medium cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* Cube Selector Chips */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                    <span>Cubes ({activeCubes.length})</span>
                    {config.cubeMode === 'auto' && (
                      <span className="text-[9.5px] normal-case text-neutral-500">
                        Click any cube or Add to customize
                      </span>
                    )}
                  </div>
                  {activeCubes.length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-white/15 text-center text-neutral-400 text-[11px]">
                      No resting cubes. Click <strong>Add Cube</strong> or click any cell on <strong>Edit on Canvas</strong>.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeCubes.map((cube, i) => {
                        const selected = selectedCube?.id === cube.id
                        return (
                          <div
                            key={cube.id}
                            className={`inline-flex items-center rounded-lg border text-[10.5px] font-mono overflow-hidden ${selected
                              ? 'bg-[var(--accent,#06b6d4)]/20 border-[var(--accent-hover,#22d3ee)]/60 text-[var(--accent-hover,#a5f3fc)]'
                              : 'bg-white/5 border-white/10 text-neutral-300'
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedCubeId(cube.id)}
                              className="px-2 py-1 hover:bg-white/5 cursor-pointer"
                            >
                              #{i + 1} ({cube.row},{cube.col})
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCube(cube.id)}
                              title={`Delete cube #${i + 1}`}
                              className="px-1.5 py-1 border-l border-white/10 hover:bg-red-500/25 hover:text-red-300 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Selected Cube Inspector */}
                {selectedCube && (
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between pb-1 border-b border-white/10">
                      <span className="text-[11px] font-semibold text-white">
                        Cube ({selectedCube.row}, {selectedCube.col})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCube(selectedCube.id, { offsetX: 0, offsetY: 0 })}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 cursor-pointer"
                          title="Reset X/Y pixel offset to grid cell center"
                        >
                          Snap Cell
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCube(selectedCube.id)}
                          className="p-1 rounded bg-red-500/15 hover:bg-red-500/30 text-red-300 cursor-pointer"
                          title="Delete selected cube"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3">
                      <SliderRow
                        label="Row"
                        value={selectedCube.row}
                        min={0}
                        max={Math.max(1, (snapshot?.layout?.rows ?? 12) - 1)}
                        step={1}
                        onChange={(v) => updateCube(selectedCube.id, { row: v })}
                      />
                      <SliderRow
                        label="Column"
                        value={selectedCube.col}
                        min={0}
                        max={Math.max(1, (snapshot?.layout?.columns ?? 16) - 1)}
                        step={1}
                        onChange={(v) => updateCube(selectedCube.id, { col: v })}
                      />
                    </div>
                    <SliderRow
                      label="Offset X"
                      value={selectedCube.offsetX ?? 0}
                      min={-300}
                      max={300}
                      step={1}
                      unit="px"
                      defaultValue={0}
                      onChange={(v) => updateCube(selectedCube.id, { offsetX: v })}
                      onReset={() => updateCube(selectedCube.id, { offsetX: 0 })}
                    />
                    <SliderRow
                      label="Offset Y"
                      value={selectedCube.offsetY ?? 0}
                      min={-300}
                      max={300}
                      step={1}
                      unit="px"
                      defaultValue={0}
                      onChange={(v) => updateCube(selectedCube.id, { offsetY: v })}
                      onReset={() => updateCube(selectedCube.id, { offsetY: 0 })}
                    />
                    <SliderRow
                      label="Scale"
                      value={selectedCube.scale ?? 1}
                      min={0.5}
                      max={1.6}
                      step={0.02}
                      unit="x"
                      defaultValue={1}
                      onChange={(v) => updateCube(selectedCube.id, { scale: v })}
                      onReset={() => updateCube(selectedCube.id, { scale: 1 })}
                    />
                    <SliderRow
                      label="Pitch (Tilt X)"
                      value={selectedCube.pitch}
                      min={0}
                      max={65}
                      step={1}
                      unit="°"
                      defaultValue={config.style.pitch}
                      onChange={(v) => updateCube(selectedCube.id, { pitch: v })}
                      onReset={() => updateCube(selectedCube.id, { pitch: config.style.pitch })}
                    />
                    <SliderRow
                      label="Yaw (Tilt Y)"
                      value={selectedCube.yaw}
                      min={-45}
                      max={45}
                      step={1}
                      unit="°"
                      defaultValue={config.style.yaw}
                      onChange={(v) => updateCube(selectedCube.id, { yaw: v })}
                      onReset={() => updateCube(selectedCube.id, { yaw: config.style.yaw })}
                    />
                    <SliderRow
                      label="Depth Recess"
                      value={selectedCube.recess}
                      min={-0.3}
                      max={0.5}
                      step={0.01}
                      defaultValue={0.1}
                      onChange={(v) => updateCube(selectedCube.id, { recess: v })}
                      onReset={() => updateCube(selectedCube.id, { recess: 0.1 })}
                    />
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-neutral-300">Brightness Tone</span>
                      <div className="inline-flex rounded-md bg-black/50 p-0.5 border border-white/10">
                        {[
                          { id: 'auto', label: 'Auto' },
                          { id: 'bright', label: 'Bright' },
                          { id: 'dim', label: 'Dim' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateCube(selectedCube.id, { toneMode: opt.id })}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${(selectedCube.toneMode ?? 'auto') === opt.id
                              ? 'bg-[var(--accent,#06b6d4)]/25 text-[var(--accent-hover,#a5f3fc)]'
                              : 'text-neutral-400 hover:text-white'
                              }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Global Style & Auto Cascade */}
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="flex items-center justify-between pb-1 border-b border-white/10">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                      Global & Cascade Settings
                    </span>
                  </div>
                  <SliderRow
                    label="Grid Cube Size (Desktop)"
                    value={config.style.targetDesktop}
                    min={60}
                    max={140}
                    step={1}
                    unit="px"
                    defaultValue={DEFAULT_CUBE_STYLE.targetDesktop}
                    onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, targetDesktop: v } }))}
                    onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, targetDesktop: DEFAULT_CUBE_STYLE.targetDesktop } }))}
                  />
                  <SliderRow
                    label="Behind-Copy Dimming"
                    value={config.style.behindCopyTone}
                    min={0.15}
                    max={1}
                    step={0.01}
                    defaultValue={DEFAULT_CUBE_STYLE.behindCopyTone}
                    onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, behindCopyTone: v } }))}
                    onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, behindCopyTone: DEFAULT_CUBE_STYLE.behindCopyTone } }))}
                  />
                  {config.cubeMode === 'auto' && (
                    <>
                      <SliderRow
                        label="Auto Pitch"
                        value={config.style.pitch}
                        min={10}
                        max={60}
                        step={1}
                        unit="°"
                        defaultValue={DEFAULT_CUBE_STYLE.pitch}
                        onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, pitch: v } }))}
                        onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, pitch: DEFAULT_CUBE_STYLE.pitch } }))}
                      />
                      <SliderRow
                        label="Auto Yaw"
                        value={config.style.yaw}
                        min={-40}
                        max={40}
                        step={1}
                        unit="°"
                        defaultValue={DEFAULT_CUBE_STYLE.yaw}
                        onChange={(v) => setConfig((prev) => ({ ...prev, style: { ...prev.style, yaw: v } }))}
                        onReset={() => setConfig((prev) => ({ ...prev, style: { ...prev.style, yaw: DEFAULT_CUBE_STYLE.yaw } }))}
                      />
                      <SliderRow
                        label="Cascade Top X"
                        value={config.auto.topX}
                        min={0}
                        max={0.45}
                        step={0.01}
                        defaultValue={DEFAULT_AUTO_SETTINGS.topX}
                        onChange={(v) => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, topX: v } }))}
                        onReset={() => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, topX: DEFAULT_AUTO_SETTINGS.topX } }))}
                      />
                      <SliderRow
                        label="Cascade Bottom X"
                        value={config.auto.bottomX}
                        min={0.1}
                        max={0.65}
                        step={0.01}
                        defaultValue={DEFAULT_AUTO_SETTINGS.bottomX}
                        onChange={(v) => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, bottomX: v } }))}
                        onReset={() => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, bottomX: DEFAULT_AUTO_SETTINGS.bottomX } }))}
                      />
                      <SliderRow
                        label="Max Cubes (Desktop)"
                        value={config.auto.maxCubesDesktop}
                        min={0}
                        max={22}
                        step={1}
                        defaultValue={DEFAULT_AUTO_SETTINGS.maxCubesDesktop}
                        onChange={(v) => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, maxCubesDesktop: v } }))}
                        onReset={() => setConfig((prev) => ({ ...prev, auto: { ...prev.auto, maxCubesDesktop: DEFAULT_AUTO_SETTINGS.maxCubesDesktop } }))}
                      />
                    </>
                  )}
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
                  min={0.4}
                  max={1.8}
                  step={0.01}
                  unit="x"
                  defaultValue={DEFAULT_IMAGE_CONFIG.scale}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, scale: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, scale: DEFAULT_IMAGE_CONFIG.scale } }))}
                />
                <SliderRow
                  label="Position X"
                  value={config.image.x}
                  min={-350}
                  max={350}
                  step={1}
                  unit="px"
                  defaultValue={DEFAULT_IMAGE_CONFIG.x}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, x: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, x: DEFAULT_IMAGE_CONFIG.x } }))}
                />
                <SliderRow
                  label="Position Y"
                  value={config.image.y}
                  min={-350}
                  max={350}
                  step={1}
                  unit="px"
                  defaultValue={DEFAULT_IMAGE_CONFIG.y}
                  onChange={(v) => setConfig((prev) => ({ ...prev, image: { ...prev.image, y: v } }))}
                  onReset={() => setConfig((prev) => ({ ...prev, image: { ...prev.image, y: DEFAULT_IMAGE_CONFIG.y } }))}
                />
                <SliderRow
                  label="Bottom Feather"
                  value={config.image.feather}
                  min={0.5}
                  max={1}
                  step={0.01}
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
                  {JSON.stringify({
                    cubeMode: config.cubeMode,
                    auto: config.auto,
                    style: config.style,
                    customCubes: config.customCubes,
                    image: config.image,
                  }, null, 2)}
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
                    <p className={`text-[10px] ${pasteStatus.type === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>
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
