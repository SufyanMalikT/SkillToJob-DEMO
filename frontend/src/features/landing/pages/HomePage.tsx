import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { getDashboardPathForRole } from '../../auth/roleRoutes';
import { useAuth } from '../../auth/useAuth';
import { PassportPreview } from '../components/PassportPreview';
import { PublicNavbar } from '../components/PublicNavbar';
import { SkillNetworkHeroVisual } from '../components/SkillNetworkHeroVisual';

const PROBLEM_POINTS = [
  {
    index: '01',
    label: 'Signal Gap',
    title: 'Unverified claims crowd out real craft',
    description:
      'Anyone can list a framework on a resume. Without evaluated proof, genuine practitioners look identical to surface-level applicants.',
  },
  {
    index: '02',
    label: 'Access Barrier',
    title: 'Titles and degrees overlook hands-on skill',
    description:
      'Self-taught builders, career switchers, and international talent routinely develop deep capability outside traditional credentials.',
  },
  {
    index: '03',
    label: 'Evaluation Friction',
    title: 'Repeated take-home tasks waste hiring time',
    description:
      'Candidates redo similar screening exercises for every role because practical work is rarely portable across employers.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Build your candidate profile',
    description:
      'Structure your headline, education, work history, certifications, and self-reported competencies from a shared skill catalog.',
  },
  {
    step: '02',
    title: 'Complete practical assessments',
    description:
      'Take timed, task-based evaluations combining objective questions and hands-on practical submissions.',
  },
  {
    step: '03',
    title: 'Verify through transparent rubrics',
    description:
      'Automated scoring and admin rubric reviews evaluate each submission before issuing verified evidence.',
  },
  {
    step: '04',
    title: 'Connect with hiring teams',
    description:
      'Present a portable Skill Passport that employers can search, filter by verified proficiency, and shortlist directly.',
  },
];

const CANDIDATE_CAPABILITIES = [
  'Maintain a structured profile covering experience, education, certifications, and portfolio links.',
  'Take standardized practical assessments with transparent passing scores and timed attempts.',
  'Earn a Skill Passport separating verified assessment evidence from declared skills.',
  'Control profile visibility across public, employer-only, and private modes.',
];

const EMPLOYER_CAPABILITIES = [
  'Search talent by verified skill depth, difficulty evidence, experience, and availability.',
  'Inspect read-only Skill Passports with rubric scores and submission dates.',
  'Distinguish formally verified competencies from self-reported declarations at a glance.',
  'Save and manage promising candidates in a dedicated hiring shortlist.',
];

const TRUST_TIERS = [
  {
    tier: 'Tier 1',
    badge: 'Self-reported',
    badgeVariant: 'self-reported' as const,
    status: 'Candidate-declared',
    title: 'Self-Reported Skills',
    description:
      'Proficiency levels and years of experience declared by the candidate against the canonical skill catalog. Explicitly labeled unverified.',
  },
  {
    tier: 'Tier 2',
    badge: 'Evidence-backed',
    badgeVariant: 'evidence' as const,
    status: 'Submission-linked',
    title: 'Skills Supported by Evidence',
    description:
      'Practical challenge responses, documented walkthroughs, and assessment artifacts linked directly to specific competencies for inspection.',
  },
  {
    tier: 'Tier 3',
    badge: 'Formally verified',
    badgeVariant: 'verified' as const,
    status: 'Rubric-evaluated',
    title: 'Formally Verified Skills',
    description:
      'Passed through automated and administrator rubric evaluation with recorded scores and timestamps on the candidate’s Skill Passport.',
  },
];

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="mt-0.5 shrink-0 text-accent-primary"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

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
        <section className="relative border-b border-line-subtle bg-canvas">
          <div className="bg-network-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
            <div className="animate-fade-up lg:col-span-6">
              <Badge variant="accent">Evidence-First Skills Verification</Badge>

              <h1 className="mt-4 text-3xl leading-[1.14] font-bold tracking-tight text-ink-primary sm:text-4xl lg:text-[2.75rem]">
                Prove Your Skills.{' '}
                <span className="text-accent-primary">Build Your Future.</span>
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-secondary">
                Turn practical abilities into verifiable credentials. Candidates complete
                standardized assessments to build a trusted Skill Passport that employers can
                discover and evaluate with confidence.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to={primaryHref}
                  className={buttonClassNames({ variant: 'primary', size: 'lg' })}
                >
                  {primaryLabel}
                </Link>
                <a
                  href="#how-it-works"
                  className={buttonClassNames({ variant: 'secondary', size: 'lg' })}
                >
                  Explore How It Works
                </a>
              </div>

              <dl className="mt-9 grid grid-cols-1 gap-4 border-t border-line-subtle pt-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-semibold text-ink-muted">Assessments</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink-primary">
                    Timed &amp; Rubric-Graded
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-muted">Credentials</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink-primary">
                    Portable Skill Passport
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-ink-muted">Hiring Access</dt>
                  <dd className="mt-1 text-sm font-semibold text-accent-primary">
                    Verified Talent Search
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6">
              <SkillNetworkHeroVisual />
            </div>
          </div>
        </section>

        {/* Section A — The Problem */}
        <section id="the-problem" className="border-b border-line-subtle bg-subtle py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="The Problem"
              title="Resumes describe titles. They rarely prove capability."
              description="Traditional hiring relies on self-reported bullet points, pedigree, and keyword filters—leaving capable practitioners unseen and hiring teams uncertain."
            />

            <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
              {PROBLEM_POINTS.map((item) => (
                <div key={item.index} className="border-t-2 border-line-strong pt-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-accent-primary">
                    <span className="font-mono tabular-nums">{item.index}</span>
                    <span aria-hidden="true" className="text-line-strong">
                      /
                    </span>
                    <span>{item.label}</span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-ink-primary">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section B — The Solution */}
        <section id="the-solution" className="border-b border-line-subtle bg-canvas py-16 lg:py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <SectionHeader
                eyebrow="The Solution"
                title="One Skill Passport anchored in practical evidence."
                description="Global Skill-To-Job OS connects candidate profiles, standardized assessments, and rubric evaluation into a single transparent record."
              />
              <ul className="mt-6 space-y-3 text-sm leading-relaxed text-ink-secondary">
                <li className="flex items-start gap-2.5">
                  <CheckIcon />
                  <span>
                    Structured candidate records organize experience, education, and declared
                    skills without inflating claims.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckIcon />
                  <span>
                    Every competency carries an explicit verification tier—so employers always see
                    what was evaluated versus self-reported.
                  </span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7">
              <PassportPreview />
            </div>
          </div>
        </section>

        {/* Section C — How It Works */}
        <section id="how-it-works" className="border-b border-line-subtle bg-subtle py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="How It Works"
              title="From structured profile to verified Skill Passport."
              description="Four connected stages take candidates from skill declaration to rubric-verified proof that employers can act on."
            />

            <ol className="mt-10 grid grid-cols-1 divide-y divide-line-subtle overflow-hidden rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)] md:grid-cols-2 md:divide-x md:divide-y-0 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="flex flex-col justify-between p-6 md:border-b md:border-line-subtle lg:border-b-0 [&:nth-child(n+3)]:md:border-b-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-accent-primary tabular-nums">
                        Step {item.step}
                      </span>
                      <Badge variant="verified">Live</Badge>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-ink-primary">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {item.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Sections D & E — For Candidates & For Employers */}
        <section className="border-b border-line-subtle bg-canvas py-16 lg:py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-2">
            {/* For Candidates */}
            <div
              id="for-candidates"
              className="flex flex-col justify-between rounded-[var(--radius-panel)] border border-line-subtle bg-surface p-7 shadow-[var(--shadow-panel)] sm:p-8"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-4">
                  <span className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
                    For Candidates
                  </span>
                  <Badge variant="accent">Candidate Portal</Badge>
                </div>
                <h2 className="mt-5 text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
                  Demonstrate ability beyond a static resume
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                  Pair your background with practical assessment evidence so hiring teams can
                  evaluate real competence quickly.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-ink-secondary">
                  {CANDIDATE_CAPABILITIES.map((text) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <CheckIcon />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-5">
                <Link
                  to="/register"
                  className={buttonClassNames({ variant: 'primary', size: 'md' })}
                >
                  Create Candidate Account
                </Link>
                <Link
                  to="/login"
                  className={buttonClassNames({ variant: 'ghost', size: 'md' })}
                >
                  Sign In
                </Link>
              </div>
            </div>

            {/* For Employers */}
            <div
              id="for-employers"
              className="flex flex-col justify-between rounded-[var(--radius-panel)] border border-line-subtle bg-surface p-7 shadow-[var(--shadow-panel)] sm:p-8"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-4">
                  <span className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
                    For Employers
                  </span>
                  <Badge variant="verified">Talent Discovery</Badge>
                </div>
                <h2 className="mt-5 text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
                  Evaluate talent with verified proof of work
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                  Filter qualified candidates by assessed skills, inspect rubric outcomes, and build
                  shortlists with clear signal.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-ink-secondary">
                  {EMPLOYER_CAPABILITIES.map((text) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <CheckIcon />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-5">
                <Link
                  to="/register"
                  className={buttonClassNames({ variant: 'secondary', size: 'md' })}
                >
                  Register Employer Workspace
                </Link>
                <Link
                  to="/login"
                  className={buttonClassNames({ variant: 'ghost', size: 'md' })}
                >
                  Employer Login
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section F — Trust & Verification */}
        <section id="trust" className="border-b border-line-subtle bg-subtle py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="Trust & Verification"
              title="Every claim carries an explicit verification tier."
              description="Credibility depends on clear boundaries. Self-reported claims remain distinct from evidence-backed submissions and rubric-verified credentials."
            />

            <div className="mt-10 overflow-hidden rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)]">
              <div className="grid grid-cols-1 divide-y divide-line-subtle md:grid-cols-3 md:divide-x md:divide-y-0">
                {TRUST_TIERS.map((item) => (
                  <div key={item.tier} className="flex flex-col justify-between p-6">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-ink-muted">
                          {item.tier}
                        </span>
                        <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                      </div>
                      <h3 className="mt-4 text-base font-semibold text-ink-primary">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                        {item.description}
                      </p>
                    </div>
                    <p className="mt-5 border-t border-line-subtle pt-3 font-mono text-[11px] text-ink-muted">
                      {item.status}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section G — Final CTA */}
        <section className="bg-canvas py-16 lg:py-20">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <Badge variant="accent">Get Started</Badge>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              Ready to build or hire with verified skill proof?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Create an account to take practical assessments, publish your Skill Passport, or
              discover verified candidates.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={primaryHref}
                className={buttonClassNames({ variant: 'primary', size: 'lg' })}
              >
                {primaryLabel}
              </Link>
              <Link
                to="/login"
                className={buttonClassNames({ variant: 'secondary', size: 'lg' })}
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line-subtle bg-subtle py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <BrandLogo compact />
          <p className="text-xs text-ink-muted">
            Global Skill-To-Job OS — Verifiable Skills &amp; Talent Passport Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
