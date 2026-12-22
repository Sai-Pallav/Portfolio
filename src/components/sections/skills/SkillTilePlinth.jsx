import { memo, useContext } from 'react'
import { TileStyleContext } from './tileStyles'

/*
 * Tile edge (viewBox 160 x 160, front corner at bottom-left). The walls and
 * lights are tucked under the top face at rest and uncovered as the face pops
 * up (see --tile-lift in skills.css). The active style comes from tileStyles.js.
 * A point at depth d below the face sits at (x - d, y + d) in tile space.
 */
const BLOCK_DEPTH = 16
const PLATE_DEPTH = 5
const BASE_TOP = 1.5
const BASE_BOTTOM = 4.5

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

const LIGHT_STROKES = {
  glow: 'url(#skills-mech-glow)',
  line: 'url(#skills-mech-line)',
  groove: '#040406',
}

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
          <stop offset="0%" stopColor="#101015" />
          <stop offset="32%" stopColor="#18181e" />
          <stop offset="47%" stopColor="#25252c" />
          <stop offset="62%" stopColor="#131318" />
          <stop offset="100%" stopColor="#0c0c10" />
        </linearGradient>
        <linearGradient id="skills-mech-bevel" {...EDGE_AXIS}>
          <stop offset="8%" stopColor="#fff" stopOpacity="0" />
          <stop offset="48%" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="88%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {['glow', 'line'].map((tone) => (
          <linearGradient key={tone} id={`skills-mech-${tone}`} className={`skills-mech-tone--${tone}`} {...EDGE_AXIS}>
            {LIGHT_FALLOFF.map(([offset, opacity]) => (
              <stop key={offset} offset={`${offset}%`} stopOpacity={opacity} />
            ))}
          </linearGradient>
        ))}
      </defs>
    </svg>
  )
})

function EdgeWall({ from, to }) {
  return (
    <>
      <path d={frontWall(from, to)} fill="url(#skills-mech-wall)" />
      <path d={frontRail(from + 0.4)} fill="none" stroke="url(#skills-mech-bevel)" strokeWidth="0.8" />
    </>
  )
}

function EdgeLights({ lights }) {
  return lights.map(({ tone, depth, width, opacity }, index) => (
    <path
      key={index}
      d={frontRail(depth)}
      fill="none"
      stroke={LIGHT_STROKES[tone]}
      strokeWidth={width}
      opacity={opacity}
    />
  ))
}

/** Tile body and edge light, drawn in the selected style. */
const SkillTilePlinth = memo(function SkillTilePlinth() {
  const { body, lights } = useContext(TileStyleContext)

  return (
    <div aria-hidden="true" className="skills-marquee-mech-wrap pointer-events-none">
      <svg
        viewBox="0 0 160 160"
        preserveAspectRatio="none"
        className="skills-marquee-mech-svg"
        focusable="false"
      >
        {body === 'plates' ? (
          <>
            {/* The base plate stays in place while the tile rises off it */}
            <g className="skills-mech-base">
              <EdgeWall from={BASE_TOP} to={BASE_BOTTOM} />
              <rect x={-BASE_TOP} y={BASE_TOP} width="160" height="160" rx="24" className="skills-mech-base-top" />
              <EdgeLights lights={lights} />
            </g>
            <g className="skills-mech-body skills-mech-body--plate">
              <EdgeWall from={0} to={PLATE_DEPTH} />
            </g>
          </>
        ) : (
          <g className="skills-mech-body">
            <EdgeWall from={0} to={BLOCK_DEPTH} />
            <EdgeLights lights={lights} />
          </g>
        )}
      </svg>
    </div>
  )
})

export default SkillTilePlinth
