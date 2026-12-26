import { useCallback, useLayoutEffect, useRef } from 'react'
import SocialIcon from '@/components/ui/SocialIcon'
import { CONTACT_ACTIONS } from './contactActions.js'

const PROJECTED_CONTROL = "group/icon relative flex h-10 w-10 items-center justify-center rounded-xl contact-glass-tile text-[var(--text-secondary)] hover:text-white cursor-pointer after:absolute after:inset-[-12px] after:content-[''] will-change-transform"
const STATIC_CONTROL = 'group/icon flex h-11 w-11 items-center justify-center rounded-xl contact-glass-tile cursor-pointer'
const ICON = 'pointer-events-none text-[color-mix(in_srgb,color-mix(in_srgb,var(--contact-stage-accent)_16%,var(--text-primary))_84%,transparent)] group-hover/icon:text-[var(--text-heading)] group-hover/icon:drop-shadow-[0_0_5px_var(--accent-glow-strong)] transition-all duration-200'
// LinkedIn is a solid block, so it needs a smaller box to look the same size as the outlined marks.
const PROJECTED_ICON_SIZE = { linkedin: 'w-4 h-4', default: 'w-[18px] h-[18px]' }
const STATIC_ICON_SIZE = { linkedin: 'w-[18px] h-[18px]', default: 'w-5 h-5' }
const TOOLTIP_LABEL = { github: 'GitHub', linkedin: 'LinkedIn', leetcode: 'LeetCode' }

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
const CONTROL_STYLE = { transform: undefined, pointerEvents: 'none', '--tile-light-x': undefined, '--tile-light-y': undefined }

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
      lastLightX: null,
      lastLightY: null,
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

  const iconSize = projected ? PROJECTED_ICON_SIZE : STATIC_ICON_SIZE
  const content = (
    <>
      <SocialIcon platform={action.platform} aria-hidden="true" className={`${iconSize[action.platform] ?? iconSize.default} ${ICON}`} />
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
        <div data-copied={copied} className={`relative flex items-center justify-center group/tooltip pointer-events-auto ${projected ? 'w-10 h-10' : 'w-11 h-11'}`}>
          {action.actionType === 'copy-email' ? (
            <button
              {...controlProps}
              type="button"
              onClick={() => copyText(action.key, action.url)}
            >
              {content}
            </button>
          ) : (
            <a {...controlProps} href={action.url} target="_blank" rel="noopener noreferrer" download={action.download}>
              {content}
            </a>
          )}
          <div
            aria-hidden="true"
            className="invisible group-hover/tooltip:visible group-has-[:focus-visible]/tooltip:visible group-data-[copied=true]/tooltip:visible absolute bottom-full left-1/2 -translate-x-1/2 mb-3 inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 bg-[color-mix(in_srgb,var(--bg-surface)_84%,transparent)] border border-[color-mix(in_srgb,var(--text-primary)_10%,transparent)] backdrop-blur-xl shadow-[0_6px_20px_-6px_var(--shadow-color),inset_0_1px_0_color-mix(in_srgb,var(--text-primary)_8%,transparent)] opacity-0 translate-y-1.5 scale-[0.97] group-hover/tooltip:opacity-100 group-hover/tooltip:translate-y-0 group-hover/tooltip:scale-100 group-has-[:focus-visible]/tooltip:opacity-100 group-has-[:focus-visible]/tooltip:translate-y-0 group-has-[:focus-visible]/tooltip:scale-100 group-data-[copied=true]/tooltip:opacity-100 group-data-[copied=true]/tooltip:translate-y-0 group-data-[copied=true]/tooltip:scale-100 transition-[opacity,transform,visibility] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none pointer-events-none"
          >
            <span className={`text-[11px] font-normal leading-none tracking-[0.02em] capitalize whitespace-nowrap ${copied ? 'text-[var(--accent)]' : 'text-[color-mix(in_srgb,var(--text-primary)_90%,transparent)]'}`}>
              {copied ? 'Copied' : TOOLTIP_LABEL[action.platform] ?? action.platform}
            </span>
            <span className="absolute top-full left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[color-mix(in_srgb,var(--bg-surface)_84%,transparent)] border-r border-b border-[color-mix(in_srgb,var(--text-primary)_10%,transparent)]" />
          </div>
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
      <div className={projected ? 'contents' : 'contact-action-strip rounded-2xl'}>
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
