import { memo } from 'react'
import FooterSocialLinks from './FooterSocialLinks'

const FooterIdentity = memo(function FooterIdentity() {
  const currentYear = new Date().getFullYear()

  return (
    <>
      <div className="max-w-6xl mx-auto w-full px-6">
        <div className="h-px bg-white/[0.05]" />
      </div>

      <div className="max-w-6xl mx-auto w-full py-8 px-6 flex flex-col md:flex-row justify-between items-center gap-6 text-center md:text-left">
        <div className="font-mono text-xs font-bold tracking-widest text-[var(--text-heading)] uppercase select-none">
          SAIPALLAV.CORE
        </div>

        <div className="font-mono text-[11px] tracking-wider uppercase text-[var(--text-muted)]">
          Built with:{' '}
          <span className="text-[var(--text-secondary)]/80">
            React • Vite • Three.js • Framer Motion
          </span>
        </div>

        <FooterSocialLinks variant="compact" />
      </div>

      <div className="max-w-6xl mx-auto w-full px-6">
        <div className="h-px bg-white/[0.03]" />
      </div>

      <div className="max-w-6xl mx-auto w-full py-6 px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div className="font-mono text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
          Designed and developed with precision by Sai Pallav.
        </div>
        <div className="font-mono text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
          © {currentYear} Sai Pallav. Crafted with precision.
        </div>
      </div>
    </>
  )
})

export default FooterIdentity
