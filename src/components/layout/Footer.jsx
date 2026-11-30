import { useState, useCallback } from 'react'
import { personal } from '@/data/personal'
import SocialIcon from '@/components/ui/SocialIcon'

const GLOBE_RING_LINKS = [
  {
    key: 'github',
    label: 'GitHub',
    platform: 'github',
    href: personal.socials.github,
    isExternal: true,
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    platform: 'linkedin',
    href: personal.socials.linkedin,
    isExternal: true,
  },
  {
    key: 'leetcode',
    label: 'LeetCode',
    platform: 'leetcode',
    href: personal.socials.leetcode,
    isExternal: true,
  },
  {
    key: 'instagram',
    label: 'Instagram',
    platform: 'instagram',
    href: personal.socials.instagram,
    isExternal: true,
  },
  {
    key: 'email',
    label: 'Email',
    platform: 'email',
    href: `mailto:${personal.email}`,
    isSpecial: 'email',
  },
  {
    key: 'resume',
    label: 'Resume',
    platform: 'resume',
    href: personal.resume,
    isExternal: true,
  },
]

function Footer() {
  const currentYear = new Date().getFullYear()
  const [copiedKey, setCopiedKey] = useState(null)

  const handleEmailClick = useCallback((e) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(personal.email)
      setCopiedKey('email')
      setTimeout(() => setCopiedKey(null), 2000)
    }
  }, [])

  const handleStartConversation = useCallback(() => {
    const contactSection = document.getElementById('contact')
    if (contactSection) {
      contactSection.scrollIntoView({ behavior: 'smooth' })
      // Focus on the name input field after the scroll animation
      setTimeout(() => {
        const nameInput = document.getElementById('name')
        if (nameInput) nameInput.focus()
      }, 800)
    }
  }, [])

  return (
    <footer className="w-full bg-gradient-to-b from-transparent via-[var(--bg-surface)]/80 to-[var(--bg)] relative z-20 border-t border-white/[0.04]">
      {/* ── Social Cluster: Orbited Icons from Globe Ring (Placed at top of footer right after the border) ── */}
      <div className="max-w-6xl mx-auto w-full pt-8 sm:pt-10 pb-2 px-6 flex justify-center items-center">
        <nav
          aria-label="Globe ring social and professional profiles"
          className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5"
        >
          {GLOBE_RING_LINKS.map((link) => {
            const isEmailCopied = link.isSpecial === 'email' && copiedKey === 'email'

            return (
              <a
                key={link.key}
                href={link.href}
                target={link.isExternal ? '_blank' : undefined}
                rel={link.isExternal ? 'noopener noreferrer' : undefined}
                onClick={link.isSpecial === 'email' ? handleEmailClick : undefined}
                aria-label={`Open ${link.label} profile`}
                className="group relative inline-flex items-center gap-2.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-full bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-raised)]/90 border border-white/[0.08] hover:border-[var(--accent)]/60 text-[var(--text-secondary)] hover:text-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(0,0,0,0.5),0_0_16px_var(--accent-glow)] active:translate-y-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]/60 select-none"
              >
                <SocialIcon
                  platform={link.platform}
                  className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 shrink-0"
                />
                <span className="font-mono text-xs font-medium tracking-wider uppercase transition-colors duration-200">
                  {isEmailCopied ? 'Copied!' : link.label}
                </span>
              </a>
            )
          })}
        </nav>
      </div>

      {/* Top CTA Block: Controlled vertical rhythm with zero dead space */}
      <div className="max-w-6xl mx-auto w-full pt-8 pb-12 md:pt-10 md:pb-14 flex flex-col items-center justify-center text-center px-6">
        <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-[var(--text-muted)] mb-2.5 select-none">
          Still here?
        </span>
        <h2 className="text-2xl sm:text-3xl md:text-[32px] font-semibold font-heading text-[var(--text-heading)] tracking-tight leading-snug max-w-lg mb-6">
          Let's build something meaningful together.
        </h2>
        <button
          onClick={handleStartConversation}
          className="group inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.025] px-6 py-2.5 sm:py-3 text-xs font-semibold text-[var(--text-primary)] transform-gpu transition-[transform,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform hover:bg-white/[0.05] hover:border-white/[0.16] hover:shadow-[0_6px_20px_rgba(0,0,0,0.6)] hover:-translate-y-[1.5px] active:translate-y-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
        >
          <span>Start a Conversation</span>
          <span className="text-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">
            →
          </span>
        </button>
      </div>

      {/* Primary Structural Divider */}
      <div className="max-w-6xl mx-auto w-full px-6">
        <div className="h-px bg-white/[0.05]" />
      </div>

      {/* Main Footer Identity Row */}
      <div className="max-w-6xl mx-auto w-full py-8 px-6 flex flex-col md:flex-row justify-between items-center gap-6 text-center md:text-left">
        {/* Left: Brand Identity */}
        <div className="font-mono text-xs font-bold tracking-widest text-[var(--text-heading)] uppercase select-none">
          SAIPALLAV.CORE
        </div>

        {/* Center: Engineering Stack Metadata */}
        <div className="font-mono text-[11px] tracking-wider uppercase text-[var(--text-muted)]">
          Built with:{' '}
          <span className="text-[var(--text-secondary)]/80">
            React • Vite • Three.js • Framer Motion
          </span>
        </div>

        {/* Right: Navigation Cluster */}
        <nav
          aria-label="Social and professional links"
          className="flex flex-wrap justify-center md:justify-end items-center gap-x-5 gap-y-2.5 font-mono text-[11px] tracking-wider uppercase text-[var(--text-secondary)]"
        >
          {GLOBE_RING_LINKS.map((link) => (
            <a
              key={link.key}
              href={link.href}
              target={link.isExternal ? '_blank' : undefined}
              rel={link.isExternal ? 'noopener noreferrer' : undefined}
              className="group inline-flex items-center gap-1.5 py-1 px-2 -mx-1 rounded-md hover:text-[var(--text-primary)] hover:bg-white/[0.04] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]/60 focus-visible:rounded"
            >
              <SocialIcon
                platform={link.platform}
                className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 shrink-0"
              />
              <span>{link.label}</span>
            </a>
          ))}
        </nav>
      </div>

      {/* Secondary Structural Divider */}
      <div className="max-w-6xl mx-auto w-full px-6">
        <div className="h-px bg-white/[0.03]" />
      </div>

      {/* Signature & Legal Alignment Row */}
      <div className="max-w-6xl mx-auto w-full py-6 px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div className="font-mono text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
          Designed and developed with precision by Sai Pallav.
        </div>
        <div className="font-mono text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
          © {currentYear} Sai Pallav. Crafted with precision.
        </div>
      </div>
    </footer>
  )
}

export default Footer
