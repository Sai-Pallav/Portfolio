import { memo } from 'react'

/*
 * Tile edge (viewBox 160 x 160, front corner at bottom-left). The walls and
 * light are tucked under the top face at rest and uncovered as the face pops
 * up (see --tile-lift in skills.css).
 * A point at depth d below the face sits at (x - d, y + d) in tile space.
 */
const BLOCK_DEPTH = 16
const LIGHT_DEPTH = 15.6

const at = (x, y, d) => `${+(x - d).toFixed(2)} ${+(y + d).toFixed(2)}`

// One continuous wall around the front, so shading rolls smoothly over the corner.
const frontWall = (d0, d1) =>
  `${frontRail(d0)} L ${at(152.97, 152.97, d1)} A 24 24 0 0 1 ${at(136, 160, d1)} L ${at(24, 160, d1)} ` +
  `A 24 24 0 0 1 ${at(0, 136, d1)} L ${at(0, 24, d1)} A 24 24 0 0 1 ${at(7.03, 7.03, d1)} Z`

// Follows both front walls from the left side, around the corner, to the right.
const frontRail = (d) =>
  `M ${at(7.03, 7.03, d)} A 24 24 0 0 0 ${at(0, 24, d)} L ${at(0, 136, d)} A 24 24 0 0 0 ${at(24, 160, d)} ` +
  `L ${at(136, 160, d)} A 24 24 0 0 0 ${at(152.97, 152.97, d)}`

// Gradient axis: x + y grows steadily along the front edge at every depth.
const EDGE_AXIS = { gradientUnits: 'userSpaceOnUse', x1: 12, y1: 12, x2: 148, y2: 148 }

// Light eases out from the front corner to nothing at both sides.
const LIGHT_FALLOFF = [
  [2, 0], [12, 0.18], [26, 0.6], [40, 0.94], [50, 1], [60, 0.94], [74, 0.6], [88, 0.18], [98, 0],
]

// One fine line of light along the base, inside a glow that thins out softly.
const EDGE_LIGHTS = [
  { tone: 'glow', width: 13, opacity: 0.05 },
  { tone: 'glow', width: 8.5, opacity: 0.08 },
  { tone: 'glow', width: 5, opacity: 0.15 },
  { tone: 'glow', width: 2.6, opacity: 0.38 },
  { tone: 'line', width: 1.1, opacity: 1 },
]

/** Shared gradient definitions, rendered once per marquee. */
export const SkillTilePlinthDefs = memo(function SkillTilePlinthDefs() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="skills-marquee-mech-defs"
      focusable="false"
    >
      <defs>
        {/* All gradients run along the front edge: left side, front corner, right side */}
        <linearGradient id="skills-mech-wall" {...EDGE_AXIS}>
          <stop offset="0%" stopColor="#0e0e12" />
          <stop offset="30%" stopColor="#17171c" />
          <stop offset="44%" stopColor="#232329" />
          <stop offset="50%" stopColor="#292930" />
          <stop offset="57%" stopColor="#1c1c22" />
          <stop offset="70%" stopColor="#121216" />
          <stop offset="100%" stopColor="#0b0b0e" />
        </linearGradient>
        {['glow', 'line'].map((tone) => (
          <linearGradient key={tone} id={`skills-mech-${tone}`} className={`skills-mech-tone--${tone}`} {...EDGE_AXIS}>
            {LIGHT_FALLOFF.map(([offset, opacity]) => (
              <stop
                key={offset}
                offset={`${offset}%`}
                stopOpacity={opacity}
                className={offset === 50 ? 'skills-mech-tone-core' : undefined}
              />
            ))}
          </linearGradient>
        ))}
      </defs>
    </svg>
  )
})

/** Tile body with a line of light along its base. */
const SkillTilePlinth = memo(function SkillTilePlinth() {
  return (
    <div aria-hidden="true" className="skills-marquee-mech-wrap pointer-events-none">
      <svg
        viewBox="0 0 160 160"
        preserveAspectRatio="none"
        className="skills-marquee-mech-svg"
        focusable="false"
      >
        <g className="skills-mech-body">
          <path d={frontWall(0, BLOCK_DEPTH)} fill="url(#skills-mech-wall)" />
          {EDGE_LIGHTS.map(({ tone, width, opacity }) => (
            <path
              key={width}
              d={frontRail(LIGHT_DEPTH)}
              fill="none"
              stroke={`url(#skills-mech-${tone})`}
              strokeWidth={width}
              opacity={opacity}
            />
          ))}
        </g>
      </svg>
    </div>
  )
})

export default SkillTilePlinth
