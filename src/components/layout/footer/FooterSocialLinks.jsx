import { memo } from 'react'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import SocialIcon from '@/components/ui/SocialIcon'
import { CONTACT_CARD_LINKS, FOOTER_LINKS } from './footerLinks'

const variants = {
  pill: {
    label: 'Contact and professional profiles',
    nav: 'grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6',
    link: 'contact-mini-card group relative flex h-full min-h-[104px] min-w-0 flex-col justify-center gap-3.5 rounded-2xl px-7 py-6 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] active:translate-y-0 motion-reduce:transition-none motion-reduce:transform-none',
    icon: 'w-5 h-5 shrink-0 text-[color-mix(in_srgb,var(--accent)_88%,transparent)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[var(--accent)] group-focus-visible:text-[var(--accent)] motion-reduce:transition-none',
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
  const links = isPill ? CONTACT_CARD_LINKS : FOOTER_LINKS

  return (
    <>
      <nav aria-label={styles.label} className={styles.nav}>
        {links.map(link => {
          const copyEmail = isPill && link.specialAction === 'email' && Boolean(link.hasEmail)
          const copied = copyEmail && copiedKey === link.key
          const label = copied ? 'Copied' : link.label
          const accessibleLabel = copied ? `${label} ${link.accessibleLabel}` : link.accessibleLabel

          if (!isPill) {
            return (
              <a
                key={link.key}
                href={link.href}
                target={link.isExternal ? '_blank' : undefined}
                rel={link.isExternal ? 'noopener noreferrer' : undefined}
                aria-label={undefined}
                className={styles.link}
              >
                <SocialIcon platform={link.platform} className={styles.icon} aria-hidden="true" />
                <span>{label}</span>
              </a>
            )
          }

          return (
            <a
              key={link.key}
              href={link.href}
              target={link.isExternal ? '_blank' : undefined}
              rel={link.isExternal ? 'noopener noreferrer' : undefined}
              onClick={copyEmail ? event => { event.preventDefault(); onEmailClick?.() } : undefined}
              aria-label={accessibleLabel}
              className={styles.link}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <SocialIcon
                    platform={link.platform}
                    className={`${styles.icon} ${copied ? '!text-[var(--accent)]' : ''}`}
                    aria-hidden="true"
                  />
                  <span className={`truncate text-[14px] font-medium leading-none transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${copied ? 'text-[var(--accent)]' : 'text-[color-mix(in_srgb,var(--text-primary)_65%,transparent)] group-hover:text-[color-mix(in_srgb,var(--text-primary)_85%,transparent)]'}`}>
                    {label}
                  </span>
                </div>

                {copyEmail ? (
                  <span
                    aria-hidden="true"
                    className={`inline-flex shrink-0 items-center justify-center transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${copied ? 'text-[var(--accent)]' : 'text-[color-mix(in_srgb,var(--text-primary)_45%,transparent)] group-hover:text-[var(--accent)] group-focus-visible:text-[var(--accent)]'}`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5" strokeWidth={2} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  </span>
                ) : (
                  <ArrowUpRight
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="w-3.5 h-3.5 shrink-0 text-[color-mix(in_srgb,var(--text-primary)_45%,transparent)] transition-[transform,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[2px] group-hover:-translate-y-[2px] group-hover:text-[var(--accent)] group-focus-visible:translate-x-[2px] group-focus-visible:-translate-y-[2px] group-focus-visible:text-[var(--accent)] motion-reduce:transition-none motion-reduce:transform-none"
                  />
                )}
              </div>

              <p
                title={link.detail}
                className="overflow-hidden text-ellipsis whitespace-nowrap text-[16px] font-medium leading-snug tracking-[-0.01em] text-[color-mix(in_srgb,var(--text-primary)_92%,transparent)]"
              >
                {link.detail}
              </p>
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
