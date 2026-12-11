import { memo, useEffect, useId, useRef } from "react";
import { motion, useTransform, useMotionValue, animate } from "framer-motion";

const TimelineNode = memo(function TimelineNode({ scrollYProgress, hasAwakened }) {
  const uid = useId().replace(/:/g, "");
  const nodeRef = useRef(null);
  // Always call useMotionValue unconditionally to satisfy the Rules of Hooks
  const fallback = useMotionValue(0.5);
  const progress = scrollYProgress || fallback;

  // Track the fade-in of the atmospheric glow upon awakening
  const awakenedOpacity = useMotionValue(0);

  useEffect(() => {
    if (hasAwakened) {
      const controls = animate(awakenedOpacity, 1, { duration: 0.5, ease: "easeOut" });
      return () => controls.stop();
    } else {
      awakenedOpacity.set(0);
    }
  }, [hasAwakened, awakenedOpacity]);

  // Advanced Scroll Enhancement: calculate focus strength based on viewport position
  // Focus peaks exactly at 0.5 (when the item is in the center of the screen)
  const focusStrength = useTransform(
    progress,
    [0.15, 0.5, 0.85],
    [0.3, 1.0, 0.3]
  );

  // Dynamic atmospheric glow properties driven by viewport focus, masked by the awakening progress
  const baseHaloOpacity = useTransform(focusStrength, v => v * 0.15);
  const haloOpacity = useTransform(
    [baseHaloOpacity, awakenedOpacity],
    ([base, ao]) => (base * ao) * ao
  );
  const haloScale = useTransform(focusStrength, v => (0.9 + v * 0.35));

  useEffect(() => {
    if (!hasAwakened || !nodeRef.current || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const el = nodeRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        el.classList.toggle("timeline-node-paused", !entry.isIntersecting);
      },
      { rootMargin: "100px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasAwakened]);

  if (!hasAwakened) return null;

  return (
    <div ref={nodeRef} className="relative w-12 h-12 flex items-center justify-center select-none pointer-events-none" aria-hidden="true">
      <style>
        {`
          @keyframes spin-ring {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes breathe-core {
            0%, 100% {
              opacity: 0.25;
              transform: scale(1);
            }
            50% {
              opacity: 0.7;
              transform: scale(1.3);
            }
          }
          @keyframes breathe-pin {
            0%, 100% {
              transform: scale(1);
            }
            50% {
              transform: scale(1.03);
            }
          }
          .outer-dashed-ring {
            animation: spin-ring 22s linear infinite;
          }
          .core-glow {
            animation: breathe-core 3.5s ease-in-out infinite;
          }
          .core-pin {
            animation: breathe-pin 3.5s ease-in-out infinite;
          }
          .timeline-node-paused .outer-dashed-ring,
          .timeline-node-paused .core-glow,
          .timeline-node-paused .core-pin {
            animation-play-state: paused;
          }
        `}
      </style>

      {/* 1. Multi-Layer Glow (Atmospheric blur halo linked to viewport center focus and masked until awakened) */}
      <motion.div
        className="absolute w-14 h-14 rounded-full bg-[var(--accent)] blur-[10px]"
        style={{
          opacity: haloOpacity,
          scale: haloScale,
        }}
      />

      {/* 2. Outer Ring: Thin precision dashed ring */}
      <motion.div
        className="absolute inset-0 z-10"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={hasAwakened ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
        transition={{ duration: 0.4 }}
      >
        <svg className="w-12 h-12 overflow-visible block" viewBox="0 0 48 48">
          <g className="outer-dashed-ring" style={{ transformOrigin: "24px 24px" }}>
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
        initial={{ opacity: 0, scale: 0.85 }}
        animate={hasAwakened ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
        transition={{ duration: 0.4 }}
      >
        <svg className="w-full h-full overflow-visible block" viewBox="0 0 32 32">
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
        initial={{ scale: 0.85, opacity: 0 }}
        animate={hasAwakened ? { scale: 1, opacity: 1 } : { scale: 0.85, opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        {/* Breathing glow overlay behind the core (GPU-composited blur) */}
        <div
          className="absolute w-5 h-5 rounded-full bg-[var(--accent)] blur-[4px] core-glow"
          style={{ pointerEvents: "none" }}
        />

        <svg className="relative w-12 h-12 overflow-visible block" viewBox="0 0 48 48">
          <defs>
            <linearGradient id={`node-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-hover)" />
            </linearGradient>
            <filter id={`node-dot-glow-${uid}`} x="-100%" y="-100%" width="300%" height="300%">
              <feDropShadow dx="0" dy="0" stdDeviation="1.6" floodColor="#ffffff" floodOpacity="0.9" />
            </filter>
          </defs>
          <g className="core-pin" style={{ transformOrigin: "24px 24px" }}>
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
      {hasAwakened && (
        <motion.div
          className="absolute rounded-full border border-[var(--accent)]/50 pointer-events-none"
          initial={{ width: 18, height: 18, opacity: 0.8 }}
          animate={{ width: 44, height: 44, opacity: 0 }}
          transition={{ duration: 1.0, ease: "easeOut" }}
        />
      )}
    </div>
  );
});

export default TimelineNode;
