import { useId } from 'react'
import { ChevronRight, RotateCcw } from 'lucide-react'

export default function ControlSection({
  title,
  right,
  modifiedCount = 0,
  isCollapsed,
  onToggleCollapse,
  onResetSection,
  children,
}) {
  const bodyId = useId()
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1.5 wf-accent-bg-soft border-b wf-accent-border-soft">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex items-center gap-1.5 text-left flex-1 min-w-0 group focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          aria-controls={bodyId}
          aria-expanded={!isCollapsed}
        >
          <span
            aria-hidden="true"
            className={`wf-accent-text opacity-80 group-hover:opacity-100 transition-[opacity,transform,rotate] duration-150 inline-flex items-center justify-center w-3 ${isCollapsed ? '' : 'rotate-90'}`}
          >
            <ChevronRight aria-hidden="true" className="w-3 h-3" />
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider wf-accent-text truncate">
            {title}
          </span>
          {modifiedCount > 0 && (
            <span className="px-1.5 rounded-full wf-accent-pill-active border text-[9px] font-mono shrink-0">
              {modifiedCount}
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          {right && <span className="text-[9px] text-neutral-300 hidden sm:inline">{right}</span>}
          {modifiedCount > 0 && (
            <button
              type="button"
              onClick={onResetSection}
              aria-label={`Reset ${title} to defaults`}
              title={`Reset ${title} to defaults`}
              className="p-1 rounded bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white transition-colors"
            >
              <RotateCcw aria-hidden="true" className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>
      <div id={bodyId} hidden={isCollapsed} className="p-1 space-y-0.5">
        {!isCollapsed && children}
      </div>
    </div>
  )
}
