import FooterCTA from './footer/FooterCTA'
import FooterSocialLinks from './footer/FooterSocialLinks'
import { useFooterActions } from './footer/hooks/useFooterActions'

export default function Footer() {
  const { copiedKey, copyAnnouncement, handleEmailClick, handleStartConversation } = useFooterActions()

  return (
    <footer className="w-full relative z-20">
      <div
        aria-hidden="true"
        className="contact-lower-vignette pointer-events-none absolute inset-0 z-0"
      />
      <div data-contact-cta className="relative z-10 pb-8 md:pb-0">
        <FooterCTA onStartConversation={handleStartConversation} />
        <div aria-hidden="true" className="mx-auto mt-11 md:mt-12 lg:mt-[3.5rem] mb-12 md:mb-16 w-full px-6 sm:px-10 md:px-16 lg:px-28">
          <div className="h-px w-full bg-gradient-to-r from-transparent via-[color-mix(in_srgb,var(--accent)_28%,transparent)] to-transparent" />
        </div>
        <div className="mx-auto w-full px-6 sm:px-10 md:px-16 lg:px-28">
          <FooterSocialLinks
            variant="pill"
            copiedKey={copiedKey}
            copyAnnouncement={copyAnnouncement}
            onEmailClick={handleEmailClick}
          />
        </div>
      </div>
    </footer>
  )
}
