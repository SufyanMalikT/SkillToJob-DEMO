import type { CSSProperties } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';

const TRUST_PRINCIPLES = [
  {
    number: '01',
    title: 'Explicit verification status',
    body: (
      <>
        Only{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#fcd34d]">
          SELF_REPORTED
        </span>{' '}
        and{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#5eead4]">
          VERIFIED
        </span>{' '}
        exist—no intermediate tiers.
      </>
    ),
  },
  {
    number: '02',
    title: 'Two evaluation paths',
    body: (
      <>
        MCQs can receive{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#93c5fd]">
          AUTO_GRADED
        </span>{' '}
        scoring; written tasks receive{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#c4b5fd]">
          ADMIN_EVALUATED
        </span>{' '}
        rubric review.
      </>
    ),
  },
  {
    number: '03',
    title: 'Retake-window finalization',
    body: (
      <>
        Passing results stay withheld while retake windows remain open and finalize only after
        they close.
      </>
    ),
  },
  {
    number: '04',
    title: 'Defined employer access',
    body: (
      <>
        Eligible{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#e2e8f0]">PUBLIC</span> and{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#e2e8f0]">
          EMPLOYERS_ONLY
        </span>{' '}
        profiles are discoverable.{' '}
        <span className="hp-meta font-medium whitespace-nowrap text-[#e2e8f0]">PRIVATE</span>,
        inactive, and profileless accounts—plus raw answers and reviewer notes—are excluded.
      </>
    ),
  },
] as const;

const POLICY_ROWS = [
  {
    dimension: 'Skill status',
    visibleTitle: 'Binary status distinction',
    visibleItems: [
      <>
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#5eead4]">
          VERIFIED
        </span>{' '}
        and{' '}
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#fcd34d]">
          SELF_REPORTED
        </span>{' '}
        status distinctions kept separate.
      </>,
    ],
    withheldItems: [
      <>No intermediate tier or unverified declaration promoted to verified.</>,
    ],
  },
  {
    dimension: 'Evaluation record',
    visibleTitle: 'Sanitized evidence summary',
    visibleItems: [
      <>Assessment title and difficulty.</>,
      <>
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#93c5fd]">
          AUTO_GRADED
        </span>{' '}
        or{' '}
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#c4b5fd]">
          ADMIN_EVALUATED
        </span>{' '}
        source.
      </>,
      <>Final score, passing threshold, and relevant dates.</>,
    ],
    withheldItems: [
      <>Raw answers.</>,
      <>Reviewer notes.</>,
      <>Criterion-level rubric breakdowns.</>,
    ],
  },
  {
    dimension: 'Disclosure & access',
    visibleTitle: 'Eligible finalized records',
    visibleItems: [
      <>Eligible finalized passing evidence on eligible profiles.</>,
    ],
    withheldItems: [
      <>
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#cbd5e1]">
          WITHHELD_RETAKES_OPEN
        </span>{' '}
        results.
      </>,
      <>Pending or unfinalized evidence.</>,
      <>
        <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#cbd5e1]">
          PRIVATE
        </span>{' '}
        profiles and inactive accounts.
      </>,
    ],
  },
] as const;

function CheckCircleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 18"
      fill="none"
      className="mt-0.5 h-4 w-4 shrink-0 text-[#2dd4bf]"
    >
      <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.35" strokeOpacity="0.55" />
      <path
        d="m5.8 9.2 2.15 2.15 4.3-4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockDashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 18"
      fill="none"
      className="mt-0.5 h-4 w-4 shrink-0 text-[#94a3b8]"
    >
      <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.35" strokeOpacity="0.45" />
      <path d="M6 9h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function TrustSection() {
  const { ref: headerRef, isRevealed: isHeaderRevealed } = useScrollReveal<HTMLDivElement>();
  const { ref: bodyRef, isRevealed: isBodyRevealed } = useScrollReveal<HTMLDivElement>({
    threshold: 0.04,
  });

  return (
    <section
      id="trust"
      aria-labelledby="trust-heading"
      className="editorial-dark-band relative scroll-mt-24 overflow-x-clip border-b"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        {/* Editorial header */}
        <div
          ref={headerRef}
          data-revealed={String(isHeaderRevealed)}
          className="editorial-reveal max-w-3xl"
        >
          <p className="hp-eyebrow text-[#a78bfa]">
            Trust &amp; Verification
          </p>

          <h2 id="trust-heading" className="hp-h2 mt-3.5">
            <span className="text-[#f1f5f9]">Clear rules.</span>{' '}
            <span className="trust-headline-accent whitespace-nowrap">Nothing implied.</span>
          </h2>

          <p className="hp-lead mt-4 max-w-[58ch] text-[#cbd5e1]">
            Every skill carries one status—
            <span className="font-mono text-[13px] font-medium whitespace-nowrap text-[#fcd34d]">
              SELF_REPORTED
            </span>{' '}
            or{' '}
            <span className="font-mono text-[13px] font-medium whitespace-nowrap text-[#5eead4]">
              VERIFIED
            </span>
            —backed by clear evaluation and access boundaries.
          </p>
        </div>

        {/* Asymmetric two-column editorial layout */}
        <div
          ref={bodyRef}
          data-revealed={String(isBodyRevealed)}
          className="editorial-reveal mt-10 grid grid-cols-1 items-start gap-10 lg:mt-12 lg:grid-cols-12 lg:gap-12 xl:gap-14"
          style={{ '--reveal-delay': '60ms' } as CSSProperties}
        >
          {/* Left column: Four Principles */}
          <ol
            aria-label="Four verification and access principles"
            className="divide-y divide-[rgba(148,163,184,0.16)] border-y border-[rgba(148,163,184,0.16)] lg:col-span-5"
          >
            {TRUST_PRINCIPLES.map((item) => (
              <li key={item.number} className="py-4 sm:py-5">
                <div className="flex items-baseline gap-3">
                  <span className="hp-meta font-semibold tabular-nums tracking-[0.08em] text-[#60a5fa]">
                    {item.number}
                  </span>
                  <span aria-hidden="true" className="text-[#94a3b8]">
                    —
                  </span>
                  <h3 className="hp-card-title text-[#f1f5f9]">
                    {item.title}
                  </h3>
                </div>
                <p className="hp-body mt-2 text-[#cbd5e1]">{item.body}</p>
              </li>
            ))}
          </ol>

          {/* Right column: Illustrative Policy Matrix */}
          <figure
            aria-labelledby="trust-matrix-caption"
            className="min-w-0 lg:col-span-7"
          >
            <figcaption
              id="trust-matrix-caption"
              className="mb-3 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="hp-eyebrow text-[#f1f5f9]">
                Employer Passport Policy Matrix
              </span>
              <span className="hp-meta text-[#94a3b8]">
                Illustrative policy summary · Not live data
              </span>
            </figcaption>

            <div className="trust-matrix relative overflow-hidden rounded-2xl border">
              <div
                aria-hidden="true"
                className="trust-matrix-accent-bar absolute inset-x-0 top-0 h-[2px]"
              />

              {/* Column header (shown md+) */}
              <div className="hidden grid-cols-12 border-b border-[rgba(148,163,184,0.16)] bg-[rgba(15,23,42,0.55)] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] md:grid">
                <span className="col-span-3 font-mono text-[#94a3b8]">Dimension</span>
                <span className="col-span-5 font-mono text-[#5eead4]">
                  What employers can see
                </span>
                <span className="col-span-4 font-mono text-[#cbd5e1]">
                  Withheld or private
                </span>
              </div>

              {/* Three logical rows */}
              <div className="divide-y divide-[rgba(148,163,184,0.14)]">
                {POLICY_ROWS.map((row) => (
                  <div
                    key={row.dimension}
                    className="grid grid-cols-1 gap-4 px-4 py-5 sm:px-5 md:grid-cols-12 md:gap-5"
                  >
                    <div className="md:col-span-3">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#a78bfa]">
                        {row.dimension}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#94a3b8]">
                        {row.visibleTitle}
                      </p>
                    </div>

                    <div className="min-w-0 md:col-span-5">
                      <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5eead4] md:hidden">
                        What employers can see
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-[#e2e8f0] sm:text-[13px]">
                        {row.visibleItems.map((content, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircleIcon />
                            <span>{content}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="min-w-0 border-t border-[rgba(148,163,184,0.12)] pt-3.5 md:col-span-4 md:border-t-0 md:border-l md:border-[rgba(148,163,184,0.12)] md:pt-0 md:pl-5">
                      <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#cbd5e1] md:hidden">
                        Withheld or private
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-[#94a3b8] sm:text-[13px]">
                        {row.withheldItems.map((content, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <LockDashIcon />
                            <span>{content}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </figure>
        </div>

        {/* Honest-scope footer strip */}
        <ul
          aria-label="Platform scope boundaries"
          className="hp-meta mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[rgba(148,163,184,0.16)] pt-5 text-[#94a3b8]"
        >
          <li className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a78bfa]" />
            <span>No AI grading</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#60a5fa]" />
            <span>No guaranteed interviews or hiring</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2dd4bf]" />
            <span>Self-reported declarations are not promoted to verified evidence</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
