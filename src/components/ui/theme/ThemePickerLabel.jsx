import { motion } from 'framer-motion'

export default function ThemePickerLabel({ theme, animation }) {
  return (
    <motion.div
      {...animation.label}
      aria-hidden="true"
      className="absolute bottom-36 right-0 whitespace-nowrap px-3.5 py-2 rounded-full bg-surface/90 backdrop-blur-md border border-white/10 text-xs font-semibold text-[var(--text-heading)] shadow-[0_8px_32px_rgba(0,0,0,0.5)] pointer-events-none select-none flex items-center gap-2 z-20"
    >
      <span
        className="w-2.5 h-2.5 rounded-full transition-all duration-300"
        style={{ background: theme.preview, boxShadow: `0 0 10px ${theme.preview}` }}
      />
      <span>{theme.label}</span>
    </motion.div>
  )
}
