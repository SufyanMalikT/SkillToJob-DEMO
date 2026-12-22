import { useId, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { useScrollReveal } from '../hooks/useScrollReveal';

type VisibilityMode = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE';
type SkillMatchMode = 'ALL' | 'ANY';

const VISIBILITY_OPTIONS: readonly {
  value: VisibilityMode;
  statusLabel: string;
  explanation: string;
}[] = [
  {
    value: 'PUBLIC',
    statusLabel: 'Discoverable to employers',
    explanation:
      'Eligible for employer talent discovery and sanitized read-only Skill Passport inspection by signed-in employers.',
  },
  {
    value: 'EMPLOYERS_ONLY',
    statusLabel: 'Discoverable to employers',
    explanation:
      'Visible only within authenticated employer discovery and read-only passport inspection workflows.',
  },
  {
    value: 'PRIVATE',
    statusLabel: 'Excluded from discovery',
    explanation:
      'Excluded from employer talent discovery and unavailable to add to new employer shortlists.',
  },
];

const SKILL_MATCH_OPTIONS: readonly {
  value: SkillMatchMode;
  explanation: string;
}[] = [
  {
    value: 'ALL',
    explanation:
      'ALL matches only eligible candidates with finalized verified evidence for every selected skill.',
  },
  {
    value: 'ANY',
    explanation:
      'ANY matches eligible candidates with finalized verified evidence for at least one selected skill.',
  },
];

const ILLUSTRATIVE_CANDIDATES = [
  {
    id: 'maya-patel',
    name: 'Maya Patel',
    initials: 'MP',
    headline: 'Full-Stack Engineer',
    availability: 'Open to opportunities',
    verifiedSkills: ['REST APIs', 'PostgreSQL'] as const,
    selfReportedSkills: ['Docker'] as const,
    verifiedMatchCount: 2,
  },
  {
    id: 'david-okafor',
    name: 'David Okafor',
    initials: 'DO',
    headline: 'Backend Developer',
    availability: 'Open to opportunities',
    verifiedSkills: ['REST APIs'] as const,
    selfReportedSkills: ['GraphQL'] as const,
    verifiedMatchCount: 1,
  },
] as const;

function ArrowRightIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 motion-reduce:transition-none"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function BookmarkIcon({ saved }: { saved: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill={saved ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M5.5 3.5h9a1 1 0 0 1 1 1v12l-5.5-3.25L4.5 16.5v-12a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function BoundaryPassIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4 shrink-0 text-[var(--sol-teal)]"
    >
      <path
        d="m4.5 10.25 3.25 3.25 7.75-7.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BoundaryBlockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4 shrink-0 text-[var(--sol-ink-muted)]"
    >
      <path
        d="M5.75 5.75 14.25 14.25M14.25 5.75l-8.5 8.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MarketplaceSection() {
  const [visibilityMode, setVisibilityMode] = useState<VisibilityMode>('EMPLOYERS_ONLY');
  const [skillMatchMode, setSkillMatchMode] = useState<SkillMatchMode>('ALL');
  const [savedIds, setSavedIds] = useState<string[]>(['maya-patel']);

  const visibilityNoteId = useId();
  const matchNoteId = useId();

  const { ref: introRef, isRevealed: isIntroRevealed } = useScrollReveal<HTMLDivElement>();
  const { ref: candidateRef, isRevealed: isCandidateRevealed } = useScrollReveal<HTMLDivElement>({
    threshold: 0.04,
  });
  const { ref: bridgeRef, isRevealed: isBridgeRevealed } = useScrollReveal<HTMLDivElement>({
    threshold: 0.04,
  });
  const { ref: employerRef, isRevealed: isEmployerRevealed } = useScrollReveal<HTMLDivElement>({
    threshold: 0.04,
  });

  const activeVisibility =
    VISIBILITY_OPTIONS.find((item) => item.value === visibilityMode) ?? VISIBILITY_OPTIONS[1];
  const activeMatch =
    SKILL_MATCH_OPTIONS.find((item) => item.value === skillMatchMode) ?? SKILL_MATCH_OPTIONS[0];

  function toggleShortlist(candidateId: string) {
    setSavedIds((current) =>
      current.includes(candidateId)
        ? current.filter((id) => id !== candidateId)
        : [...current, candidateId],
    );
  }

  return (
    <section
      aria-labelledby="marketplace-heading"
      className="editorial-light-band relative overflow-x-clip border-b"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        {/* Shared Marketplace Introduction */}
        <div
          ref={introRef}
          data-revealed={String(isIntroRevealed)}
          className="editorial-reveal max-w-3xl"
        >
          <p className="hp-eyebrow text-[var(--sol-violet)]">
            Two Sides · One Verified Record
          </p>

          <h2 id="marketplace-heading" className="hp-h2 mt-3.5">
            <span className="text-[var(--sol-ink)]">One passport.</span>{' '}
            <span className="mkt-headline-accent whitespace-nowrap">Two clear paths.</span>
          </h2>

          <p className="hp-lead mt-4 max-w-[56ch] text-[var(--sol-ink-secondary)]">
            Candidates build proof through assessments. Employers discover eligible talent using
            finalized verified evidence.
          </p>
        </div>

        {/* ── Candidate Experience (#for-candidates) ── */}
        <div id="for-candidates" className="mt-12 scroll-mt-24 lg:mt-14">
          <div
            ref={candidateRef}
            data-revealed={String(isCandidateRevealed)}
            className="editorial-reveal grid grid-cols-1 items-start gap-9 lg:grid-cols-12 lg:gap-12 xl:gap-14"
            style={{ '--reveal-delay': '40ms' } as CSSProperties}
          >
          {/* Candidate Narrative — Left on lg+ */}
          <div className="min-w-0 lg:col-span-5">
            <p className="hp-eyebrow text-[var(--sol-violet)]">
              For Candidates
            </p>

            <h3 className="hp-h3 mt-2.5 text-[var(--sol-ink)]">
              Turn practical work into portable proof.
            </h3>

            <p className="hp-body mt-3 text-[var(--sol-ink-secondary)]">
              One structured Skill Passport with explicit rules for evaluation and sharing.
            </p>

            <ul className="hp-body mt-5 divide-y divide-[var(--sol-line)] border-y border-[var(--sol-line)] text-[var(--sol-ink-secondary)]">
              <li className="py-2.5">
                Structured profile: experience, education, certifications, and portfolio links.
              </li>
              <li className="py-2.5">
                Declared skills stay{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-status-self-reported-fg">
                  SELF_REPORTED
                </span>{' '}
                until verified evidence exists.
              </li>
              <li className="py-2.5">
                Timed assessments:{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  MULTIPLE_CHOICE
                </span>
                ,{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  SHORT_ANSWER
                </span>
                , and{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  PRACTICAL_TEXT
                </span>
                .
              </li>
              <li className="py-2.5">
                MCQs are automatically scored (
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-blue)]">
                  AUTO_GRADED
                </span>
                ); written tasks use administrator rubric evaluation (
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-violet)]">
                  ADMIN_EVALUATED
                </span>
                ).
              </li>
              <li className="py-2.5">
                Passing evidence becomes{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-status-verified-fg">
                  VERIFIED
                </span>{' '}
                after retake-window finalization.
              </li>
              <li className="py-2.5">
                Visibility:{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  PUBLIC
                </span>
                ,{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  EMPLOYERS_ONLY
                </span>
                , or{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                  PRIVATE
                </span>
                .
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="group mkt-primary-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap sm:min-h-[42px]"
              >
                <span>Create Candidate Account</span>
                <ArrowRightIcon />
              </Link>
              <Link
                to="/login"
                className="mkt-secondary-btn inline-flex min-h-[44px] items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-semibold whitespace-nowrap sm:min-h-[42px]"
              >
                Sign In
              </Link>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--sol-ink-muted)]">
              Shared registration—select Candidate or Employer on signup.
            </p>
          </div>

          {/* Candidate Illustrative Visual — Right on lg+ */}
          <figure
            aria-labelledby="mkt-candidate-caption"
            className="min-w-0 lg:col-span-7"
          >
            <figcaption
              id="mkt-candidate-caption"
              className="mb-3 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="hp-eyebrow text-[var(--sol-ink)]">
                Candidate Skill Passport
              </span>
              <span className="hp-meta text-[var(--sol-ink-muted)]">
                Illustrative preview · Not live candidate data
              </span>
            </figcaption>

            <div className="mkt-sheet relative overflow-hidden rounded-2xl border">
              <div
                aria-hidden="true"
                className="mkt-candidate-accent-bar absolute inset-x-0 top-0 h-[2px]"
              />

              {/* Compact profile header */}
              <div className="border-b border-[var(--sol-line)] bg-[var(--sol-surface-soft)] px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="mkt-monogram-candidate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold tracking-tight"
                    >
                      ER
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold tracking-[-0.015em] text-[var(--sol-ink)]">
                        Elena Rao
                      </p>
                      <p className="text-xs text-[var(--sol-ink-secondary)]">
                        Backend Engineer · Sample Profile
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--sol-ink-muted)]">
                    Illustrative record
                  </span>
                </div>

                <ul
                  aria-label="Structured profile fields"
                  className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--sol-ink-muted)]"
                >
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Experience</span>
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Education</span>
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Certifications</span>
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Portfolio / GitHub / LinkedIn</span>
                  </li>
                </ul>
              </div>

              {/* Clearly separated VERIFIED skills area */}
              <div className="border-b border-[var(--sol-line)] px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-status-verified-fg">
                    Verified Skills
                  </p>
                  <span className="text-xs text-[var(--sol-ink-muted)]">
                    Finalized after retake window
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-[var(--sol-line)]">
                  <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--sol-ink)]">
                        REST API Design
                      </p>
                      <p className="text-xs text-[var(--sol-ink-muted)]">
                        Evaluation source:{' '}
                        <span className="font-mono text-[11px] whitespace-nowrap text-[var(--sol-ink-secondary)]">
                          ADMIN_EVALUATED
                        </span>
                      </p>
                    </div>
                    <Badge variant="verified" className="font-mono text-[11px] whitespace-nowrap">
                      VERIFIED
                    </Badge>
                  </li>
                  <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--sol-ink)]">
                        SQL Query Indexing
                      </p>
                      <p className="text-xs text-[var(--sol-ink-muted)]">
                        Evaluation source:{' '}
                        <span className="font-mono text-[11px] whitespace-nowrap text-[var(--sol-ink-secondary)]">
                          AUTO_GRADED
                        </span>
                      </p>
                    </div>
                    <Badge variant="verified" className="font-mono text-[11px] whitespace-nowrap">
                      VERIFIED
                    </Badge>
                  </li>
                </ul>
              </div>

              {/* Clearly separated SELF_REPORTED skills area */}
              <div className="border-b border-[var(--sol-line)] px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-status-self-reported-fg">
                    Self-Reported Declarations
                  </p>
                  <span className="text-xs text-[var(--sol-ink-muted)]">
                    Unverified catalog entries
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-[var(--sol-line)]">
                  <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--sol-ink)]">
                        Kubernetes Operations
                      </p>
                      <p className="text-xs text-[var(--sol-ink-muted)]">
                        Declared from shared skill catalog
                      </p>
                    </div>
                    <Badge variant="self-reported" className="font-mono text-[11px] whitespace-nowrap">
                      SELF_REPORTED
                    </Badge>
                  </li>
                  <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--sol-ink)]">
                        Distributed Tracing
                      </p>
                      <p className="text-xs text-[var(--sol-ink-muted)]">
                        No finalized assessment evidence attached
                      </p>
                    </div>
                    <Badge variant="self-reported" className="font-mono text-[11px] whitespace-nowrap">
                      SELF_REPORTED
                    </Badge>
                  </li>
                </ul>
              </div>

              {/* Interactive profile visibility preview (local React state only) */}
              <div className="bg-[var(--sol-surface-soft)] px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--sol-ink)]">
                    Visibility Preview
                  </span>
                  <span className="font-mono text-[11px] text-[var(--sol-ink-muted)]">
                    Interactive sample · No setting saved
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Preview profile visibility setting"
                  aria-describedby={visibilityNoteId}
                  className="mt-3 flex flex-wrap gap-1.5"
                >
                  {VISIBILITY_OPTIONS.map((option) => {
                    const isSelected = option.value === visibilityMode;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setVisibilityMode(option.value)}
                        className={`mkt-segment-btn inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap sm:min-h-[38px] ${
                          isSelected ? 'mkt-segment-btn-active' : ''
                        }`}
                      >
                        {option.value}
                      </button>
                    );
                  })}
                </div>

                <p
                  id={visibilityNoteId}
                  aria-live="polite"
                  className="mt-3 text-xs leading-relaxed text-[var(--sol-ink-secondary)]"
                >
                  <span className="font-semibold text-[var(--sol-ink)]">
                    {activeVisibility.statusLabel}:
                  </span>{' '}
                  {activeVisibility.explanation}
                </p>
              </div>
            </div>
          </figure>
          </div>
        </div>

        {/* ── Shared Skill Passport Boundary Bridge ── */}
        <div
          ref={bridgeRef}
          data-revealed={String(isBridgeRevealed)}
          className="editorial-reveal relative my-10 sm:my-12 lg:my-14"
          style={{ '--reveal-delay': '60ms' } as CSSProperties}
        >
          {/* Editorial hairline connector */}
          <div className="relative flex flex-col items-center">
            <span aria-hidden="true" className="mkt-bridge-stem-vertical h-6 lg:hidden" />

            <div className="flex w-full items-center gap-4">
              <span aria-hidden="true" className="mkt-bridge-line-left hidden flex-1 lg:block" />
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="mkt-bridge-diamond" />
                <p className="hp-eyebrow text-[var(--sol-ink)]">
                  Shared Skill Passport Boundary
                </p>
                <span aria-hidden="true" className="mkt-bridge-diamond" />
              </div>
              <span aria-hidden="true" className="mkt-bridge-line-right hidden flex-1 lg:block" />
            </div>

            <div className="mt-5 grid w-full max-w-5xl grid-cols-1 gap-5 border-y border-[var(--sol-line)] py-5 md:grid-cols-2 md:gap-0 md:divide-x md:divide-[var(--sol-line)]">
              <div className="md:pr-8">
                <p className="hp-eyebrow text-[var(--sol-teal)]">
                  Passes into discovery
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[var(--sol-ink-secondary)] sm:text-[13px]">
                  <li className="flex items-start gap-2">
                    <BoundaryPassIcon />
                    <span>
                      Finalized{' '}
                      <span className="hp-meta font-medium whitespace-nowrap text-status-verified-fg">
                        VERIFIED
                      </span>{' '}
                      evidence (score, threshold, source, dates).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <BoundaryPassIcon />
                    <span>
                      Labelled{' '}
                      <span className="hp-meta font-medium whitespace-nowrap text-status-self-reported-fg">
                        SELF_REPORTED
                      </span>{' '}
                      declarations, kept separate.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="border-t border-[var(--sol-line)] pt-4 md:border-t-0 md:pt-0 md:pl-8">
                <p className="hp-eyebrow text-[var(--sol-ink-muted)]">
                  Excluded from discovery
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[var(--sol-ink-secondary)] sm:text-[13px]">
                  <li className="flex items-start gap-2">
                    <BoundaryBlockIcon />
                    <span>
                      <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-ink)]">
                        PRIVATE
                      </span>{' '}
                      profiles, inactive accounts, and profileless accounts.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <BoundaryBlockIcon />
                    <span>
                      Unfinalized results and open retake windows.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <p className="mt-3 max-w-3xl text-center text-xs leading-relaxed text-[var(--sol-ink-muted)]">
              Employers never see raw answers, reviewer notes, or rubric criteria.
            </p>

            <span aria-hidden="true" className="mkt-bridge-stem-vertical mt-3 h-6 lg:hidden" />
          </div>
        </div>

        {/* ── Employer Experience (#for-employers) ── */}
        <div id="for-employers" className="scroll-mt-24">
          <div
            ref={employerRef}
            data-revealed={String(isEmployerRevealed)}
            className="editorial-reveal grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16"
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
          >
          {/* Employer Illustrative Visual — Second on mobile/tablet, Left on lg+ */}
          <figure
            aria-labelledby="mkt-employer-caption"
            className="order-2 min-w-0 lg:order-1 lg:col-span-7"
          >
            <figcaption
              id="mkt-employer-caption"
              className="mb-3 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="hp-eyebrow text-[var(--sol-ink)]">
                Talent Discovery Preview
              </span>
              <span className="hp-meta text-[var(--sol-ink-muted)]">
                Illustrative preview · Not live candidate data
              </span>
            </figcaption>

            <div className="mkt-sheet relative overflow-hidden rounded-2xl border">
              <div
                aria-hidden="true"
                className="mkt-employer-accent-bar absolute inset-x-0 top-0 h-[2px]"
              />

              {/* Compact search / filter header */}
              <div className="border-b border-[var(--sol-line)] bg-[var(--sol-surface-soft)] px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--sol-ink-muted)]">
                      Selected verified skill filters
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[var(--sol-ink)]">
                      <span className="whitespace-nowrap">REST APIs</span>
                      <span aria-hidden="true" className="text-[var(--sol-ink-muted)]">
                        ·
                      </span>
                      <span className="whitespace-nowrap">PostgreSQL</span>
                    </p>
                  </div>

                  {/* Interactive ALL / ANY match-mode selector */}
                  <div
                    role="group"
                    aria-label="Verified skill match mode"
                    aria-describedby={matchNoteId}
                    className="flex items-center gap-1.5"
                  >
                    {SKILL_MATCH_OPTIONS.map((option) => {
                      const isSelected = option.value === skillMatchMode;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSkillMatchMode(option.value)}
                          className={`mkt-segment-btn inline-flex min-h-[44px] min-w-[52px] items-center justify-center rounded-lg border px-3 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap sm:min-h-[38px] ${
                            isSelected ? 'mkt-segment-btn-active-blue' : ''
                          }`}
                        >
                          {option.value}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty, experience, and availability cues */}
                <ul
                  aria-label="Additional discovery filter cues"
                  className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sol-line)] pt-3 text-xs text-[var(--sol-ink-muted)]"
                >
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Difficulty: Intermediate</span>
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Min experience filter</span>
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[var(--sol-line-strong)]" />
                    <span>Availability: Open</span>
                  </li>
                </ul>

                <p
                  id={matchNoteId}
                  aria-live="polite"
                  className="mt-2 text-xs leading-relaxed text-[var(--sol-ink-secondary)]"
                >
                  {activeMatch.explanation}
                </p>
              </div>

              {/* Two illustrative candidate summary rows */}
              <ul className="divide-y divide-[var(--sol-line)]">
                {ILLUSTRATIVE_CANDIDATES.map((candidate) => {
                  const isSaved = savedIds.includes(candidate.id);
                  const isAllMode = skillMatchMode === 'ALL';
                  const matchesCurrentMode = isAllMode
                    ? candidate.verifiedMatchCount === 2
                    : candidate.verifiedMatchCount >= 1;

                  return (
                    <li
                      key={candidate.id}
                      className={`px-4 py-4 transition-colors duration-150 sm:px-6 ${
                        matchesCurrentMode ? '' : 'mkt-row-dimmed'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            aria-hidden="true"
                            className="mkt-monogram-employer flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold tracking-tight"
                          >
                            {candidate.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold tracking-[-0.015em] text-[var(--sol-ink)]">
                              {candidate.name}
                            </p>
                            <p className="text-xs text-[var(--sol-ink-muted)]">
                              {candidate.headline} · {candidate.availability}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-pressed={isSaved}
                          aria-label={
                            isSaved
                              ? `Remove ${candidate.name} from illustrative shortlist`
                              : `Save ${candidate.name} to illustrative shortlist`
                          }
                          onClick={() => toggleShortlist(candidate.id)}
                          className={`mkt-shortlist-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap sm:min-h-[38px] ${
                            isSaved ? 'mkt-shortlist-btn-saved' : ''
                          }`}
                        >
                          <BookmarkIcon saved={isSaved} />
                          <span>{isSaved ? 'Shortlisted' : 'Shortlist'}</span>
                        </button>
                      </div>

                      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-status-verified-fg">
                            Verified
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[var(--sol-ink)]">
                            {candidate.verifiedSkills.map((skill, idx) => (
                              <span key={skill} className="inline-flex items-center gap-2">
                                {idx > 0 && (
                                  <span aria-hidden="true" className="text-[var(--sol-ink-muted)]">
                                    ·
                                  </span>
                                )}
                                <span className="whitespace-nowrap">{skill}</span>
                              </span>
                            ))}
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-status-self-reported-fg">
                            Self-Reported
                          </p>
                          <p className="mt-1 text-xs text-[var(--sol-ink-secondary)]">
                            {candidate.selfReportedSkills.join(' · ')}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 font-mono text-[11px] text-[var(--sol-ink-muted)]">
                        {matchesCurrentMode
                          ? isAllMode
                            ? 'Matches ALL filter · Both selected skills verified'
                            : 'Matches ANY filter · Verified evidence present'
                          : 'Excluded in ALL mode · Only 1 of 2 selected skills verified'}
                      </p>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-[var(--sol-line)] bg-[var(--sol-surface-soft)] px-4 py-2.5 sm:px-6">
                <p className="text-xs leading-relaxed text-[var(--sol-ink-muted)]">
                  Sanitized read-only passport view: final scores, passing thresholds, source, and
                  dates.
                </p>
              </div>
            </div>
          </figure>

          {/* Employer Narrative — First on mobile/tablet, Right on lg+ */}
          <div className="order-1 min-w-0 lg:order-2 lg:col-span-5">
            <p className="hp-eyebrow text-[var(--sol-blue)]">
              For Employers
            </p>

            <h3 className="hp-h3 mt-2.5 text-[var(--sol-ink)]">
              Evaluate evidence before the first call.
            </h3>

            <p className="hp-body mt-3 text-[var(--sol-ink-secondary)]">
              Filter eligible candidates on finalized verified evidence and keep picks organized.
            </p>

            <ul className="hp-body mt-5 divide-y divide-[var(--sol-line)] border-y border-[var(--sol-line)] text-[var(--sol-ink-secondary)]">
              <li className="py-2.5">
                Filter verified skills using{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-blue)]">
                  ALL
                </span>{' '}
                or{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-blue)]">
                  ANY
                </span>{' '}
                matching.
              </li>
              <li className="py-2.5">
                Narrow by difficulty, minimum experience, and availability.
              </li>
              <li className="py-2.5">
                Inspect read-only passports separating{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-status-verified-fg">
                  VERIFIED
                </span>{' '}
                from{' '}
                <span className="hp-meta font-medium whitespace-nowrap text-status-self-reported-fg">
                  SELF_REPORTED
                </span>
                .
              </li>
              <li className="py-2.5">
                Check final scores, passing thresholds, source (
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-blue)]">
                  AUTO_GRADED
                </span>
                /
                <span className="hp-meta font-medium whitespace-nowrap text-[var(--sol-violet)]">
                  ADMIN_EVALUATED
                </span>
                ), and dates.
              </li>
              <li className="py-2.5">
                Save candidates to a personal, employer-owned shortlist.
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="group mkt-primary-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap sm:min-h-[42px]"
              >
                <span>Create Employer Account</span>
                <ArrowRightIcon />
              </Link>
              <Link
                to="/login"
                className="mkt-secondary-btn inline-flex min-h-[44px] items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-semibold whitespace-nowrap sm:min-h-[42px]"
              >
                Sign In
              </Link>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--sol-ink-muted)]">
              Shared registration—choose Candidate or Employer on signup.
            </p>
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}
