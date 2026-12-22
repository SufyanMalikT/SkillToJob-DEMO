import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { getDashboardPathForRole } from '../../auth/roleRoutes';
import { useAuth } from '../../auth/useAuth';
import { FinalCtaSection } from '../components/FinalCtaSection';
import { HeroPassportShowcase } from '../components/HeroPassportShowcase';
import { HowItWorksSection } from '../components/HowItWorksSection';
import { MarketplaceSection } from '../components/MarketplaceSection';
import { ProblemSection } from '../components/ProblemSection';
import { PublicFooter } from '../components/PublicFooter';
import { PublicNavbar } from '../components/PublicNavbar';
import { SolutionSection } from '../components/SolutionSection';
import { TrustSection } from '../components/TrustSection';

export function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const primaryHref = isAuthenticated && user ? getDashboardPathForRole(user.role) : '/register';
  const primaryLabel =
    isAuthenticated && user ? 'Open Your Workspace' : 'Build Your Skill Passport';

  return (
    <div id="top" className="min-h-screen bg-canvas text-ink-primary">
      <PublicNavbar />

      <main>
        {/* Hero Section */}
        <section className="hero-editorial relative overflow-x-clip border-b">
          {/* Subtle architectural backdrop grid */}
          <div
            className="hero-editorial-grid pointer-events-none absolute inset-0"
            aria-hidden="true"
          />

          <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-7 px-4 pt-7 pb-12 sm:gap-10 sm:px-6 sm:pt-10 sm:pb-16 lg:grid-cols-12 lg:gap-6 lg:px-8 lg:pt-16 lg:pb-20 xl:gap-8">
            <div className="lg:col-span-6">
              <p
                className="hero-stagger hp-meta flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-medium tracking-wide"
                style={{ '--hero-delay': '0ms', color: 'var(--hero-ink-secondary)' } as CSSProperties}
              >
                <span className="font-semibold" style={{ color: 'var(--hero-violet)' }}>
                  Global Skill-To-Job OS
                </span>
                <span aria-hidden="true" style={{ color: 'var(--hero-line-strong)' }}>
                  ·
                </span>
                <span>Evidence-first talent passport</span>
              </p>

              <h1
                className="hero-stagger hp-h1 mt-3.5 sm:mt-5"
                style={{ '--hero-delay': '70ms', color: 'var(--hero-ink)' } as CSSProperties}
              >
                Your skills deserve{' '}
                <br className="hidden lg:inline" />
                <span className="hero-gradient-text whitespace-nowrap">to be seen.</span>
              </h1>

              <p
                className="hero-stagger hp-lead mt-3.5 max-w-[30rem] sm:mt-5"
                style={{ '--hero-delay': '140ms', color: 'var(--hero-ink-secondary)' } as CSSProperties}
              >
                Prove practical ability through structured assessments and turn finalized evidence
                into a discoverable Skill Passport.
              </p>

              <div
                className="hero-stagger mt-5 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3.5"
                style={{ '--hero-delay': '210ms' } as CSSProperties}
              >
                <Link
                  to={primaryHref}
                  className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-lg sm:min-h-[46px] sm:px-6 sm:py-3 sm:text-[15px]"
                  style={{
                    backgroundColor: 'var(--hero-btn-bg)',
                    color: 'var(--hero-btn-fg)',
                  }}
                >
                  <span>{primaryLabel}</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5"
                  >
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>

                <a
                  href="#how-it-works"
                  className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-[transform,border-color,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 sm:min-h-[46px] sm:px-5 sm:py-3 sm:text-[15px]"
                  style={{
                    borderColor: 'var(--hero-line-strong)',
                    backgroundColor: 'var(--hero-surface)',
                    color: 'var(--hero-ink)',
                  }}
                >
                  <span>Explore How It Works</span>
                </a>
              </div>

              <dl
                className="hero-stagger mt-6 grid grid-cols-2 gap-x-4 gap-y-2.5 pt-4 sm:mt-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-4 sm:pt-5"
                style={{
                  '--hero-delay': '280ms',
                  borderTop: '1px solid var(--hero-line)',
                } as CSSProperties}
              >
                <div>
                  <dt className="hp-meta" style={{ color: 'var(--hero-ink-muted)' }}>
                    Assessments
                  </dt>
                  <dd className="mt-0.5 text-xs font-semibold sm:mt-1 sm:text-sm" style={{ color: 'var(--hero-ink)' }}>
                    Timed &amp; Rubric-Graded
                  </dd>
                </div>
                <div>
                  <dt className="hp-meta" style={{ color: 'var(--hero-ink-muted)' }}>
                    Credentials
                  </dt>
                  <dd className="mt-0.5 text-xs font-semibold sm:mt-1 sm:text-sm" style={{ color: 'var(--hero-ink)' }}>
                    Portable Skill Passport
                  </dd>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <dt className="hp-meta" style={{ color: 'var(--hero-ink-muted)' }}>
                    Discovery
                  </dt>
                  <dd className="mt-0.5 text-xs font-semibold sm:mt-1 sm:text-sm" style={{ color: 'var(--hero-teal)' }}>
                    Verified Talent Search
                  </dd>
                </div>
              </dl>
            </div>

            <div
              className="hero-stagger lg:col-span-6 lg:pl-2 xl:pl-4"
              style={{ '--hero-delay': '160ms' } as CSSProperties}
            >
              <HeroPassportShowcase />
            </div>
          </div>
        </section>

        {/* Section A — The Problem */}
        <ProblemSection />

        {/* Section B — The Solution */}
        <SolutionSection />

        {/* Section C — How It Works */}
        <HowItWorksSection />

        {/* Sections D & E — For Candidates & For Employers */}
        <MarketplaceSection />

        {/* Section F — Trust & Verification */}
        <TrustSection />

        {/* Section G — Final CTA */}
        <FinalCtaSection
          isAuthenticated={Boolean(isAuthenticated && user)}
          primaryHref={primaryHref}
          primaryLabel={primaryLabel}
        />
      </main>

      <PublicFooter />
    </div>
  );
}
