import FooterCTA from './footer/FooterCTA'
import FooterSocialLinks from './footer/FooterSocialLinks'
import { useFooterActions } from './footer/hooks/useFooterActions'

// Same column as the Contact hero, so the text, divider and cards share their edges.
const COLUMN = 'mx-auto w-full max-w-7xl px-6 md:px-12'

export default function Footer({ clipboard }) {
  const { handleStartConversation } = useFooterActions()

  return (
    <footer className="w-full relative z-20">
      <div
        aria-hidden="true"
        className="contact-lower-vignette pointer-events-none absolute inset-0 z-0"
      />
      <div data-contact-cta className="relative z-10 pb-8 md:pb-0">
        <FooterCTA onStartConversation={handleStartConversation} />
        <div aria-hidden="true" className={`${COLUMN} mt-11 md:mt-12 lg:mt-[3.5rem] mb-12 md:mb-16`}>
          <div className="h-px w-full bg-gradient-to-r from-transparent via-[color-mix(in_srgb,var(--contact-stage-accent)_20%,transparent)] to-transparent" />
        </div>
        <div className={COLUMN}>
          <FooterSocialLinks
            variant="pill"
            copiedId={clipboard.copiedId}
            copyText={clipboard.copyText}
          />
        </div>
      </div>
    </footer>
  )
}
