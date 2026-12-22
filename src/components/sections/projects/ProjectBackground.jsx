import { memo } from "react";
import { motion, useTransform } from "framer-motion";
import { PROJECT_BACKGROUND } from "./projectsConfig.js";
import { useProjectBackground } from "./hooks/useProjectBackground.js";

/* ─────────────────────────────────────────────────────────────
   DOT GRID LAYER
   Uniform 28px-spaced dot grid. Opacity: ~5%. Atmospheric only.
───────────────────────────────────────────────────────────── */
const DotGridLayer = memo(function DotGridLayer() {
  return (
    <div
      className="absolute inset-0 pointer-events-none select-none"
      style={{ zIndex: -35 }}
      aria-hidden="true"
    >
      <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id="pcb-dot-grid"
            x="0"
            y="0"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="0.75" fill="var(--accent)" opacity="0.05" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pcb-dot-grid)" />
      </svg>
    </div>
  );
});

/* ─────────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────────── */
function ProjectBackground({ activeCategory, isMobile, sectionRef, timelineRef, layoutObserver, prefersReducedMotion }) {
  const { itemPositions, focusValues, timelineBounds, hasMeasured, energyGlowY } = useProjectBackground({
    activeCategory,
    isMobile,
    sectionRef,
    timelineRef,
    layoutObserver,
    prefersReducedMotion,
  });

  return (
    <div className="projects-background" aria-hidden="true">
      {/* ─── Deep Dark Base Backdrop ─── */}
      <div
        className="absolute inset-0 -z-50 pointer-events-none select-none"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.55)" }}
        aria-hidden="true"
      />

      {/* ─── Layer 0: Film Grain Noise Texture (Premium Matte Effect) ─── */}
      <div
        className="absolute inset-0 -z-45 pointer-events-none opacity-[0.012] mix-blend-overlay select-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 250 250' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ─── Layer 0.5: Elegant Static Ambient Mesh Orbs ─── */}
      <div className="absolute inset-0 -z-40 pointer-events-none overflow-hidden select-none opacity-15">
        <div
          className="absolute rounded-full blur-[150px]"
          style={{
            width: "600px",
            height: "600px",
            left: "-10%",
            top: "15%",
            background: "radial-gradient(circle, color-mix(in srgb, var(--accent) 6%, transparent) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute rounded-full blur-[180px]"
          style={{
            width: "700px",
            height: "700px",
            right: "-15%",
            top: "55%",
            background: "radial-gradient(circle, color-mix(in srgb, var(--accent) 4.5%, transparent) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute rounded-full blur-[150px]"
          style={{
            width: "500px",
            height: "500px",
            left: "20%",
            bottom: "10%",
            background: "radial-gradient(circle, color-mix(in srgb, var(--accent) 5%, transparent) 0%, transparent 70%)",
          }}
        />
      </div>

      {/* ─── Layer 1: Atmospheric Dot Grid ─── */}
      <DotGridLayer />

      {/* ─── Layer 2: Timeline Spine Corridor ─── */}
      {hasMeasured && itemPositions.length > 0 && timelineBounds.height > 0 && (
        <div
          className="absolute -z-20 pointer-events-none overflow-hidden select-none bg-transparent"
          style={{
            top: `${timelineBounds.top}px`,
            height: `${timelineBounds.height}px`,
            left: isMobile ? `${timelineBounds.mobileSpineX}px` : "50%",
            transform: "translateX(-50%)",
            width: `${PROJECT_BACKGROUND.corridorWidth[isMobile ? "mobile" : "desktop"]}px`,
            maskImage:
              "linear-gradient(to bottom, transparent 0px, black 48px, black calc(100% - 64px), transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0px, black 48px, black calc(100% - 64px), transparent 100%)",
          }}
        >
          {/* Soft spine gradient glow corridor */}
          <div
            className="absolute inset-0 w-full"
            style={{
              background: `linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 4.5%, transparent) 50%, transparent)`,
              maskImage:
                "linear-gradient(to bottom, transparent 0px, black 72px, black calc(100% - 120px), transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to bottom, transparent 0px, black 72px, black calc(100% - 120px), transparent 100%)",
            }}
          />

          {/* Traveling energy node following viewport center */}
          {!prefersReducedMotion && (
            <motion.div
              className="projects-energy-glow absolute top-0 left-1/2 w-48 h-96 pointer-events-none blur-[45px]"
              style={{
                x: "-100%",
                y: energyGlowY,
                background: "radial-gradient(circle, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 70%)",
              }}
            />
          )}
        </div>
      )}

      {/* ─── Layer 4: Static Focus Zone Lights ─── */}
      <div className="absolute inset-0 -z-25 pointer-events-none overflow-hidden select-none">
        {hasMeasured && itemPositions.map((pos, index) => {
          const focusVal = focusValues[index];
          if (!focusVal) return null;
          return (
            <ProjectLightVolume
              key={`light-volume-${index}`}
              focusVal={focusVal}
              pos={pos}
              isMobile={isMobile}
              prefersReducedMotion={prefersReducedMotion}
            />
          );
        })}
      </div>
    </div>
  );
}

const ProjectLightVolume = memo(function ProjectLightVolume({ focusVal, pos, isMobile, prefersReducedMotion }) {
  const { lightOpacityBase, lightOpacityMultiplier, lightScaleBase, lightScaleMultiplier, lightSize } = PROJECT_BACKGROUND;
  const opacity_volume = useTransform(focusVal, (f) => lightOpacityBase + f * lightOpacityMultiplier);
  const scale_volume = useTransform(focusVal, (f) => lightScaleBase + f * lightScaleMultiplier);

  const size = lightSize[isMobile ? "mobile" : "desktop"];
  const left = pos.centerX - size / 2;
  const top = pos.centerY - size / 2;

  return (
    <motion.div
      className="projects-light-volume absolute rounded-full pointer-events-none blur-[120px]"
      style={{
        left,
        top,
        width: `${size}px`,
        height: `${size}px`,
        background: `radial-gradient(circle, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 70%)`,
        opacity: prefersReducedMotion ? lightOpacityBase : opacity_volume,
        scale: prefersReducedMotion ? lightScaleBase : scale_volume,
      }}
    />
  );
});

export default memo(ProjectBackground);
