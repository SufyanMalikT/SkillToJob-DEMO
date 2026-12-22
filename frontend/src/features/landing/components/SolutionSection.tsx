import { useId, useState, type CSSProperties } from 'react';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { useScrollReveal } from '../hooks/useScrollReveal';

type CompetencyId = 'rest-api' | 'postgres' | 'containers';

interface CompetencyRecord {
  id: CompetencyId;
  skill: string;
  category: string;
  badgeVariant: BadgeVariant;
  badgeLabel: string;
  sourceNote: string;
  description: string;
  accentClass: string;
  evidence: {
    hasEvidence: boolean;
    assessmentTitle: string;
    difficulty: string;
    evaluationSource: string;
    recordedDate: string;
    passingThreshold: string;
    summaryNote: string;
  };
}

const PROGRESSION_STAGES = [
  {
    step: '01',
    title: 'Declared',
    description: 'Skills picked from the shared catalog start self-reported.',
  },
  {
    step: '02',
    title: 'Assessed',
    description: 'Objective MCQs auto-score; written tasks receive admin rubric review.',
  },
  {
    step: '03',
    title: 'Verified',
    description: 'Passing evidence attaches only after retake-window finalization.',
  },
] as const;

const SAMPLE_COMPETENCIES: readonly CompetencyRecord[] = [
  {
    id: 'rest-api',
    skill: 'REST API Architecture',
    category: 'Backend Engineering',
    badgeVariant: 'verified',
    badgeLabel: 'Verified',
    sourceNote: 'Admin Evaluated',
    description: 'Reviewed against an administrator rubric.',
    accentClass: 'solution-row-verified',
    evidence: {
      hasEvidence: true,
      assessmentTitle: 'Illustrative: REST API Design Practical',
      difficulty: 'Intermediate (sample)',
      evaluationSource: 'Admin Evaluated (rubric review)',
      recordedDate: 'Recorded upon finalization (no live timestamp)',
      passingThreshold: 'Passing threshold applied (sample)',
      summaryNote: 'Sample metadata showing finalized rubric-reviewed evidence.',
    },
  },
  {
    id: 'postgres',
    skill: 'PostgreSQL Query Tuning',
    category: 'Data Systems',
    badgeVariant: 'evidence',
    badgeLabel: 'Auto-Graded',
    sourceNote: 'Evaluation source',
    description:
      'Auto-Graded marks the evaluation source, not a separate verification tier.',
    accentClass: 'solution-row-assessed',
    evidence: {
      hasEvidence: true,
      assessmentTitle: 'Illustrative: PostgreSQL Query Optimization Quiz',
      difficulty: 'Intermediate (sample)',
      evaluationSource: 'Auto-Graded (objective MCQ scoring)',
      recordedDate: 'Recorded upon finalization (no live timestamp)',
      passingThreshold: 'Passing threshold applied (sample)',
      summaryNote: 'Finalized passing MCQs appear as verified with an Auto-Graded source.',
    },
  },
  {
    id: 'containers',
    skill: 'Container Orchestration',
    category: 'Infrastructure',
    badgeVariant: 'self-reported',
    badgeLabel: 'Self-Reported',
    sourceNote: 'Candidate-declared',
    description: 'No finalized assessment evidence recorded.',
    accentClass: 'solution-row-self',
    evidence: {
      hasEvidence: false,
      assessmentTitle: '—',
      difficulty: '—',
      evaluationSource: 'None recorded',
      recordedDate: '—',
      passingThreshold: '—',
      summaryNote:
        'Declared skills stay distinct from verified records until passing evidence finalizes.',
    },
  },
];

function InspectArrowIcon({ isSelected }: { isSelected: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
        isSelected
          ? 'translate-x-0.5 text-[var(--sol-blue)]'
          : 'text-[var(--sol-ink-muted)] group-hover:translate-x-0.5'
      }`}
    >
      <path
        d="M6 3.75 10.25 8 6 12.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockEyeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5 shrink-0 text-[var(--sol-ink-muted)]"
    >
      <path
        d="M1.75 8S4.2 3.75 8 3.75 14.25 8 14.25 8 11.8 12.25 8 12.25 1.75 8 1.75 8Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8" r="1.85" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function EvidenceHeaderIcon({ hasEvidence }: { hasEvidence: boolean }) {
  if (!hasEvidence) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="h-4 w-4 shrink-0 text-status-self-reported-fg"
      >
        <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
        <path
          d="M8 5.25v3.25M8 10.85h.01"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-4 w-4 shrink-0 text-[var(--sol-teal)]"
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

export function SolutionSection() {
  const [selectedId, setSelectedId] = useState<CompetencyId>('rest-api');
  const inspectorId = useId();
  const inspectorHeadingId = useId();

  const { ref: narrativeRef, isRevealed: isNarrativeRevealed } = useScrollReveal<HTMLDivElement>();
  const { ref: visualRef, isRevealed: isVisualRevealed } = useScrollReveal<HTMLElement>({
    threshold: 0.04,
  });

  const selected =
    SAMPLE_COMPETENCIES.find((item) => item.id === selectedId) ?? SAMPLE_COMPETENCIES[0];

  return (
    <section
      id="the-solution"
      aria-labelledby="solution-heading"
      className="editorial-light-band relative scroll-mt-16 overflow-x-clip border-b"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          {/* Narrative Column (5 cols on lg+) */}
          <div
            ref={narrativeRef}
            data-revealed={String(isNarrativeRevealed)}
            className="editorial-reveal min-w-0 lg:col-span-5"
          >
            <p className="hp-eyebrow text-[var(--sol-violet)]">
              The Solution
            </p>

            <h2
              id="solution-heading"
              className="hp-h2 mt-4"
            >
              <span className="block text-[var(--sol-ink)]">One passport.</span>
              <span className="solution-headline-accent mt-1 block">
                Proof behind every skill.
              </span>
            </h2>

            <p className="hp-lead mt-4 text-[var(--sol-ink-secondary)]">
              Profiles, assessments, and finalized verification records live in one transparent Skill
              Passport governed by profile visibility.
            </p>

            {/* Three-stage vertical progression rail */}
            <ol
              aria-label="Skill verification progression"
              className="solution-progression-rail mt-8 space-y-5"
            >
              {PROGRESSION_STAGES.map((stage, index) => (
                <li key={stage.step} className="relative pl-8">
                  {index < PROGRESSION_STAGES.length - 1 && (
                    <span aria-hidden="true" className="solution-progression-line" />
                  )}
                  <span
                    aria-hidden="true"
                    className={`solution-progression-dot ${
                      stage.step === '03'
                        ? 'solution-progression-dot-verified'
                        : stage.step === '02'
                          ? 'solution-progression-dot-assessed'
                          : 'solution-progression-dot-declared'
                    }`}
                  />
                  <div className="flex items-baseline gap-2.5">
                    <span className="hp-meta font-semibold tabular-nums text-[var(--sol-blue)]">
                      {stage.step}
                    </span>
                    <span aria-hidden="true" className="text-[var(--sol-ink-muted)]">
                      —
                    </span>
                    <h3 className="hp-card-title text-[var(--sol-ink)]">
                      {stage.title}
                    </h3>
                  </div>
                  <p className="hp-body mt-1 text-[var(--sol-ink-secondary)]">
                    {stage.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {/* Interactive Skill Passport Showcase (7 cols on lg+) */}
          <figure
            ref={visualRef}
            data-revealed={String(isVisualRevealed)}
            aria-labelledby="solution-passport-caption"
            className="editorial-reveal min-w-0 lg:col-span-7"
            style={{ '--reveal-delay': '100ms' } as CSSProperties}
          >
            <figcaption
              id="solution-passport-caption"
              className="mb-4 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sol-ink)]">
                Example Skill Passport Record
              </span>
              <span className="font-mono text-[11px] text-[var(--sol-ink-muted)]">
                Illustrative sample — not a live candidate record
              </span>
            </figcaption>

            {/* Wrapper keeps evidence layer cleanly stacked on <lg and subtly offset on xl+ */}
            <div className="relative flex flex-col gap-4 lg:gap-5">
              {/* Primary Skill Passport sheet */}
              <div className="solution-passport-sheet relative overflow-hidden rounded-2xl border">
                <div
                  aria-hidden="true"
                  className="solution-accent-bar absolute inset-x-0 top-0 h-[2px]"
                />

                {/* Passport header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sol-line)] bg-[var(--sol-surface-soft)] px-5 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="solution-monogram flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold tracking-tight"
                    >
                      SC
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold tracking-[-0.015em] text-[var(--sol-ink)]">
                        Sample Candidate
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[var(--sol-ink-muted)]">
                        <span>Visibility: Employers Only</span>
                        <span aria-hidden="true" className="hidden sm:inline">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <LockEyeIcon />
                          Read-only view
                        </span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--sol-ink-muted)]">
                    Select a skill
                  </span>
                </div>

                {/* Selectable competency rows */}
                <div
                  role="group"
                  aria-label="Sample competency rows — select to inspect illustrative evidence details"
                  className="divide-y divide-[var(--sol-line)]"
                >
                  {SAMPLE_COMPETENCIES.map((item) => {
                    const isSelected = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isSelected}
                        aria-controls={inspectorId}
                        onClick={() => setSelectedId(item.id)}
                        className={`solution-competency-row group flex w-full min-w-0 items-start justify-between gap-3 px-5 py-4 text-left sm:px-6 sm:py-5 ${item.accentClass} ${
                          isSelected ? 'solution-competency-row-selected' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            <span className="text-sm font-semibold tracking-[-0.01em] text-[var(--sol-ink)] sm:text-[15px]">
                              {item.skill}
                            </span>
                            <span className="text-xs text-[var(--sol-ink-muted)]">
                              {item.category}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--sol-ink-secondary)] sm:text-[13px]">
                            {item.description}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <Badge variant={item.badgeVariant}>{item.badgeLabel}</Badge>
                            <span className="font-mono text-[11px] text-[var(--sol-ink-muted)]">
                              {item.sourceNote}
                            </span>
                          </div>
                        </div>

                        <div className="mt-1 flex shrink-0 items-center">
                          <InspectArrowIcon isSelected={isSelected} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single secondary evidence inspector panel (normal flow; subtle desktop offset) */}
              <div
                id={inspectorId}
                role="region"
                aria-labelledby={inspectorHeadingId}
                aria-live="polite"
                className="solution-evidence-layer rounded-2xl border p-5 sm:p-6 lg:ml-8"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sol-line)] pb-3.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5">
                      <EvidenceHeaderIcon hasEvidence={selected.evidence.hasEvidence} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--sol-ink-muted)]">
                        Evidence Inspector · Illustrative metadata
                      </p>
                      <h3
                        id={inspectorHeadingId}
                        className="mt-0.5 text-sm font-semibold tracking-[-0.01em] text-[var(--sol-ink)] sm:text-[15px]"
                      >
                        {selected.skill}
                      </h3>
                    </div>
                  </div>

                  <Badge variant={selected.badgeVariant}>{selected.badgeLabel}</Badge>
                </div>

                {selected.evidence.hasEvidence ? (
                  <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                    <div className="min-w-0">
                      <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--sol-ink-muted)]">
                        Assessment title
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-relaxed text-[var(--sol-ink)] sm:text-[13px]">
                        {selected.evidence.assessmentTitle}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--sol-ink-muted)]">
                        Difficulty
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-relaxed text-[var(--sol-ink)] sm:text-[13px]">
                        {selected.evidence.difficulty}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--sol-ink-muted)]">
                        Evaluation source
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-relaxed text-[var(--sol-ink)] sm:text-[13px]">
                        {selected.evidence.evaluationSource}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--sol-ink-muted)]">
                        Submission / verification date
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-relaxed text-[var(--sol-ink)] sm:text-[13px]">
                        {selected.evidence.recordedDate}
                      </dd>
                    </div>
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--sol-ink-muted)]">
                        Passing threshold
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-relaxed text-[var(--sol-ink)] sm:text-[13px]">
                        {selected.evidence.passingThreshold}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <div className="mt-4 rounded-xl border border-dashed border-status-self-reported-border bg-status-self-reported-bg/60 px-4 py-3.5">
                    <p className="text-sm font-medium text-status-self-reported-fg">
                      No assessment evidence recorded in this example.
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--sol-ink-secondary)]">
                      {selected.evidence.summaryNote}
                    </p>
                  </div>
                )}

                {selected.evidence.hasEvidence && (
                  <p className="mt-4 border-t border-[var(--sol-line)] pt-3 text-xs leading-relaxed text-[var(--sol-ink-muted)]">
                    {selected.evidence.summaryNote}
                  </p>
                )}
              </div>
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}
