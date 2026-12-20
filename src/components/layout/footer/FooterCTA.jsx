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
        className="contact-cta-btn group relative inline-flex h-11 items-center gap-2 overflow-hidden rounded-full px-7 text-[13px] font-semibold tracking-[-0.01em] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
      >
        <span className="leading-none">Start a Conversation</span>
        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center transition-transform duration-200 ease-out group-hover:translate-x-[2px] group-focus-visible:translate-x-[2px]"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="block"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M3 8h10" />
            <path d="m9 4 4 4-4 4" />
          </svg>
        </span>
      </button>
    </div>
  )
})

export default FooterCTA
