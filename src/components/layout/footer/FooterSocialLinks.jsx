import { memo } from 'react'
import SocialIcon from '@/components/ui/SocialIcon'
import { FOOTER_LINKS } from './footerLinks'

const variants = {
  pill: {
    label: 'Globe ring social and professional profiles',
    nav: 'footer-links-grid flex flex-wrap md:flex-nowrap items-center justify-center gap-2.5 md:gap-2 lg:gap-3.5 w-full mx-auto',
    link: 'footer-link-card group relative overflow-hidden inline-flex items-center justify-center gap-2 h-[42px] px-3.5 md:px-3 lg:px-4 rounded-xl backdrop-blur-md text-[var(--text-secondary)] hover:text-[var(--text-heading)] focus-visible:text-[var(--text-heading)] transition-[color,border-color,box-shadow,transform,opacity] duration-200 ease-out cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] select-none',
    icon: 'relative z-10 w-3.5 h-3.5 text-white/55 group-hover:text-[var(--accent)] group-focus-visible:text-[var(--accent)] transition-[color,transform] duration-200 ease-out group-hover:scale-110 shrink-0',
    text: 'relative z-10 text-xs font-medium tracking-wide whitespace-nowrap transition-colors duration-200',
    topEdge: 'pointer-events-none absolute top-0 inset-x-3 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-30 transition-opacity duration-200 group-hover:opacity-85 group-focus-visible:opacity-85',
    bottomEdge: 'pointer-events-none absolute bottom-0 inset-x-4 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-45 group-focus-visible:opacity-45',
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
              {isPill && <span aria-hidden="true" className={styles.topEdge} />}
              <SocialIcon
                platform={link.platform}
                className={copied ? 'relative z-10 w-3.5 h-3.5 text-[var(--accent)] shrink-0' : styles.icon}
                aria-hidden="true"
              />
              <span className={copied ? `${styles.text} text-[var(--accent)]` : styles.text}>
                {label}
              </span>
              {isPill && <span aria-hidden="true" className={styles.bottomEdge} />}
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
