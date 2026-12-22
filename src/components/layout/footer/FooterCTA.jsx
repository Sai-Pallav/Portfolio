import { memo } from 'react'

const FooterCTA = memo(function FooterCTA({ onStartConversation }) {
  return (
    <div className="max-w-6xl mx-auto w-full flex flex-col items-center justify-center text-center px-6">
      <span className="text-[11px] font-mono font-medium uppercase tracking-[0.26em] pl-[0.26em] text-[color-mix(in_srgb,var(--text-muted)_70%,var(--text-primary))] mb-3 select-none">
        Still here?
      </span>
      <h2 className="text-[1.625rem] sm:text-3xl md:text-[2.125rem] font-semibold font-heading text-[var(--text-heading)] tracking-[-0.02em] leading-[1.18] max-w-2xl mb-7 text-balance">
        <span className="sm:whitespace-nowrap">
          Let&apos;s build something{' '}
          <span className="contact-cta-accent bg-gradient-to-r from-[var(--accent)] via-[var(--accent-hover)] to-[var(--accent-secondary)] bg-clip-text">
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
          className="contact-cta-arrow inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[2px] group-focus-visible:translate-x-[2px] motion-reduce:transition-none motion-reduce:transform-none"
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
