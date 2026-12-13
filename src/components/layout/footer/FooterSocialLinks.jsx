import { memo } from 'react'
import SocialIcon from '@/components/ui/SocialIcon'
import { FOOTER_LINKS } from './footerLinks'

const variants = {
  pill: {
    label: 'Globe ring social and professional profiles',
    nav: 'flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5',
    link: 'group relative inline-flex items-center gap-2.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-full bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-raised)]/90 border border-white/[0.08] hover:border-[var(--accent)]/60 text-[var(--text-secondary)] hover:text-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(0,0,0,0.5),0_0_16px_var(--accent-glow)] active:translate-y-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] select-none',
    icon: 'w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 shrink-0',
    text: 'font-mono text-xs font-medium tracking-wider uppercase transition-colors duration-200',
  },
  compact: {
    label: 'Social and professional links',
    nav: 'flex flex-wrap justify-center md:justify-end items-center gap-x-5 gap-y-2.5 font-mono text-[11px] tracking-wider uppercase text-[var(--text-secondary)]',
    link: 'group inline-flex items-center gap-1.5 py-1 px-2 -mx-1 rounded-md hover:text-[var(--text-primary)] hover:bg-white/[0.04] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:rounded',
    icon: 'w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 shrink-0',
  },
}

const FooterSocialLinks = memo(function FooterSocialLinks({
  variant, copiedKey, copyAnnouncement, onEmailClick,
}) {
  const styles = variants[variant]
  const isPill = variant === 'pill'

  return (
    <>
      <nav aria-label={styles.label} className={styles.nav}>
        {FOOTER_LINKS.map(link => {
          const copyEmail = isPill && link.specialAction === 'email'
          const copied = copyEmail && copiedKey === link.key
          const label = copied ? 'Copied!' : link.label
          const accessibleLabel = copied ? `${label} ${link.accessibleLabel}` : link.accessibleLabel

          return (
            <a
              key={link.key}
              href={link.href}
              target={link.isExternal ? '_blank' : undefined}
              rel={link.isExternal ? 'noopener noreferrer' : undefined}
              onClick={copyEmail ? onEmailClick : undefined}
              aria-label={isPill ? accessibleLabel : undefined}
              className={styles.link}
            >
              <SocialIcon platform={link.platform} className={styles.icon} aria-hidden="true" />
              <span className={styles.text}>{label}</span>
            </a>
          )
        })}
      </nav>
      {isPill && (
        <span className="sr-only" role="status" aria-live="polite">{copyAnnouncement}</span>
      )}
    </>
  )
})

export default FooterSocialLinks
