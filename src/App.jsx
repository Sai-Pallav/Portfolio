import { useCallback, useState } from 'react'
import Footer from '@/components/layout/Footer'
import Navbar from '@/components/layout/Navbar'
import BackToTop from '@/components/ui/BackToTop'
import CustomCursor from '@/components/ui/CustomCursor'
import ThemeToggle from '@/components/ui/ThemeToggle'
import SmoothScroll from '@/components/layout/SmoothScroll'
import Hero from '@/components/sections/Hero'
import About from '@/components/sections/About'
import Skills from '@/components/sections/Skills'
import Projects from '@/components/sections/Projects'
import Experience from '@/components/sections/Experience'
import Contact from '@/components/sections/Contact'
import { useScrollTrigger } from '@/hooks/useScrollTrigger'
import { CONTACT_PREVIEW_SECTION_IDS, SECTION_IDS } from '@/data/navigation'
import { isContactPreviewMode, isModifiedClick } from '@/utils/navigation'

function focusMain(event) {
  if (!isModifiedClick(event)) {
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }
}

function App() {
  const isContactPreview = typeof window !== 'undefined' && isContactPreviewMode(window.location.search)
  const activeSection = useScrollTrigger(isContactPreview ? CONTACT_PREVIEW_SECTION_IDS : SECTION_IDS)
  const [overlay, setOverlay] = useState(null)
  const showThemePicker = overlay === 'theme'
  const setShowThemePicker = useCallback(open => {
    setOverlay(current => open ? 'theme' : current === 'theme' ? null : current)
  }, [])
  const setNavOpen = useCallback(open => {
    setOverlay(current => open ? 'nav' : current === 'nav' ? null : current)
  }, [])

  return (
    <div className="relative">
      <a
        href="#main-content"
        onClick={focusMain}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 bg-accent text-accent-contrast px-4 py-2 rounded-lg z-[9999] font-mono text-sm"
      >
        Skip to main content
      </a>

      <BackToTop isThemePickerOpen={showThemePicker} />
      <ThemeToggle showPicker={showThemePicker} setShowPicker={setShowThemePicker} />
      <CustomCursor />
      <header>
        <Navbar activeSection={activeSection} isOpen={overlay === 'nav'} onOpenChange={setNavOpen} />
      </header>

      <SmoothScroll>
        <main id="main-content" tabIndex={-1} className="relative focus:outline-none">
          {isContactPreview ? (
            <>
              <Contact />
              <Footer />
            </>
          ) : (
            <>
              <Hero />
              <About />
              <Skills />
              <Projects />
              <Experience />
              <Contact />
              <Footer />
            </>
          )}
        </main>
      </SmoothScroll>
    </div>
  )
}

export default App
