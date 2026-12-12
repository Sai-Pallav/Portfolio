import { memo, useEffect, useId, useRef } from "react";
import { motion, useTransform, useMotionValue, animate } from "framer-motion";
import { TIMELINE_NODE_ANIMATION, TIMELINE_OBSERVER_ROOT_MARGIN } from "./projectsConfig.js";

const {
  fallbackProgress, focusInput, focusOutput, haloOpacityMultiplier, haloScaleBase, haloScaleMultiplier,
  hidden, visible, awakeningTransition, ringTransition, coreTransition, ripple,
} = TIMELINE_NODE_ANIMATION;

const staticTransition = { duration: 0 };
const staticFocus = focusOutput[0];

const TimelineNode = memo(function TimelineNode({ scrollYProgress, hasAwakened, prefersReducedMotion }) {
  const uid = useId().replace(/:/g, "");
  const nodeRef = useRef(null);
  // Always call useMotionValue unconditionally to satisfy the Rules of Hooks
  const fallback = useMotionValue(fallbackProgress);
  const progress = scrollYProgress || fallback;

  // Track the fade-in of the atmospheric glow upon awakening
  const awakenedOpacity = useMotionValue(prefersReducedMotion ? 1 : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      awakenedOpacity.jump(1);
      return;
    }
    if (hasAwakened) {
      const controls = animate(awakenedOpacity, 1, awakeningTransition);
      return () => controls.stop();
    } else {
      awakenedOpacity.set(0);
    }
  }, [hasAwakened, awakenedOpacity, prefersReducedMotion]);

  // Advanced Scroll Enhancement: calculate focus strength based on viewport position
  // Focus peaks exactly at 0.5 (when the item is in the center of the screen)
  const focusStrength = useTransform(
    progress,
    focusInput,
    focusOutput
  );

  // Dynamic atmospheric glow properties driven by viewport focus, masked by the awakening progress
  const baseHaloOpacity = useTransform(focusStrength, v => v * haloOpacityMultiplier);
  const haloOpacity = useTransform(
    [baseHaloOpacity, awakenedOpacity],
    ([base, ao]) => (base * ao) * ao
  );
  const haloScale = useTransform(focusStrength, v => (haloScaleBase + v * haloScaleMultiplier));

  useEffect(() => {
    if (prefersReducedMotion || !hasAwakened || !nodeRef.current || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const el = nodeRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        el.classList.toggle("projects-node-paused", !entry.isIntersecting);
      },
      { rootMargin: TIMELINE_OBSERVER_ROOT_MARGIN }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasAwakened, prefersReducedMotion]);

  if (!hasAwakened) return null;

  return (
    <div ref={nodeRef} className="relative w-12 h-12 flex items-center justify-center select-none pointer-events-none" aria-hidden="true">
      {/* 1. Multi-Layer Glow (Atmospheric blur halo linked to viewport center focus and masked until awakened) */}
      <motion.div
        className="absolute w-14 h-14 rounded-full bg-[var(--accent)] blur-[10px]"
        style={{
          opacity: prefersReducedMotion ? staticFocus * haloOpacityMultiplier : haloOpacity,
          scale: prefersReducedMotion ? haloScaleBase + staticFocus * haloScaleMultiplier : haloScale,
        }}
      />

      {/* 2. Outer Ring: Thin precision dashed ring */}
      <motion.div
        className="absolute inset-0 z-10"
        initial={prefersReducedMotion ? false : hidden}
        animate={hasAwakened ? visible : hidden}
        transition={prefersReducedMotion ? staticTransition : ringTransition}
      >
        <svg className="w-12 h-12 overflow-visible block" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <g className="projects-node-ring-spin" style={{ transformOrigin: "24px 24px" }}>
            <circle
              cx="24"
              cy="24"
              r="23.5"
              fill="none"
              stroke="color-mix(in srgb, var(--accent-hover) 78%, #ffffff)"
              strokeOpacity="1"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          </g>
        </svg>
      </motion.div>

      {/* 3. Middle Ring: Soft translucent glass-like ring with slight blur */}
      <motion.div
        className="absolute inset-2 rounded-full bg-white/[0.02] backdrop-blur-[2px]"
        initial={prefersReducedMotion ? false : hidden}
        animate={hasAwakened ? visible : hidden}
        transition={prefersReducedMotion ? staticTransition : ringTransition}
      >
        <svg className="w-full h-full overflow-visible block" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <circle
            cx="16"
            cy="16"
            r="15.5"
            fill="none"
            stroke="rgba(255, 255, 255, 0.1)"
            strokeWidth="1"
          />
        </svg>
      </motion.div>

      {/* 4. Core: Bright violet center, sharp focus point, breathing idle state */}
      <motion.div
        className="absolute inset-0 flex items-center justify-center"
        initial={prefersReducedMotion ? false : hidden}
        animate={hasAwakened ? visible : hidden}
        transition={prefersReducedMotion ? staticTransition : coreTransition}
      >
        {/* Breathing glow overlay behind the core (GPU-composited blur) */}
        <div
          className="absolute w-5 h-5 rounded-full bg-[var(--accent)] blur-[4px] projects-node-core-breathe"
          style={{ pointerEvents: "none" }}
        />

        <svg className="relative w-12 h-12 overflow-visible block" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={`node-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-hover)" />
            </linearGradient>
            <filter id={`node-dot-glow-${uid}`} x="-100%" y="-100%" width="300%" height="300%">
              <feDropShadow dx="0" dy="0" stdDeviation="1.6" floodColor="#ffffff" floodOpacity="0.9" />
            </filter>
          </defs>
          <g className="projects-node-pin-breathe" style={{ transformOrigin: "24px 24px" }}>
            <circle
              cx="24"
              cy="24"
              r="9.5"
              fill={`url(#node-grad-${uid})`}
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="1"
            />
            <circle
              cx="24"
              cy="24"
              r="4"
              fill="#ffffff"
              filter={`url(#node-dot-glow-${uid})`}
            />
          </g>
        </svg>
      </motion.div>

      {/* 5. Energy Ripple (Single-shot wave expanding outward on wake-up) */}
      {!prefersReducedMotion && (
        <motion.svg
          className="absolute pointer-events-none"
          width={ripple.size}
          height={ripple.size}
          viewBox={`0 0 ${ripple.size} ${ripple.size}`}
          aria-hidden="true"
          focusable="false"
          initial={ripple.initial}
          animate={ripple.animate}
          transition={ripple.transition}
        >
          <circle
            cx={ripple.size / 2}
            cy={ripple.size / 2}
            r={(ripple.size - 1) / 2}
            fill="none"
            stroke="var(--accent)"
            strokeOpacity={0.5}
            vectorEffect="non-scaling-stroke"
          />
        </motion.svg>
      )}
    </div>
  );
});

export default TimelineNode;
