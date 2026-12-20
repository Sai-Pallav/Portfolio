import { useCallback, useLayoutEffect, useRef } from 'react'
import SocialIcon from '@/components/ui/SocialIcon'
import { CONTACT_ACTIONS } from './contactActions.js'

const PROJECTED_CONTROL = "group/icon relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-surface)]/95 border border-[var(--border)] text-[var(--text-secondary)] hover:text-white hover:border-[var(--accent)]/60 transition-[color,background-color,border-color,box-shadow] duration-300 cursor-pointer shadow-[0_4px_20px_var(--shadow-color),0_0_12px_var(--accent-glow)] hover:shadow-[0_4px_24px_var(--shadow-color),0_0_20px_var(--accent-glow-strong)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] after:absolute after:inset-[-12px] after:content-[''] will-change-transform"
const STATIC_CONTROL = 'flex h-11 w-11 items-center justify-center rounded-xl bg-surface focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] border border-white/10 text-secondary hover:text-accent hover:border-accent/40 transition-all duration-300'
const PROJECTED_ICON = 'w-[18px] h-[18px] pointer-events-none text-[var(--text-secondary)] group-hover/icon:text-[var(--text-heading)] group-hover/icon:drop-shadow-[0_0_8px_var(--accent)] transition-all duration-200'

// Declare the coordinator's inline properties so React clears them on a switch to static.
const ROOT_STYLE = {
  position: 'absolute',
  top: 0,
  left: 0,
  willChange: 'transform',
  transform: 'translate3d(0px, 0px, 0)',
  zIndex: undefined,
  opacity: undefined,
  visibility: undefined,
}
const CONTAINER_STYLE = {
  width: '80px',
  height: '80px',
  contain: 'style',
  willChange: 'opacity',
  opacity: undefined,
  maskImage: undefined,
  WebkitMaskImage: undefined,
}
const CONTROL_STYLE = { transform: undefined, pointerEvents: 'none' }

function OrbitingIconBadge({ action, projected, getEntry, hoveredCountRef, glowColor, copied, copyText }) {
  const rootRef = useRef(null)
  const containerRef = useRef(null)
  const htmlRef = useRef(null)
  const glowRef = useRef(null)
  const hoverRef = useRef(false)
  const pointerInside = useRef(false)
  const entryRef = useRef(null)

  // Pointer hover and keyboard focus share one slowdown contribution per badge.
  const syncHighlight = useCallback(() => {
    const entry = entryRef.current
    if (!entry) return
    const active = pointerInside.current || entry.keyboardFocused
    if (active === hoverRef.current) return
    hoverRef.current = active
    hoveredCountRef.current = Math.max(0, hoveredCountRef.current + (active ? 1 : -1))
    entry.onHoverChange?.(active)
  }, [hoveredCountRef])

  useLayoutEffect(() => {
    if (!projected) return
    const entry = getEntry(action)
    entryRef.current = entry
    Object.assign(entry, {
      rootRef, containerRef, htmlRef, glowRef, hoverRef,
      keyboardFocused: htmlRef.current.matches(':focus-visible'),
      lastPosX: null,
      lastPosY: null,
      lastScale: null,
      lastOpacity: null,
      lastGlowOpacity: null,
      lastZIndex: null,
      lastMask: null,
      lastWillChange: 'opacity',
      currentPointerEvents: 'none',
      isRootVisible: false,
      isInitialized: false,
    })
    syncHighlight()

    return () => {
      pointerInside.current = false
      if (entry.rootRef === rootRef) {
        entry.keyboardFocused = false
        syncHighlight()
        entry.rootRef = entry.containerRef = entry.htmlRef = entry.glowRef = entry.hoverRef = null
      }
      entryRef.current = null
    }
  }, [projected, action, getEntry, syncHighlight])

  const controlProps = {
    ref: htmlRef,
    'data-contact-action': action.key,
    'aria-label': action.accessibleLabel,
    className: projected ? PROJECTED_CONTROL : STATIC_CONTROL,
    style: projected ? CONTROL_STYLE : undefined,
    onPointerEnter() {
      pointerInside.current = true
      syncHighlight()
    },
    onPointerLeave() {
      pointerInside.current = false
      syncHighlight()
    },
    onFocus(event) {
      if (entryRef.current) {
        entryRef.current.keyboardFocused = event.currentTarget.matches(':focus-visible')
        syncHighlight()
      }
    },
    onBlur() {
      if (entryRef.current) {
        entryRef.current.keyboardFocused = false
        syncHighlight()
      }
    },
  }

  const content = (
    <>
      <SocialIcon platform={action.platform} aria-hidden="true" className={projected ? PROJECTED_ICON : 'h-5 w-5'} />
      {projected && (
        <div
          ref={glowRef}
          className="absolute inset-0 rounded-xl pointer-events-none opacity-0 blur-sm"
          style={{ boxShadow: `0 0 16px ${glowColor}` }}
        />
      )}
    </>
  )

  // Keep the same native control focused when motion preferences or WebGL availability change.
  return (
    <div
      ref={rootRef}
      className={projected ? 'social-icon-overlay-root pointer-events-none opacity-0 focus-within:opacity-100' : 'contents'}
      style={projected ? ROOT_STYLE : undefined}
    >
      <div
        ref={containerRef}
        className={projected ? 'relative flex items-center justify-center pointer-events-none' : 'contents'}
        style={projected ? CONTAINER_STYLE : undefined}
      >
        <div className={projected ? 'relative flex items-center justify-center group/tooltip w-10 h-10 pointer-events-auto' : 'contents'}>
          {action.actionType === 'copy-email' ? (
            <button
              {...controlProps}
              type="button"
              onClick={() => copyText(action.key, action.url, 'Email address copied to clipboard.')}
            >
              {content}
            </button>
          ) : (
            <a {...controlProps} href={action.url} target="_blank" rel="noopener noreferrer" download={action.download}>
              {content}
            </a>
          )}
          {projected && (
            <div
              aria-hidden="true"
              className="invisible group-hover/tooltip:visible group-has-[:focus-visible]/tooltip:visible absolute bottom-full left-1/2 -translate-x-1/2 mb-3 inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 bg-[color-mix(in_srgb,var(--bg-surface)_84%,transparent)] border border-[color-mix(in_srgb,var(--text-primary)_10%,transparent)] backdrop-blur-xl shadow-[0_6px_20px_-6px_var(--shadow-color),inset_0_1px_0_color-mix(in_srgb,var(--text-primary)_8%,transparent)] opacity-0 translate-y-1.5 scale-[0.97] group-hover/tooltip:opacity-100 group-hover/tooltip:translate-y-0 group-hover/tooltip:scale-100 group-has-[:focus-visible]/tooltip:opacity-100 group-has-[:focus-visible]/tooltip:translate-y-0 group-has-[:focus-visible]/tooltip:scale-100 transition-[opacity,transform,visibility] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none pointer-events-none"
            >
              <span className={`text-[11px] font-normal leading-none tracking-[0.02em] capitalize whitespace-nowrap ${copied ? 'text-[var(--accent)]' : 'text-[color-mix(in_srgb,var(--text-primary)_90%,transparent)]'}`}>
                {copied ? 'Copied' : action.platform === 'github' ? 'GitHub' : action.platform === 'linkedin' ? 'LinkedIn' : action.platform === 'leetcode' ? 'LeetCode' : action.platform}
              </span>
              <span className="absolute top-full left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[color-mix(in_srgb,var(--bg-surface)_84%,transparent)] border-r border-b border-[color-mix(in_srgb,var(--text-primary)_10%,transparent)]" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ContactActions({ mode, getEntry, hoveredCountRef, glowColor, copiedId, copyText }) {
  const projected = mode === 'projected'
  const stripClass = mode === 'pending' ? 'contact-actions-pending' : 'contact-actions-static'
  return (
    <nav
      aria-label="Contact links"
      className={projected ? 'absolute inset-0 pointer-events-none overflow-visible' : stripClass}
    >
      <div className={projected ? 'contents' : 'contact-action-strip rounded-2xl bg-surface/50 border border-white/5 backdrop-blur-md shadow-2xl'}>
        {CONTACT_ACTIONS.map(action => (
          <OrbitingIconBadge
            key={action.key}
            action={action}
            projected={projected}
            getEntry={getEntry}
            hoveredCountRef={hoveredCountRef}
            glowColor={glowColor}
            copied={copiedId === action.key}
            copyText={copyText}
          />
        ))}
      </div>
    </nav>
  )
}
