import { memo } from 'react'

const FooterCTA = memo(function FooterCTA({ onStartConversation }) {
  return (
    <div className="max-w-6xl mx-auto w-full flex flex-col items-center justify-center text-center px-6">
      <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-[color-mix(in_srgb,var(--text-muted)_76%,white)] mb-2.5 select-none">
        Still here?
      </span>
      <h2 className="text-2xl sm:text-3xl md:text-[32px] font-semibold font-heading text-[var(--text-heading)] tracking-tight leading-snug max-w-2xl mb-6">
        <span className="sm:whitespace-nowrap">
          Let&apos;s build something{' '}
          <span className="contact-cta-accent bg-gradient-to-r from-primary via-accent to-accent-hover bg-clip-text">
            meaningful
          </span>
        </span>
        <br />
        together.
      </h2>
      <button
        type="button"
        onClick={onStartConversation}
        className="group inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/55 bg-[var(--bg-raised)]/85 px-6 py-2.5 sm:py-3 text-xs font-semibold text-[var(--text-primary)] transition-[border-color] duration-200 ease-out hover:border-[var(--accent)] focus-visible:border-[var(--accent)] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
      >
        <span>Start a Conversation</span>
        <span className="text-[var(--accent)] transition-transform duration-200 ease-out group-hover:translate-x-1 group-focus-visible:translate-x-1">
          <svg width="1em" height="1lh" fill="currentColor" aria-hidden="true" focusable="false">
            <text y="1em">→</text>
          </svg>
        </span>
      </button>
    </div>
  )
})

export default FooterCTA
