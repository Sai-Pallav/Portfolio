import { memo } from 'react'

const FooterCTA = memo(function FooterCTA({ onStartConversation }) {
  return (
    <div className="max-w-6xl mx-auto w-full pt-8 pb-12 md:pt-10 md:pb-14 flex flex-col items-center justify-center text-center px-6">
      <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-[var(--text-muted)] mb-2.5 select-none">
        Still here?
      </span>
      <h2 className="text-2xl sm:text-3xl md:text-[32px] font-semibold font-heading text-[var(--text-heading)] tracking-tight leading-snug max-w-lg mb-6">
        Let's build something meaningful together.
      </h2>
      <button
        type="button"
        onClick={onStartConversation}
        className="group inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.025] px-6 py-2.5 sm:py-3 text-xs font-semibold text-[var(--text-primary)] transform-gpu transition-[transform,translate,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform hover:bg-white/[0.05] hover:border-white/[0.16] hover:shadow-[0_6px_20px_rgba(0,0,0,0.6)] motion-safe:hover:-translate-y-[1.5px] active:translate-y-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
      >
        <span>Start a Conversation</span>
        <span className="text-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">
          <svg width="1em" height="1lh" fill="currentColor" aria-hidden="true" focusable="false">
            <text y="1em">→</text>
          </svg>
        </span>
      </button>
    </div>
  )
})

export default FooterCTA
