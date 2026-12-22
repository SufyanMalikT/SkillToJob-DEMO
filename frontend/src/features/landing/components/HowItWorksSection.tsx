import type { CSSProperties } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';

function SmallArrowIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 12"
      fill="none"
      className={`h-3 w-4 shrink-0 ${className}`}
    >
      <path
        d="M1.5 6h12m0 0L9.5 2m4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ConvergeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 20"
      fill="none"
      className="h-5 w-full text-[rgba(148,163,184,0.45)]"
      preserveAspectRatio="xMidYMid meet"
    >
      <path
        d="M60 1v16m0 0-4.5-4.5M60 17l4.5-4.5"
        stroke="url(#hiw-converge-grad)"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="hiw-converge-grad" x1="60" y1="1" x2="60" y2="17" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60a5fa" stopOpacity="0.6" />
          <stop offset="1" stopColor="#2dd4bf" stopOpacity="0.95" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function HowItWorksSection() {
  const { ref: headerRef, isRevealed: isHeaderRevealed } = useScrollReveal<HTMLDivElement>();
  const { ref: railRef, isRevealed: isRailRevealed } = useScrollReveal<HTMLOListElement>({
    threshold: 0.04,
  });

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="editorial-dark-band relative scroll-mt-16 overflow-x-clip border-y"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        {/* Editorial header block */}
        <div
          ref={headerRef}
          data-revealed={String(isHeaderRevealed)}
          className="editorial-reveal max-w-3xl"
        >
          <p className="hp-eyebrow text-[#a78bfa]">
            How It Works
          </p>

          <h2
            id="how-it-works-heading"
            className="hp-h2 mt-4"
          >
            <span className="block text-[#f1f5f9]">How proof gets built.</span>
            <span className="hiw-headline-accent mt-1 block">
              Three stages. One verified record.
            </span>
          </h2>

          <p className="hp-lead mt-4 max-w-xl text-[#cbd5e1]">
            From declared skills through evaluation to eligible, employer-inspectable evidence.
          </p>
        </div>

        {/* Connected three-stage progression rail */}
        <ol
          ref={railRef}
          aria-label="Three-stage skill verification workflow"
          className="relative mt-10 grid grid-cols-1 gap-10 sm:mt-12 lg:mt-14 lg:grid-cols-3 lg:gap-8 xl:gap-10"
        >
          {/* Horizontal desktop hairline rail (lg+) */}
          <li aria-hidden="true" className="hiw-rail-horizontal hidden lg:block" />
          {/* Vertical mobile/tablet hairline rail (< lg) */}
          <li aria-hidden="true" className="hiw-rail-vertical lg:hidden" />

          {/* Stage 01 — Demonstrate */}
          <li
            data-revealed={String(isRailRevealed)}
            className="editorial-reveal relative flex min-w-0 flex-col pl-11 lg:pl-0"
            style={{ '--reveal-delay': '0ms' } as CSSProperties}
          >
            <div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-6">
              <span
                aria-hidden="true"
                className="hiw-node hiw-node-violet absolute left-0 top-1.5 lg:relative lg:left-auto lg:top-auto"
              >
                <span className="hiw-node-core bg-[#a78bfa]" />
              </span>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-3xl font-bold tabular-nums leading-none tracking-[-0.04em] text-[#a78bfa] sm:text-4xl lg:text-5xl">
                  01
                </span>
                <span aria-hidden="true" className="text-[#94a3b8]">
                  —
                </span>
                <h3 className="text-xl font-bold tracking-[-0.02em] text-[#f1f5f9] sm:text-2xl">
                  Demonstrate
                </h3>
              </div>
            </div>

            <p className="hp-body mt-3 text-[#cbd5e1]">
              Create a profile and complete practical or objective assessments.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94a3b8]">
              Declaring a skill alone does not verify the skill.
            </p>

            {/* Illustrative interface cue */}
            <div
              role="group"
              aria-label="Illustrative profile and assessment types cue"
              className="hiw-stage-cue mt-6 flex flex-1 flex-col rounded-xl border p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(148,163,184,0.14)] pb-2.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#cbd5e1]">
                  Profile &amp; Tasks
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">Illustrative cue</span>
              </div>

              <dl className="mt-3.5 space-y-3 text-xs">
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#94a3b8]">
                    Candidate profile
                  </dt>
                  <dd className="mt-1 text-[#e2e8f0]">
                    Headline · Experience · Education · Certifications · Links
                  </dd>
                </div>

                <div className="border-t border-[rgba(148,163,184,0.12)] pt-3">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#94a3b8]">
                    Declared skills
                  </dt>
                  <dd className="mt-1 text-[#cbd5e1]">
                    Shared catalog entries (self-reported, unverified)
                  </dd>
                </div>

                <div className="border-t border-[rgba(148,163,184,0.12)] pt-3">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#94a3b8]">
                    Assessment types
                  </dt>
                  <dd className="mt-2 flex flex-col gap-1.5 font-mono text-[11px] text-[#e2e8f0]">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a78bfa]" />
                      <span className="whitespace-nowrap">MULTIPLE_CHOICE</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a78bfa]" />
                      <span className="whitespace-nowrap">SHORT_ANSWER</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a78bfa]" />
                      <span className="whitespace-nowrap">PRACTICAL_TEXT</span>
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          </li>

          {/* Stage 02 — Verify */}
          <li
            data-revealed={String(isRailRevealed)}
            className="editorial-reveal relative flex min-w-0 flex-col pl-11 lg:pl-0"
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
          >
            <div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-6">
              <span
                aria-hidden="true"
                className="hiw-node hiw-node-blue absolute left-0 top-1.5 lg:relative lg:left-auto lg:top-auto"
              >
                <span className="hiw-node-core bg-[#60a5fa]" />
              </span>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-3xl font-bold tabular-nums leading-none tracking-[-0.04em] text-[#60a5fa] sm:text-4xl lg:text-5xl">
                  02
                </span>
                <span aria-hidden="true" className="text-[#94a3b8]">
                  —
                </span>
                <h3 className="text-xl font-bold tracking-[-0.02em] text-[#f1f5f9] sm:text-2xl">
                  Verify
                </h3>
              </div>
            </div>

            <p className="hp-body mt-3 text-[#cbd5e1]">
              Eligible passing evidence attaches once retake-window rules close.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94a3b8]">
              Not every submission passes.
            </p>

            {/* Illustrative two-path evaluation cue */}
            <div
              role="group"
              aria-label="Illustrative evaluation paths and retake-window finalization cue"
              className="hiw-stage-cue mt-6 flex flex-1 flex-col rounded-xl border p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(148,163,184,0.14)] pb-2.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#cbd5e1]">
                  Evaluation Paths
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">Conditional issuance</span>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {/* Path A — Objective MCQ */}
                <div className="rounded-lg border border-[rgba(96,165,250,0.22)] bg-[rgba(96,165,250,0.06)] p-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#93c5fd]">
                    Objective assessments
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] font-medium text-[#f1f5f9]">
                    <span className="whitespace-nowrap">MULTIPLE_CHOICE</span>
                    <SmallArrowIcon className="text-[#60a5fa]" />
                    <span className="whitespace-nowrap text-[#93c5fd]">AUTO_GRADED</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#cbd5e1]">
                    Objective MCQ assessments can receive automated scoring.
                  </p>
                </div>

                {/* Path B — Admin Rubric Review */}
                <div className="rounded-lg border border-[rgba(167,139,250,0.24)] bg-[rgba(167,139,250,0.06)] p-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#c4b5fd]">
                    Submissions requiring review
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] font-medium text-[#f1f5f9]">
                    <span className="whitespace-nowrap">SHORT_ANSWER</span>
                    <span aria-hidden="true" className="text-[#94a3b8]">/</span>
                    <span className="whitespace-nowrap">PRACTICAL_TEXT</span>
                    <SmallArrowIcon className="text-[#a78bfa]" />
                    <span className="whitespace-nowrap text-[#c4b5fd]">ADMIN_EVALUATED</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#cbd5e1]">
                    Evaluated using administrator rubrics.
                  </p>
                </div>
              </div>

              <div className="my-1.5">
                <ConvergeIcon />
              </div>

              {/* Finalization gate */}
              <div className="mt-auto rounded-lg border border-[rgba(45,212,191,0.28)] bg-[rgba(45,212,191,0.06)] px-3 py-2.5">
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] font-medium text-[#f1f5f9]">
                  <span>Retake window closed</span>
                  <SmallArrowIcon className="text-[#2dd4bf]" />
                  <span className="text-[#5eead4]">Eligible passing evidence</span>
                </p>
              </div>
            </div>
          </li>

          {/* Stage 03 — Get Discovered */}
          <li
            data-revealed={String(isRailRevealed)}
            className="editorial-reveal relative flex min-w-0 flex-col pl-11 lg:pl-0"
            style={{ '--reveal-delay': '160ms' } as CSSProperties}
          >
            <div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-6">
              <span
                aria-hidden="true"
                className="hiw-node hiw-node-teal absolute left-0 top-1.5 lg:relative lg:left-auto lg:top-auto"
              >
                <span className="hiw-node-core bg-[#2dd4bf]" />
              </span>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-3xl font-bold tabular-nums leading-none tracking-[-0.04em] text-[#2dd4bf] sm:text-4xl lg:text-5xl">
                  03
                </span>
                <span aria-hidden="true" className="text-[#94a3b8]">
                  —
                </span>
                <h3 className="text-xl font-bold tracking-[-0.02em] text-[#f1f5f9] sm:text-2xl">
                  Get Discovered
                </h3>
              </div>
            </div>

            <p className="hp-body mt-3 text-[#cbd5e1]">
              Employers filter eligible candidates and inspect sanitized passports.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94a3b8]">
              Visibility settings govern access, with no guarantee of interviews or hiring.
            </p>

            {/* Illustrative visibility & discovery cue */}
            <div
              role="group"
              aria-label="Illustrative profile visibility and employer discovery filters cue"
              className="hiw-stage-cue mt-6 flex flex-1 flex-col rounded-xl border p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(148,163,184,0.14)] pb-2.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#cbd5e1]">
                  Profile Visibility
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">Access rules</span>
              </div>

              <ul className="mt-3.5 divide-y divide-[rgba(148,163,184,0.12)] font-mono text-[11px]">
                <li className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0">
                  <span className="flex min-w-0 items-center gap-2 text-[#f1f5f9]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2dd4bf]" />
                    <span className="whitespace-nowrap">PUBLIC</span>
                  </span>
                  <span className="text-[#5eead4]">Eligible</span>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-[#f1f5f9]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#60a5fa]" />
                    <span className="whitespace-nowrap">EMPLOYERS_ONLY</span>
                  </span>
                  <span className="text-[#93c5fd]">Eligible</span>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2 py-2 last:pb-0">
                  <span className="flex min-w-0 items-center gap-2 text-[#cbd5e1]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#94a3b8]" />
                    <span className="whitespace-nowrap">PRIVATE</span>
                  </span>
                  <span className="text-[#94a3b8]">Excluded</span>
                </li>
              </ul>

              <div className="mt-auto border-t border-[rgba(148,163,184,0.14)] pt-3.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#94a3b8]">
                  Employer discovery filters
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-[#e2e8f0]">
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#94a3b8]" />
                    <span>Skills</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#94a3b8]" />
                    <span>Difficulty</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#94a3b8]" />
                    <span>Experience</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#94a3b8]" />
                    <span>Availability</span>
                  </span>
                </p>
              </div>
            </div>
          </li>
        </ol>

        {/* Subtle footer note */}
        <p className="hp-meta mt-8 border-t border-[rgba(148,163,184,0.14)] pt-4 text-[#94a3b8]">
          Illustrative workflow — summarizes platform rules, not live activity.
        </p>
      </div>
    </section>
  );
}
