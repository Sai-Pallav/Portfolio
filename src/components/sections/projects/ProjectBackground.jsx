import { useEffect, useState, useRef, memo } from "react";
import { motion, useTransform, useMotionValue, motionValue, useReducedMotion } from "framer-motion";
// Removed PcbFragment import to clean up background circuit elements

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
function ProjectBackground({ activeCategory }) {
  const isReducedMotion = useReducedMotion();
  const [itemPositions, setItemPositions] = useState([]);
  const [timelineBounds, setTimelineBounds] = useState(null);
  const [isMobileView, setIsMobileView] = useState(false);
  const cardsRef = useRef([]);

  const [focusValues, setFocusValues] = useState([]);
  // Pixel Y offset (top of the 384px energy glow element) along #projects-timeline
  const energyGlowY = useMotionValue(72 - 192);

  // Detect card positions in DOM relative to our parent section container
  useEffect(() => {
    const updatePositions = () => {
      const section = document.getElementById("projects");
      if (!section) return;

      const sectionRect = section.getBoundingClientRect();
      const mobileStatus = window.innerWidth < 768;

      setIsMobileView(mobileStatus);

      const timelineEl = document.getElementById("projects-timeline");
      if (timelineEl) {
        const timelineRect = timelineEl.getBoundingClientRect();
        const paddingLeft = parseFloat(window.getComputedStyle(timelineEl).paddingLeft) || 0;
        const nextTop = timelineRect.top - sectionRect.top;
        const nextHeight = timelineRect.height;
        const nextMobileSpineX = timelineRect.left - sectionRect.left + paddingLeft + 11;
        setTimelineBounds((prev) => {
          if (
            prev &&
            Math.abs(prev.top - nextTop) < 0.5 &&
            Math.abs(prev.height - nextHeight) < 0.5 &&
            Math.abs(prev.mobileSpineX - nextMobileSpineX) < 0.5
          ) {
            return prev;
          }
          return { top: nextTop, height: nextHeight, mobileSpineX: nextMobileSpineX };
        });
      }

      const cards = document.querySelectorAll("#projects-timeline .group\\/item");
      cardsRef.current = Array.from(cards);
      const positions = cardsRef.current.map((card) => {
        const rect = card.getBoundingClientRect();
        const cardCenterY = rect.top - sectionRect.top + rect.height / 2;
        const cardCenterX = rect.left - sectionRect.left + rect.width / 2;

        // Find whether the card is to the left or right of the timeline spine
        const isLeft = !mobileStatus && (rect.left - sectionRect.left + rect.width < sectionRect.width / 2 + 10);

        return {
          top: rect.top - sectionRect.top,
          left: rect.left - sectionRect.left,
          width: rect.width,
          height: rect.height,
          centerY: cardCenterY,
          centerX: cardCenterX,
          isLeft,
        };
      });

      setItemPositions(positions);
      setFocusValues((prev) => {
        const next = [...prev];
        while (next.length < positions.length) {
          next.push(motionValue(0));
        }
        return next.slice(0, positions.length);
      });
    };

    const syncTimelineBounds = () => {
      const section = document.getElementById("projects");
      const timelineEl = document.getElementById("projects-timeline");
      if (!section || !timelineEl) return;
      const sectionRect = section.getBoundingClientRect();
      const timelineRect = timelineEl.getBoundingClientRect();
      const paddingLeft = parseFloat(window.getComputedStyle(timelineEl).paddingLeft) || 0;
      const nextTop = timelineRect.top - sectionRect.top;
      const nextHeight = timelineRect.height;
      const nextMobileSpineX = timelineRect.left - sectionRect.left + paddingLeft + 11;
      setTimelineBounds((prev) => {
        if (
          prev &&
          Math.abs(prev.top - nextTop) < 0.5 &&
          Math.abs(prev.height - nextHeight) < 0.5 &&
          Math.abs(prev.mobileSpineX - nextMobileSpineX) < 0.5
        ) {
          return prev;
        }
        return { top: nextTop, height: nextHeight, mobileSpineX: nextMobileSpineX };
      });
    };

    updatePositions();

    // Periodically re-measure to handle images loading in or layout adjustments
    const timer = setTimeout(updatePositions, 300);
    window.addEventListener("resize", updatePositions);

    const timelineEl = document.getElementById("projects-timeline");
    let resizeObserver;
    let boundsRaf = 0;
    if (timelineEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (boundsRaf) return;
        boundsRaf = window.requestAnimationFrame(() => {
          boundsRaf = 0;
          syncTimelineBounds();
        });
      });
      resizeObserver.observe(timelineEl);
    }

    return () => {
      clearTimeout(timer);
      if (boundsRaf) window.cancelAnimationFrame(boundsRaf);
      window.removeEventListener("resize", updatePositions);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [activeCategory, isMobileView]);

  // Compute card proximity focus values on scroll only while #projects is in or near the viewport
  useEffect(() => {
    const section = document.getElementById("projects");
    if (!section) return undefined;

    let ticking = false;
    let rafId = 0;
    let isListenersAttached = false;
    let isIntersecting = false;

    const checkProximity = () => {
      ticking = false;
      rafId = 0;
      if (!isIntersecting) return;

      const currentSection = document.getElementById("projects");
      if (!currentSection) return;

      const centerY = window.innerHeight / 2;

      // Use pre-measured itemPositions to calculate vertical centers
      if (itemPositions && itemPositions.length > 0) {
        const currentSectionRelativeTop = currentSection.getBoundingClientRect().top;

        itemPositions.forEach((pos, index) => {
          const focusVal = focusValues[index];
          if (!focusVal) return;

          const cardCenter = currentSectionRelativeTop + pos.centerY;
          const falloffRange = window.innerHeight * 0.55;
          const distance = Math.abs(cardCenter - centerY);
          const focusFactor = Math.max(0, 1 - distance / falloffRange);
          const easedFocus = Math.pow(focusFactor, 2.5);
          focusVal.set(easedFocus);
        });
      }

      // Track viewport center 1:1 along #projects-timeline from the start of the vertical line to its end
      const timelineEl = document.getElementById("projects-timeline");
      if (timelineEl) {
        const rect = timelineEl.getBoundingClientRect();
        const startY = 72;
        const endY = Math.max(startY, rect.height - 120);
        const viewportCenterInTimeline = centerY - rect.top;
        const clampedCenterY = Math.min(endY, Math.max(startY, viewportCenterInTimeline));
        energyGlowY.set(clampedCenterY - 192);
      }
    };

    const onScroll = () => {
      if (!isIntersecting || ticking) return;
      ticking = true;
      rafId = window.requestAnimationFrame(checkProximity);
    };

    const attachListeners = () => {
      if (isListenersAttached) return;
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll, { passive: true });
      isListenersAttached = true;
    };

    const detachListeners = () => {
      if (!isListenersAttached) return;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      isListenersAttached = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      ticking = false;
    };

    if (typeof IntersectionObserver === "undefined") {
      isIntersecting = true;
      attachListeners();
      checkProximity();
      return () => detachListeners();
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const nextIntersecting = Boolean(entry?.isIntersecting);
        if (nextIntersecting === isIntersecting) return;
        isIntersecting = nextIntersecting;
        if (isIntersecting) {
          attachListeners();
          checkProximity();
        } else {
          detachListeners();
        }
      },
      { rootMargin: "100px 0px" }
    );

    observer.observe(section);

    return () => {
      observer.disconnect();
      detachListeners();
    };
  }, [itemPositions, focusValues, timelineBounds, energyGlowY]);

  return (
    <>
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
      {timelineBounds && timelineBounds.height > 0 && (
        <div
          className="absolute -z-20 pointer-events-none overflow-hidden select-none bg-transparent"
          style={{
            top: `${timelineBounds.top}px`,
            height: `${timelineBounds.height}px`,
            left: isMobileView ? `${timelineBounds.mobileSpineX}px` : "50%",
            transform: "translateX(-50%)",
            width: isMobileView ? "96px" : "180px",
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
          {!isReducedMotion && (
            <motion.div
              className="absolute top-0 left-1/2 w-48 h-96 pointer-events-none blur-[45px]"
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
        {itemPositions.map((pos, index) => {
          const focusVal = focusValues[index];
          if (!focusVal) return null;
          return (
            <ProjectLightVolume
              key={`light-volume-${index}`}
              focusVal={focusVal}
              pos={pos}
              isMobileView={isMobileView}
            />
          );
        })}
      </div>
    </>
  );
}

// Static connection lines removed to clear background circuit elements

const ProjectLightVolume = memo(function ProjectLightVolume({ focusVal, pos, isMobileView }) {
  const opacity_volume = useTransform(focusVal, (f) => 0.005 + f * 0.015);
  const scale_volume = useTransform(focusVal, (f) => 0.9 + f * 0.15);

  const size = isMobileView ? 280 : 520;
  const left = pos.centerX - size / 2;
  const top = pos.centerY - size / 2;

  return (
    <motion.div
      className="absolute rounded-full pointer-events-none blur-[120px] will-change-transform"
      style={{
        left,
        top,
        width: `${size}px`,
        height: `${size}px`,
        background: `radial-gradient(circle, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 70%)`,
        opacity: opacity_volume,
        scale: scale_volume,
      }}
    />
  );
});

export default memo(ProjectBackground);
