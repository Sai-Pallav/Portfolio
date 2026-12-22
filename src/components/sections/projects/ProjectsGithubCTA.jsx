import { memo } from "react";
import { personal } from "@/data/personal.jsx";
import SocialIcon from "@/components/ui/SocialIcon";

const ProjectsGithubCTA = memo(function ProjectsGithubCTA() {
  return (
    <div className="max-w-3xl mx-auto px-6 pt-16 pb-24 md:pt-20 md:pb-28 text-center">
      <div
        className="relative rounded-2xl border p-8 md:p-12 overflow-hidden group/cta transition-[border-color] duration-500 hover:border-white/15"
        style={{
          background:
            "linear-gradient(135deg, rgba(15, 15, 18, 0.6) 0%, rgba(10, 10, 12, 0.35) 100%)",
          borderColor: "rgba(255,255,255,0.06)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      >
        {/* Ambient background glow inside card */}
        <div
          className="absolute inset-0 pointer-events-none opacity-0 group-hover/cta:opacity-100 transition-opacity duration-700 z-0"
          style={{
            background: "radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--accent) 7%, transparent) 0%, transparent 65%)",
          }}
        />

        {/* Icon Wrapper */}
        <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center rounded-2xl border border-white/[0.04] bg-white/[0.01] transition-[background-color,border-color,box-shadow] duration-500 group-hover/cta:border-[var(--accent)]/30 group-hover/cta:bg-[var(--accent-dim)] group-hover/cta:shadow-[0_0_20px_var(--accent-dim)] z-10">
          <SocialIcon
            platform="github"
            aria-hidden="true"
            className="w-10 h-10 text-[var(--accent)] transition-transform duration-500 group-hover/cta:scale-110"
          />
        </div>

        <h3
          className="font-heading text-2xl md:text-3xl font-bold mb-3 relative z-10"
          style={{ color: "var(--text-primary)" }}
        >
          More on GitHub
        </h3>
        <p
          className="mb-6 max-w-lg mx-auto text-sm relative z-10 opacity-75"
          style={{ color: "var(--text-secondary)" }}
        >
          Explore additional projects, open-source contributions, and
          experimental work
        </p>
        <a
          href={personal.socials.github}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm relative z-10 transition-[translate,scale,box-shadow] duration-300 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-transparent hover:bg-[var(--accent-hover)] hover:-translate-y-0.5 hover:scale-[1.02] shadow-[0_4px_12px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_24px_rgba(0,0,0,0.45),_0_0_15px_var(--accent)]"
          style={{
            background: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
          data-custom-cursor-ignore
          aria-label="Visit GitHub profile to see more projects"
        >
          <SocialIcon platform="github" className="w-4 h-4" aria-hidden="true" />
          Visit GitHub Profile
          <svg
            className="w-4 h-4 transition-transform duration-300 transform group-hover/cta:translate-x-1"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M17 8l4 4m0 0l-4 4m4-4H3"
            />
          </svg>
        </a>
      </div>
    </div>
  );
});

export default ProjectsGithubCTA;
