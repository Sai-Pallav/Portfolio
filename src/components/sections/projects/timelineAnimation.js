import { useEffect, useRef, useState } from "react";

export const BRANCH_WIDTH = 80;

export const TIMELINE_ANIM = {
  LINE_DRAW_DELAY: 0.25,
  LINE_DRAW_DURATION: 1.5,
  BRANCH_DRAW_DURATION: 1.1,
  CARD_REVEAL_DURATION: 0.85,
  CARD_GAP: 0.12,
  HEADER_SPACING: 90,
  ITEM_GAP: 1000,
  CARD_CENTER_Y: 315,
  LINE_DRAW_EASE: [0.25, 0.1, 0.25, 1],
  BRANCH_EASE: [0.22, 1, 0.36, 1],
  CARD_EASE: [0.16, 1, 0.3, 1],
  ORB_EASE: [0.34, 1.56, 0.64, 1],
};

export function getTimelineHeight(totalProjects) {
  if (totalProjects <= 0) return 0;
  return TIMELINE_ANIM.HEADER_SPACING + (totalProjects - 1) * TIMELINE_ANIM.ITEM_GAP + 800;
}

/** 0–1 fallback progress along the vertical line where this project's branch junction sits */
export function getDesktopJunctionProgress(index, totalProjects) {
  const { HEADER_SPACING, ITEM_GAP, CARD_CENTER_Y } = TIMELINE_ANIM;
  const timelineHeight = getTimelineHeight(totalProjects);
  if (timelineHeight <= 0) return 1;
  const junctionY = HEADER_SPACING + index * ITEM_GAP + CARD_CENTER_Y;
  return junctionY / timelineHeight;
}

/** Estimated fallback junction progress for mobile stacked layout */
export function getMobileJunctionProgress(index, totalProjects) {
  if (totalProjects <= 0) return 1;
  const CARD_EST = 500;
  const GAP = 112;
  const PAD = 24;
  const totalHeight = PAD * 2 + totalProjects * CARD_EST + (totalProjects - 1) * GAP;
  const junctionY = PAD + index * (CARD_EST + GAP) + CARD_EST / 2;
  return junctionY / totalHeight;
}

/** Measure exact 0–1 vertical progress of an orb/junction element inside #projects-timeline */
export function getElementJunctionProgress(el) {
  const timelineEl = document.getElementById("projects-timeline");
  if (!el || !timelineEl) return null;
  const timelineRect = timelineEl.getBoundingClientRect();
  if (timelineRect.height <= 0) return null;
  const elRect = el.getBoundingClientRect();
  const centerY = elRect.top + elRect.height / 2 - timelineRect.top;
  return Math.min(1, Math.max(0, centerY / timelineRect.height));
}

/**
 * Synchronize node awakening with the drawn vertical line reaching the actual
 * rendered orb center Y inside #projects-timeline (prevents orbs popping ahead of the line).
 */
export function useTimelineReach({ orbRef, containerRef, lineProgress, fallbackProgress }) {
  const [timelineReached, setTimelineReached] = useState(false);
  const junctionRef = useRef(fallbackProgress);

  useEffect(() => {
    junctionRef.current = fallbackProgress;
    const timelineEl = document.getElementById("projects-timeline");

    const sync = () => {
      const measured = getElementJunctionProgress(orbRef.current || containerRef.current);
      if (measured !== null) {
        junctionRef.current = measured;
      }
      if (!lineProgress) {
        setTimelineReached(true);
        return;
      }
      const reached = lineProgress.get() >= junctionRef.current;
      setTimelineReached((prev) => (prev === reached ? prev : reached));
    };

    sync();

    let unsubscribeLine;
    if (lineProgress) {
      unsubscribeLine = lineProgress.on("change", (latest) => {
        const reached = latest >= junctionRef.current;
        setTimelineReached((prev) => (prev === reached ? prev : reached));
      });
    }

    let resizeObserver;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(sync);
      if (containerRef.current) resizeObserver.observe(containerRef.current);
      if (timelineEl) resizeObserver.observe(timelineEl);
    }
    window.addEventListener("resize", sync);

    return () => {
      if (unsubscribeLine) unsubscribeLine();
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [orbRef, containerRef, lineProgress, fallbackProgress]);

  return timelineReached;
}
