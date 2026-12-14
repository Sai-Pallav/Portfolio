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
      <div data-contact-cta className="relative z-10 pb-24 lg:pb-14">
        <FooterCTA onStartConversation={handleStartConversation} />
        <div className="max-w-6xl mx-auto w-full mt-10 px-6 flex justify-center items-center">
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
