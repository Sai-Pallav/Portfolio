import { motion, useInView, useReducedMotion } from 'framer-motion'
import { useRef, useState, memo } from 'react'
import { experience } from '@/data/experience'
import CareerCore from './experience/CareerCore'
import OrbitRing from './experience/OrbitRing'
import ExperienceNode from './experience/ExperienceNode'
import ExperienceDetails from './experience/ExperienceDetails'
import ExperienceCard from './experience/ExperienceCard'
import EnergyBeam from './experience/EnergyBeam'
import './experience/experience.css'
import {
  ORBIT_DURATION_SECONDS,
  ORBIT_RADII,
  ORBIT_DURATIONS,
  NODE_ANGLES,
  WARMUP_NODE_ANGLE,
  WARMUP_NODE_STATES,
  WARMUP_OPACITY,
  WARMUP_ORBIT_POINT,
  containerVariants,
  itemVariants,
  orbitSystemVariants,
  coreVariants,
  ringVariants,
} from './experience/experienceConfig'
import { useIsMobile } from './experience/hooks/useIsMobile'
import { useExperienceSelection } from './experience/hooks/useExperienceSelection'
import { useExperienceWarmup } from './experience/hooks/useExperienceWarmup'
import { useOrbitSync } from './experience/hooks/useOrbitSync'

/** A theme colour at the theme's glow strength, so bright accents do not light up the page. @param {string} token */
const glow = (token) => `color-mix(in srgb, var(${token}) calc(var(--ambient-intensity) * 100%), transparent)`

function Experience() {
  const sectionRef = useRef(null)
  const orbitContainerRef = useRef(null)
  const hasEntered = useInView(sectionRef, { once: true, margin: '80px 0px' })
  const isViewportActive = useInView(sectionRef, { margin: '80px 0px' })
  const isMobile = useIsMobile()
  const prefersReducedMotion = Boolean(useReducedMotion())
  const isRevealed = hasEntered || prefersReducedMotion
  const {
    selectedNodeIndex,
    detailsPosition,
    beamCoords,
    detailsRef,
    nodeRefCallbacks,
    handleNodeSelect,
  } = useExperienceSelection(experience.length, orbitContainerRef, isMobile)

  // Use only manually selected node (not scroll-based)
  const currentNodeIndex = selectedNodeIndex

  // Retain last active index while closing so content stays visible during the 0.2s exit
  const [displayedIndex, setDisplayedIndex] = useState(0)
  if (currentNodeIndex !== -1 && currentNodeIndex !== displayedIndex) {
    setDisplayedIndex(currentNodeIndex)
  }

  const isOrbitPaused = !isViewportActive || currentNodeIndex !== -1 || prefersReducedMotion
  const shouldAnimateCtaArrow = isViewportActive && !prefersReducedMotion
  useOrbitSync(orbitContainerRef, isOrbitPaused, !isMobile)
  const warmup = useExperienceWarmup({
    enabled: isViewportActive && !isMobile,
    isSelected: currentNodeIndex !== -1,
    targetRef: orbitContainerRef,
  })
  const warmupNode = warmup.stage === 'node' ? WARMUP_NODE_STATES[warmup.step - 1] : null

  return (
    <section
      id="experience"
      ref={sectionRef}
      className="relative min-h-screen lg:min-h-[120vh] py-16 md:py-20 px-4 sm:px-6 overflow-hidden"
      aria-label="Career Orbit Experience"
    >
      {/* Premium Animated Background */}
      <div
        className="absolute inset-0 -z-10 pointer-events-none overflow-hidden"
        style={{ contain: 'layout paint' }}
        aria-hidden="true"
      >
        {/* Deep gradient base */}
        <div className="absolute inset-0 bg-gradient-to-br from-surface/50 via-bg to-surface/50" />

        {/* Animated gradient orbs */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
          animate={isRevealed ? { opacity: 0.25, scale: 1 } : { opacity: 0, scale: 0.8 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 1.5, ease: 'easeOut' }}
          className="absolute -top-32 -right-32 w-[600px] h-[600px] rounded-full blur-[120px]"
          style={{
            background: `radial-gradient(circle, ${glow('--accent')} 0%, ${glow('--accent-hover')} 50%, transparent 70%)`,
          }}
        />
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
          animate={isRevealed ? { opacity: 0.2, scale: 1 } : { opacity: 0, scale: 0.8 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 1.5, ease: 'easeOut', delay: 0.2 }}
          className="absolute bottom-0 left-1/3 w-[500px] h-[500px] rounded-full blur-[100px]"
          style={{
            background: `radial-gradient(circle, ${glow('--accent-hover')} 0%, ${glow('--accent')} 50%, transparent 70%)`,
          }}
        />

        {/* Animated mesh pattern */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={isRevealed ? { opacity: 0.03 } : { opacity: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 1 }}
          className="absolute inset-0"
          style={{
            backgroundImage: `
              radial-gradient(circle at 25% 25%, var(--accent) 1px, transparent 1px),
              radial-gradient(circle at 75% 75%, var(--accent-hover) 1px, transparent 1px)
            `,
            backgroundSize: '60px 60px',
          }}
        />
      </div>

      <div className="max-w-7xl mx-auto w-full relative z-10">
        <motion.div
          variants={containerVariants}
          initial={prefersReducedMotion ? false : 'hidden'}
          animate={isRevealed ? 'visible' : 'hidden'}
        >
          {/* Premium Header */}
          <motion.div variants={itemVariants} className="text-center mb-8 md:mb-12">
            <motion.h2
              variants={itemVariants}
              className="font-heading text-5xl md:text-6xl lg:text-7xl font-bold mb-6 tracking-tight"
            >
              <span className="bg-gradient-to-r from-primary via-accent to-accent-hover bg-clip-text text-transparent">
                Professional
              </span>
              <br />
              <span className="bg-gradient-to-r from-accent-hover via-accent to-primary bg-clip-text text-transparent">
                Experience
              </span>
            </motion.h2>

            <motion.p
              variants={itemVariants}
              className="text-secondary text-xl md:text-2xl leading-relaxed max-w-2xl mx-auto"
            >
              An interconnected evolution of impactful contributions
            </motion.p>
          </motion.div>

          {/* Orbit System */}
          {isMobile ? (
            // Mobile: Vertical stacked detailed cards
            <motion.div variants={itemVariants} className="flex flex-col gap-6 px-4">
              {experience.map((exp, i) => (
                <motion.div
                  key={exp.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.5, delay: i * 0.1 }}
                  viewport={{ once: true }}
                >
                  <ExperienceCard exp={exp} index={i} total={experience.length} />
                </motion.div>
              ))}
            </motion.div>
          ) : (
            // Desktop: Immersive orbit system with entrance animations
            <motion.div
              initial={prefersReducedMotion ? false : 'hidden'}
              animate={isRevealed ? 'visible' : 'hidden'}
              variants={orbitSystemVariants}
              className="relative w-full h-[85vh] lg:h-[100vh] flex items-center justify-center overflow-visible"
              style={{ contain: 'layout style' }}
            >
              {/* Centered Orbit Wrapper with aspect-square to guarantee perfect circular orbits */}
              <div
                ref={orbitContainerRef}
                data-orbit-paused={isOrbitPaused ? 'true' : 'false'}
                className="relative w-full max-w-[min(75vh,720px)] aspect-square flex items-center justify-center"
                style={{ '--orbit-duration': `${ORBIT_DURATION_SECONDS}s` }}
              >
                {/* Central Core with entrance animation */}
                <motion.div
                  variants={coreVariants}
                  className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none"
                >
                  <CareerCore isActive={currentNodeIndex !== -1} isViewportActive={isViewportActive} />
                </motion.div>

                {/* Orbit Rings with staggered entrance */}
                {ORBIT_RADII.map((radius, i) => (
                  <motion.div
                    key={i}
                    variants={ringVariants}
                    custom={i}
                    className="absolute inset-0 z-10 flex items-center justify-center"
                  >
                    <OrbitRing
                      radius={radius}
                      duration={ORBIT_DURATIONS[i]}
                      isActive={currentNodeIndex === i}
                      hasActiveSelection={currentNodeIndex !== -1}
                      isViewportActive={isViewportActive}
                      direction="clockwise"
                    />
                  </motion.div>
                ))}

                {/* Rotating Parent Container */}
                <div
                  className="orbit-rotating-parent z-30"
                  style={prefersReducedMotion ? { animation: 'none' } : undefined}
                >
                  {/* Experience Nodes with CSS-based orbit rotation */}
                  {experience.map((exp, i) => {
                    const staticAngle = NODE_ANGLES[i];
                    return (
                      <div
                        key={exp.id}
                        className={`orbit-wrapper-${i}`}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          transform: `rotate(${staticAngle}deg)`,
                          transformOrigin: 'center',
                          zIndex: currentNodeIndex === i ? 40 : 30,
                          pointerEvents: 'none'
                        }}
                      >
                        <div
                          className={`orbit-node-${i}`}
                          style={{
                            position: 'absolute',
                            top: '50%',
                            left: '93.75%', /* 350px radius on 800px box */
                            transform: `translate(-50%, -50%) rotate(${-staticAngle}deg)`,
                            transformOrigin: 'center',
                            pointerEvents: currentNodeIndex !== -1 && currentNodeIndex !== i ? 'none' : 'auto'
                          }}
                        >
                          <div
                            className="orbit-node-counter"
                            style={{
                              transformOrigin: 'center',
                              ...(prefersReducedMotion ? { animation: 'none' } : {}),
                            }}
                          >
                            <ExperienceNode
                              exp={exp}
                              index={i}
                              isActive={currentNodeIndex === i}
                              isDimmed={currentNodeIndex !== -1 && currentNodeIndex !== i}
                              onSelect={handleNodeSelect}
                              nodeRef={nodeRefCallbacks[i]}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Energy Beam - rendered globally in unrotated container coordinate space */}
                {selectedNodeIndex !== -1 && beamCoords && (
                  <EnergyBeam
                    key={selectedNodeIndex}
                    startX={beamCoords.startX}
                    startY={beamCoords.startY}
                    endX={beamCoords.endX}
                    endY={beamCoords.endY}
                    width={beamCoords.width}
                    height={beamCoords.height}
                    isViewportActive={isViewportActive}
                  />
                )}

                {/* GPU warm-up: the real beam, near-transparent, so the first click compiles no beam shaders */}
                {warmup.stage === 'beam' && (
                  <div
                    className="absolute inset-0 z-20 pointer-events-none"
                    style={{ opacity: WARMUP_OPACITY }}
                    aria-hidden="true"
                    data-experience-warmup="beam"
                  >
                    <EnergyBeam
                      startX={warmup.orbitSize * 0.5}
                      startY={warmup.orbitSize * 0.5}
                      endX={warmup.orbitSize * WARMUP_ORBIT_POINT.x}
                      endY={warmup.orbitSize * WARMUP_ORBIT_POINT.y}
                      width={warmup.orbitSize}
                      height={warmup.orbitSize}
                      isViewportActive={isViewportActive}
                      isWarmup
                      warmupStep={warmup.step}
                    />
                  </div>
                )}

                {warmup.stage === 'ring' && (
                  <div
                    className="absolute inset-0 z-10 pointer-events-none"
                    style={{ opacity: WARMUP_OPACITY }}
                    aria-hidden="true"
                    data-experience-warmup="ring"
                  >
                    <OrbitRing radius={ORBIT_RADII[0]} duration={ORBIT_DURATIONS[0]} isActive isWarmup />
                  </div>
                )}

                {/* A separate inert node, so the live ones keep orbiting untouched */}
                {warmupNode && (
                  <div
                    className="absolute z-30 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{
                      left: `${WARMUP_ORBIT_POINT.x * 100}%`,
                      top: `${WARMUP_ORBIT_POINT.y * 100}%`,
                      rotate: `${WARMUP_NODE_ANGLE}deg`,
                      opacity: WARMUP_OPACITY,
                    }}
                    aria-hidden="true"
                    inert
                    data-experience-warmup="node"
                  >
                    {/* Remounted per look, so the card's colour transition never plays */}
                    <ExperienceNode
                      key={warmupNode.isActive ? 'active' : 'dimmed'}
                      exp={experience[0]}
                      index={0}
                      isActive={warmupNode.isActive}
                      isDimmed={!warmupNode.isActive}
                      isWarmup
                      warmupScale={warmupNode.scale}
                      warmupGlowOpacity={warmupNode.glowOpacity}
                    />
                  </div>
                )}
              </div>

              {/* Details Panel (pre-mounted shell, CSS-composited transitions) */}
              <ExperienceDetails
                ref={detailsRef}
                exp={experience[displayedIndex]}
                position={detailsPosition}
                isOpen={currentNodeIndex !== -1}
                isWarmingPanel={warmup.stage === 'panel'}
                warmupStep={warmup.stage === 'panel' ? warmup.step : 0}
              />
            </motion.div>
          )}

          {/* Premium CTA */}
          <motion.div variants={itemVariants} className="text-center mt-20 md:mt-24">
            <motion.a
              href="#contact"
              whileHover={prefersReducedMotion ? undefined : { scale: 1.05, y: -4 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              className="inline-flex items-center gap-4 px-10 py-5 bg-gradient-to-r from-accent to-accent-hover text-accent-contrast font-bold text-lg rounded-2xl shadow-2xl shadow-accent/30 transition-[box-shadow,transform] duration-300 hover:shadow-accent/50 group relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 motion-reduce:transition-none" />
              <span className="relative z-10">Let's Connect</span>
              <motion.span
                animate={shouldAnimateCtaArrow ? { x: [0, 5, 0] } : { x: 0 }}
                transition={shouldAnimateCtaArrow ? { duration: 1.5, repeat: Infinity } : { duration: 0 }}
                className="relative z-10"
              >
                →
              </motion.span>
            </motion.a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

export default memo(Experience)
