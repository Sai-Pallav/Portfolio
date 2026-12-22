import { memo } from 'react'

const BG_WRAPPER_STYLE = { contain: 'paint', transform: 'translateZ(0)' }
const TOP_GLOW_STYLE = {
  background: 'radial-gradient(circle, var(--accent-dim) 0%, transparent 70%)',
}
const BOTTOM_GLOW_STYLE = {
  background: 'radial-gradient(circle, var(--hover-color-skills) 0%, transparent 70%)',
}
const CENTER_GLOW_STYLE = {
  background: 'radial-gradient(ellipse at center, var(--hover-color-skills) 0%, transparent 60%)',
}

const SkillsBackground = memo(function SkillsBackground() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none"
      style={BG_WRAPPER_STYLE}
    >
      {/* Layer 1: Dark atmospheric foundation */}
      <div className="absolute inset-0 bg-[var(--bg)]" />

      {/* Layer 2: Subtle technical grid texture */}
      <div className="absolute inset-0 opacity-[0.4] skills-bg-grid" />

      {/* Layer 3: Large blurred gradient meshes */}
      <div
        className="absolute -top-[30%] left-[20%] w-[600px] h-[600px] blur-[80px]"
        style={TOP_GLOW_STYLE}
      />
      <div
        className="absolute -bottom-[20%] right-[10%] w-[500px] h-[500px] blur-[100px]"
        style={BOTTOM_GLOW_STYLE}
      />

      {/* Layer 4: Soft ambient center glow */}
      <div
        className="absolute top-[20%] left-[50%] -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] blur-[60px]"
        style={CENTER_GLOW_STYLE}
      />
    </div>
  )
})

export default SkillsBackground
