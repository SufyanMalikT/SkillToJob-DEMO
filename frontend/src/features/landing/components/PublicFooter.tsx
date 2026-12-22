import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';

export function PublicFooter() {
  return (
    <footer className="footer-editorial border-t">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:gap-8">
          {/* Brand summary */}
          <div className="md:col-span-5">
            <a href="#top" aria-label="Global Skill-To-Job OS — Back to top" className="inline-flex">
              <BrandLogo compact />
            </a>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--ftr-ink-secondary)]">
              Practical skill assessments, transparent verification rules, and sanitized Skill
              Passports built for candidates and employers.
            </p>
          </div>

          {/* Navigation groups — strictly real homepage anchors and implemented routes */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <nav aria-label="Homepage sections">
              <p className="hp-eyebrow text-[var(--ftr-ink-muted)]">
                Explore
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#the-problem" className="footer-link">
                    The Problem
                  </a>
                </li>
                <li>
                  <a href="#the-solution" className="footer-link">
                    The Solution
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="footer-link">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#trust" className="footer-link">
                    Trust &amp; Verification
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Candidate links">
              <p className="hp-eyebrow text-[var(--ftr-ink-muted)]">
                Candidates
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#for-candidates" className="footer-link">
                    For Candidates
                  </a>
                </li>
                <li>
                  <Link to="/register" className="footer-link">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="footer-link">
                    Sign In
                  </Link>
                </li>
              </ul>
            </nav>

            <nav aria-label="Employer links">
              <p className="hp-eyebrow text-[var(--ftr-ink-muted)]">
                Employers
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#for-employers" className="footer-link">
                    For Employers
                  </a>
                </li>
                <li>
                  <Link to="/register" className="footer-link">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="footer-link">
                    Sign In
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-[var(--ftr-line)] pt-5 sm:flex-row sm:items-center">
          <p className="text-xs leading-relaxed text-[var(--ftr-ink-muted)]">
            Global Skill-To-Job OS — Verifiable Skills &amp; Talent Passport Platform.
          </p>
          <a
            href="#top"
            className="footer-link hp-meta inline-flex items-center gap-1.5 whitespace-nowrap uppercase tracking-[0.1em]"
          >
            <span>Back to top</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="h-3.5 w-3.5 shrink-0"
            >
              <path
                d="M8 12.5v-9m0 0-3.5 3.5M8 3.5l3.5 3.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
