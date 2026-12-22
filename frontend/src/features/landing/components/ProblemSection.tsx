import type { CSSProperties } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';

const PROBLEM_POINTS = [
  {
    index: '01',
    label: 'Signal Gap',
    title: 'Unverified claims hide real skill',
    description:
      'Resume bullet points look identical without evaluated proof behind them.',
  },
  {
    index: '02',
    label: 'Access Barrier',
    title: 'Titles overlook hands-on ability',
    description:
      'Self-taught and international builders often gain deep skill outside traditional filters.',
  },
  {
    index: '03',
    label: 'Evaluation Friction',
    title: 'Repeated screening wastes time',
    description:
      'Candidates redo similar tasks for every role because proof is rarely portable.',
  },
] as const;

const CLAIM_ROWS = [
  { skill: 'Backend Development', claim: '4 years' },
  { skill: 'PostgreSQL', claim: 'Advanced' },
  { skill: 'Cloud Deployment', claim: 'Familiar' },
] as const;

const EVIDENCE_ROWS = [
  {
    skill: 'Backend Development',
    detail: 'Timed assessment · Rubric score recorded',
    icon: 'check',
  },
  {
    skill: 'PostgreSQL',
    detail: 'Practical query task · Execution plan attached',
    icon: 'file',
  },
  {
    skill: 'Cloud Deployment',
    detail: 'Walkthrough submission · Human review logged',
    icon: 'review',
  },
] as const;

function EvidenceRowIcon({ type }: { type: (typeof EVIDENCE_ROWS)[number]['icon'] }) {
  if (type === 'file') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="mt-0.5 h-4 w-4 shrink-0 text-[#60a5fa]"
      >
        <path
          d="M4.25 2.25h4.8L12.5 5.7v7.55a.75.75 0 0 1-.75.75h-7.5a.75.75 0 0 1-.75-.75V3a.75.75 0 0 1 .75-.75Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M8.75 2.25V5.5a.5.5 0 0 0 .5.5h3.25M5.75 8.5h4.5M5.75 11h3"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (type === 'review') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="mt-0.5 h-4 w-4 shrink-0 text-[#a78bfa]"
      >
        <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
        <path
          d="M5.75 8.2 7.3 9.75l3.15-3.3"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="mt-0.5 h-4 w-4 shrink-0 text-[#2dd4bf]"
    >
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M5.65 8.15 7.25 9.75l3.25-3.4"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProblemSection() {
  const { ref: headerRef, isRevealed: isHeaderRevealed } = useScrollReveal<HTMLDivElement>();
  const { ref: comparisonRef, isRevealed: isComparisonRevealed } = useScrollReveal<HTMLElement>({
    threshold: 0.04,
  });
  const { ref: themesRef, isRevealed: isThemesRevealed } = useScrollReveal<HTMLDivElement>({
    threshold: 0.08,
  });

  return (
    <section
      id="the-problem"
      aria-labelledby="problem-heading"
      className="editorial-dark-band relative overflow-x-clip border-y"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        {/* Editorial headline block */}
        <div
          ref={headerRef}
          data-revealed={String(isHeaderRevealed)}
          className="editorial-reveal max-w-3xl"
        >
          <p className="hp-eyebrow text-[#a78bfa]">
            The Problem
          </p>

          <h2
            id="problem-heading"
            className="hp-h2 mt-4"
          >
            <span className="block text-[#94a3b8]">CVs tell.</span>
            <span className="mt-1 block text-[#f1f5f9]">
              Skills <span className="editorial-headline-accent">prove.</span>
            </span>
          </h2>

          <p className="hp-lead mt-4 max-w-xl text-[#cbd5e1]">
            Unverified bullet points make real capability hard to spot and force repeated screening.
          </p>
        </div>

        {/* Illustrative comparison visual */}
        <figure
          ref={comparisonRef}
          data-revealed={String(isComparisonRevealed)}
          aria-labelledby="problem-comparison-caption"
          className="editorial-reveal mt-10 sm:mt-12 lg:mt-14"
          style={{ '--reveal-delay': '80ms' } as CSSProperties}
        >
          <figcaption
            id="problem-comparison-caption"
            className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(148,163,184,0.16)] pb-3"
          >
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#cbd5e1]">
              Illustrative comparison
            </span>
            <span className="font-mono text-[11px] text-[#94a3b8]">
              Conceptual view · Not a live candidate record
            </span>
          </figcaption>

          <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-6 lg:gap-8">
            {/* Left panel — muted CV claim */}
            <div className="editorial-claim-panel flex min-w-0 flex-col rounded-2xl border p-5 sm:p-7">
              <div className="flex flex-col gap-1 border-b border-[rgba(148,163,184,0.14)] pb-4 lg:flex-row lg:items-baseline lg:justify-between lg:gap-2">
                <h3 className="text-base font-semibold tracking-[-0.015em] text-[#cbd5e1]">
                  CV Claim
                </h3>
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#94a3b8]">
                  Self-reported
                </span>
              </div>

              <ul className="divide-y divide-[rgba(148,163,184,0.12)]">
                {CLAIM_ROWS.map((row) => (
                  <li
                    key={row.skill}
                    className="flex flex-col gap-0.5 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="text-sm font-medium text-[#cbd5e1]">{row.skill}</span>
                    <span className="font-mono text-xs text-[#94a3b8] sm:text-right">
                      {row.claim}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="mt-auto border-t border-[rgba(148,163,184,0.14)] pt-4 font-mono text-[11px] leading-relaxed text-[#94a3b8]">
                Unverified self-report · No task evidence
              </p>
            </div>

            {/* Subtle transformation connector */}
            <div
              aria-hidden="true"
              className="flex items-center justify-center py-1 md:px-1 md:py-0"
            >
              {/* Mobile downward connector */}
              <svg
                viewBox="0 0 24 32"
                fill="none"
                className="h-8 w-6 text-[#60a5fa] md:hidden"
              >
                <defs>
                  <linearGradient id="problem-arrow-down" x1="12" y1="2" x2="12" y2="30" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#94a3b8" stopOpacity="0.45" />
                    <stop offset="1" stopColor="#2dd4bf" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 3v24m0 0-5.5-5.5M12 27l5.5-5.5"
                  stroke="url(#problem-arrow-down)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {/* Desktop horizontal connector */}
              <svg
                viewBox="0 0 40 24"
                fill="none"
                className="hidden h-6 w-10 text-[#60a5fa] md:block"
              >
                <defs>
                  <linearGradient id="problem-arrow-right" x1="2" y1="12" x2="38" y2="12" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#94a3b8" stopOpacity="0.45" />
                    <stop offset="0.55" stopColor="#60a5fa" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#2dd4bf" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <path
                  d="M3 12h32m0 0-6-6m6 6-6 6"
                  stroke="url(#problem-arrow-right)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Right panel — elevated Demonstrated Evidence */}
            <div className="editorial-evidence-panel relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-5 sm:p-7">
              <div
                aria-hidden="true"
                className="editorial-evidence-accent absolute inset-x-0 top-0 h-[2px]"
              />

              <div className="flex flex-col gap-1 border-b border-[rgba(148,163,184,0.18)] pb-4 lg:flex-row lg:items-baseline lg:justify-between lg:gap-2">
                <h3 className="text-base font-semibold tracking-[-0.015em] text-[#f1f5f9]">
                  Demonstrated Evidence
                </h3>
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#2dd4bf]">
                  Task-backed
                </span>
              </div>

              <ul className="divide-y divide-[rgba(148,163,184,0.14)]">
                {EVIDENCE_ROWS.map((row) => (
                  <li key={row.skill} className="flex items-start gap-3 py-4">
                    <EvidenceRowIcon type={row.icon} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#f1f5f9]">{row.skill}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#cbd5e1] sm:text-[13px]">
                        {row.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="mt-auto border-t border-[rgba(148,163,184,0.18)] pt-4 font-mono text-[11px] leading-relaxed text-[#94a3b8]">
                Illustrative format · Available artifacts vary by assessment
              </p>
            </div>
          </div>
        </figure>

        {/* Three problem themes */}
        <div
          ref={themesRef}
          className="mt-10 grid grid-cols-1 gap-7 border-t border-[rgba(148,163,184,0.16)] pt-8 md:mt-12 md:grid-cols-3 md:gap-9 lg:pt-10"
        >
          {PROBLEM_POINTS.map((item, idx) => (
            <div
              key={item.index}
              data-revealed={String(isThemesRevealed)}
              className="editorial-reveal min-w-0"
              style={{ '--reveal-delay': `${idx * 70}ms` } as CSSProperties}
            >
              <div className="flex items-center gap-2.5">
                <span className="hp-meta font-semibold tabular-nums text-[#60a5fa]">
                  {item.index}
                </span>
                <span aria-hidden="true" className="h-px w-4 bg-[rgba(148,163,184,0.32)]" />
                <span className="hp-eyebrow text-[#cbd5e1]">
                  {item.label}
                </span>
              </div>
              <h3 className="hp-card-title mt-3 text-[#f1f5f9]">
                {item.title}
              </h3>
              <p className="hp-body mt-2 text-[#94a3b8]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
