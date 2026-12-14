import FooterCTA from './footer/FooterCTA'
import FooterSocialLinks from './footer/FooterSocialLinks'
import { useFooterActions } from './footer/hooks/useFooterActions'

export default function Footer() {
  const { copiedKey, copyAnnouncement, handleEmailClick, handleStartConversation } = useFooterActions()

  return (
    <footer className="w-full bg-gradient-to-b from-transparent via-[var(--bg-surface)]/80 to-[var(--bg)] relative z-20 border-t border-white/[0.04]">
      <div className="max-w-6xl mx-auto w-full pt-10 sm:pt-12 pb-2 px-6 flex justify-center items-center">
        <FooterSocialLinks
          variant="pill"
          copiedKey={copiedKey}
          copyAnnouncement={copyAnnouncement}
          onEmailClick={handleEmailClick}
        />
      </div>
      <FooterCTA onStartConversation={handleStartConversation} />
    </footer>
  )
}
