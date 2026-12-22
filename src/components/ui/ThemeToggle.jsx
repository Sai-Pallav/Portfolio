import { AnimatePresence, motion } from 'framer-motion'
import { FAB_SIZE } from './theme/themePickerConfig'
import { useThemePicker } from './theme/hooks/useThemePicker'
import ThemePickerLabel from './theme/ThemePickerLabel'
import ThemeSwatch from './theme/ThemeSwatch'

export default function ThemeToggle({ showPicker, setShowPicker }) {
  const {
    themes, activeIndex, currentTheme, hovered, setHovered, slots, fullyOpen, animation,
    tabIndex, focusIndex, setFocusIndex, handleGroupBlur, select, fabRef, toggle, pickerProps,
  } = useThemePicker(showPicker, setShowPicker)

  return (
    <div
      {...pickerProps}
      className="fixed bottom-8 right-8 z-[999] flex items-center justify-center"
      style={{ width: FAB_SIZE, height: FAB_SIZE }}
    >
      <motion.button
        ref={fabRef}
        type="button"
        aria-expanded={showPicker}
        aria-controls="theme-picker-panel"
        onClick={toggle}
        {...animation.fab}
        animate={{
          borderColor: showPicker ? currentTheme.preview : 'rgba(255, 255, 255, 0.1)',
          boxShadow: showPicker
            ? `0 12px 40px rgba(0,0,0,0.8), 0 0 20px ${currentTheme.preview}40`
            : `0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1)`
        }}
        className="rounded-full bg-surface/80 focus-visible:outline-hidden focus-visible:ring-2! focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-surface backdrop-blur-md border flex items-center justify-center group text-xl cursor-pointer relative overflow-hidden z-10"
        style={{ width: FAB_SIZE, height: FAB_SIZE }}
        aria-label="Change color theme"
      >
        {/* Micro-highlight hover shine reflection */}
        <div className="absolute inset-0 rounded-full bg-gradient-to-r from-transparent via-white/[0.08] to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out pointer-events-none" />

        <motion.div
          {...animation.icon(showPicker)}
          className="relative w-5 h-5 flex items-center justify-center text-[var(--text-heading)] group-hover:text-accent transition-colors"
          style={{ color: showPicker ? currentTheme.preview : undefined }}
        >
          <svg
            aria-hidden="true"
            className="w-5 h-5 fill-none stroke-current"
            viewBox="0 0 24 24"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" />
            <path d="M12 2V22" />
            <path d="M12 12H22" />
            <path d="M12 12V22" />
            <path d="M20.66 17C20.66 17 17.5 15.5 15 15.5" />
            <path d="M12 12L4.92999 4.92999" />
          </svg>
        </motion.div>
      </motion.button>

      <AnimatePresence>
        {showPicker && <ThemePickerLabel theme={hovered ?? currentTheme} animation={animation} />}
      </AnimatePresence>

      <div
        id="theme-picker-panel"
        role="radiogroup"
        aria-label="Color theme"
        className="contents"
        inert={!showPicker}
        onBlur={handleGroupBlur}
      >
        <AnimatePresence>
          {showPicker && themes.map((theme, index) => (
            <ThemeSwatch
              key={theme.key}
              theme={theme}
              index={index}
              active={activeIndex === index}
              slot={slots[index]}
              fullyOpen={fullyOpen}
              animation={animation}
              roving={tabIndex === index}
              shouldFocus={focusIndex !== null && tabIndex === index}
              fabRef={fabRef}
              onFocus={setFocusIndex}
              onHover={setHovered}
              onSelect={select}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
