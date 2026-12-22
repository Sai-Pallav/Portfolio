import { memo, useRef, useState } from "react";

const ProjectsFilter = memo(function ProjectsFilter({ categories, activeCategory, pillCategory, pillIndex, onSelectCategory }) {
  const [focusedCategory, setFocusedCategory] = useState(null);
  const tabRefs = useRef(new Map());

  function moveFocus(event, index) {
    const last = categories.length - 1;
    let next;
    switch (event.key) {
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!event.repeat) event.currentTarget.click();
        return;
      default: return;
    }
    event.preventDefault();
    tabRefs.current.get(categories[next].id)?.focus();
  }

  return (
    <div className="flex justify-center items-center mt-8 md:mt-10 mb-6 md:mb-8 animate-fade-in">
      <div
        className="inline-flex items-center bg-[var(--bg-surface)]/60 border border-white/[0.06] p-1 rounded-full backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.02),0_12px_40px_rgba(0,0,0,0.5)]"
      >
        <div
          className="relative grid grid-cols-3 items-center"
          role="tablist"
          aria-label="Filter projects by category"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocusedCategory(null);
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1/3 z-0 pointer-events-none transition-transform duration-[560ms] ease-[cubic-bezier(0.25,1,0.35,1)] motion-reduce:transition-none will-change-transform"
            style={{
              transform: `translate3d(${pillIndex * 100}%, 0, 0)`,
            }}
          >
            <div className="absolute inset-0.5 rounded-full bg-[#FAFAFA] shadow-[0_4px_12px_rgba(0,0,0,0.25)]" />
          </div>
          {categories.map((cat, index) => {
            const isActive = pillCategory === cat.id;
            return (
              <button
                key={cat.id}
                ref={(button) => {
                  if (button) tabRefs.current.set(cat.id, button);
                  else tabRefs.current.delete(cat.id);
                }}
                type="button"
                role="tab"
                id={`projects-tab-${cat.id}`}
                aria-selected={activeCategory === cat.id}
                aria-controls="projects-timeline-panel"
                tabIndex={(focusedCategory ?? activeCategory) === cat.id ? 0 : -1}
                onFocus={() => setFocusedCategory(cat.id)}
                onKeyDown={(event) => moveFocus(event, index)}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  onSelectCategory(cat.id);
                }}
                className="relative z-10 min-h-10 [@media(pointer:coarse)]:min-h-11 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-center whitespace-nowrap transition-colors duration-[480ms] ease-[cubic-bezier(0.25,1,0.35,1)] rounded-full cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-1 focus-visible:ring-offset-black"
                style={{
                  color: isActive ? "var(--bg)" : "var(--text-secondary)",
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});

export default ProjectsFilter;
