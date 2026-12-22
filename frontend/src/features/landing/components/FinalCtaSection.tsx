import { Link } from 'react-router-dom';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface FinalCtaSectionProps {
  isAuthenticated: boolean;
  primaryHref: string;
  primaryLabel: string;
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 motion-reduce:transition-none"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function PassportMotif() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 280"
      fill="none"
      className="pointer-events-none h-full w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="cta-arc-grad" x1="40" y1="24" x2="380" y2="256" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6d28d9" stopOpacity="0.45" />
          <stop offset="0.52" stopColor="#2563eb" stopOpacity="0.38" />
          <stop offset="1" stopColor="#0d9488" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <circle cx="210" cy="140" r="126" stroke="url(#cta-arc-grad)" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="210" cy="140" r="96" stroke="url(#cta-arc-grad)" strokeWidth="1" />
      <rect
        x="118"
        y="68"
        width="184"
        height="144"
        rx="14"
        stroke="url(#cta-arc-grad)"
        strokeWidth="1.25"
        fill="none"
      />
      <path d="M138 98h64M138 114h104" stroke="url(#cta-arc-grad)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M138 144h144M138 164h112M138 184h84" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.25" strokeLinecap="round" />
      <circle cx="272" cy="104" r="12" stroke="url(#cta-arc-grad)" strokeWidth="1.25" />
      <path d="m266.5 104 3.5 3.5 7-7" stroke="#0d9488" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FinalCtaSection({
  isAuthenticated,
  primaryHref,
  primaryLabel,
}: FinalCtaSectionProps) {
  const { ref, isRevealed } = useScrollReveal<HTMLDivElement>();

  return (
    <section
      aria-labelledby="final-cta-heading"
      className="editorial-light-band relative overflow-x-clip border-b"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-22">
        <div
          ref={ref}
          data-revealed={String(isRevealed)}
          className="editorial-reveal cta-editorial-frame relative overflow-hidden rounded-3xl border px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16"
        >
          <div
            aria-hidden="true"
            className="cta-editorial-accent-bar absolute inset-x-0 top-0 h-[2px]"
          />

          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Primary editorial copy + CTAs */}
            <div className="min-w-0 lg:col-span-7">
              <p className="hp-eyebrow text-[var(--sol-violet)]">
                Your next step
              </p>

              <h2 id="final-cta-heading" className="hp-h2 mt-3.5">
                <span className="text-[var(--sol-ink)]">Make your skills</span>{' '}
                <span className="cta-headline-accent">impossible to overlook.</span>
              </h2>

              <p className="hp-lead mt-4 max-w-[48ch] text-[var(--sol-ink-secondary)]">
                Demonstrate what you can do and let verified evidence speak for your abilities.
              </p>

              {isAuthenticated ? (
                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <Link
                    to={primaryHref}
                    className="group cta-primary-btn inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap sm:text-[15px]"
                  >
                    <span>{primaryLabel}</span>
                    <ArrowIcon />
                  </Link>
                  <Link
                    to="/login"
                    className="cta-secondary-btn inline-flex min-h-[46px] items-center justify-center rounded-xl border px-5 py-3 text-sm font-semibold whitespace-nowrap sm:text-[15px]"
                  >
                    Sign In
                  </Link>
                </div>
              ) : (
                <div className="mt-7 grid grid-cols-1 gap-6 border-t border-[var(--sol-line)] pt-6 sm:grid-cols-2 sm:gap-8">
                  <div>
                    <p className="hp-eyebrow text-[var(--sol-violet)]">
                      For Candidates
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--sol-ink-muted)]">
                      Complete assessments to earn verified passport evidence.
                    </p>
                    <Link
                      to="/register"
                      className="group cta-primary-btn mt-3.5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
                    >
                      <span>Build Your Skill Passport</span>
                      <ArrowIcon />
                    </Link>
                  </div>

                  <div className="border-t border-[var(--sol-line)] pt-5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8">
                    <p className="hp-eyebrow text-[var(--sol-blue)]">
                      For Employers
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--sol-ink-muted)]">
                      Discover candidates through finalized, read-only passports.
                    </p>
                    <Link
                      to="/register"
                      className="group cta-secondary-btn mt-3.5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
                    >
                      <span>Discover Verified Talent</span>
                      <ArrowIcon />
                    </Link>
                  </div>
                </div>
              )}

              {!isAuthenticated && (
                <p className="hp-meta mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--sol-ink-muted)]">
                  <span>Shared registration—select Candidate or Employer on signup.</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Already registered?{' '}
                    <Link
                      to="/login"
                      className="font-semibold text-[var(--sol-ink)] underline decoration-[var(--sol-line-strong)] underline-offset-4 transition-colors hover:text-[var(--sol-violet)] hover:decoration-[var(--sol-violet)]"
                    >
                      Sign In
                    </Link>
                  </span>
                </p>
              )}
            </div>

            {/* Subtle editorial passport motif — hidden on narrow mobile */}
            <div className="hidden lg:col-span-5 lg:flex lg:items-center lg:justify-center">
              <div className="w-full max-w-[380px] text-[var(--sol-ink)]">
                <PassportMotif />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
