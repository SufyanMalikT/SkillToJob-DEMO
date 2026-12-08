import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { getDashboardPathForRole } from '../../auth/roleRoutes';
import { useAuth } from '../../auth/useAuth';
import { PublicNavbar } from '../components/PublicNavbar';
import { SkillNetworkHeroVisual } from '../components/SkillNetworkHeroVisual';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Build your professional profile',
    description:
      'Structure your background, education, work history, certifications, and portfolio links in one clean profile.',
    status: 'Available now',
    available: true,
  },
  {
    step: '02',
    title: 'Explore and map your skills',
    description:
      'Add competencies from a reusable skill catalog with transparent self-reported proficiency and experience.',
    status: 'Available now',
    available: true,
  },
  {
    step: '03',
    title: 'Complete practical challenges',
    description:
      'Take role-relevant assessments designed to test real problem-solving rather than keyword recall.',
    status: 'Planned milestone',
    available: false,
  },
  {
    step: '04',
    title: 'Submit verifiable evidence',
    description:
      'Attach repositories, live artifacts, and structured walkthroughs tied directly to each skill.',
    status: 'Planned milestone',
    available: false,
  },
  {
    step: '05',
    title: 'Earn formal skill verification',
    description:
      'Submissions undergo transparent rubric checks and auditable review before receiving verified status.',
    status: 'Planned milestone',
    available: false,
  },
  {
    step: '06',
    title: 'Share your Skill Passport',
    description:
      'Carry a portable, evidence-backed credential record that employers can inspect with confidence.',
    status: 'Planned milestone',
    available: false,
  },
];

const TRUST_TIERS = [
  {
    tier: 'Tier 1',
    badge: 'Self-reported',
    badgeVariant: 'self-reported' as const,
    status: 'Available now (M3)',
    title: 'Self-Reported Skills',
    description:
      'Candidate-declared proficiency levels and years of experience linked to the shared skill catalog. Clearly marked as self-reported and never promoted automatically.',
  },
  {
    tier: 'Tier 2',
    badge: 'Evidence-backed',
    badgeVariant: 'evidence' as const,
    status: 'Planned milestone',
    title: 'Skills Supported by Evidence',
    description:
      'Practical challenge submissions, code repositories, and documented artifacts attached directly to specific competencies for direct inspection.',
  },
  {
    tier: 'Tier 3',
    badge: 'Formally verified',
    badgeVariant: 'verified' as const,
    status: 'Planned milestone',
    title: 'Formally Verified Skills',
    description:
      'Evaluated against transparent rubrics with an auditable verification record and issued onto a candidate’s tamper-evident Skill Passport.',
  },
];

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
        <section className="bg-network-grid relative overflow-hidden border-b border-line-subtle">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
            <div className="animate-fade-up lg:col-span-6">
              <Badge variant="accent">Evidence-First Talent Infrastructure</Badge>

              <h1 className="mt-5 text-4xl leading-[1.1] font-extrabold tracking-tight text-ink-primary sm:text-5xl lg:text-[3.5rem]">
                Prove Your Skills.{' '}
                <span className="bg-gradient-to-r from-accent-bright to-accent-teal bg-clip-text text-transparent">
                  Build Your Future.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
                Turn practical abilities into verifiable achievements. Build a trusted Skill
                Passport that helps employers discover what you can actually do.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to={primaryHref}
                  className="inline-flex items-center justify-center rounded-[var(--radius-control)] bg-accent-primary px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_28px_-6px_rgba(6,182,212,0.6)] transition hover:bg-accent-bright sm:text-base"
                >
                  {primaryLabel}
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-5 py-3 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover sm:text-base"
                >
                  Explore How It Works
                </a>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-line-subtle pt-6">
                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Identity</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink-primary">Role-Isolated Auth</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Foundation</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink-primary">Structured Profiles</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Integrity</dt>
                  <dd className="mt-1 text-sm font-semibold text-accent-bright">
                    Clear Trust Tiers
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
        <section id="the-problem" className="border-b border-line-subtle bg-subtle py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="The Problem"
              title="Resumes describe titles. They rarely prove capability."
              description="Traditional hiring depends on self-reported bullet points, pedigree, and keyword filters—leaving skilled builders unseen and hiring teams uncertain."
            />

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              <Card className="p-6">
                <p className="font-mono text-xs text-accent-bright">01 / SIGNAL GAP</p>
                <h3 className="mt-3 text-lg font-semibold text-ink-primary">
                  Unverified claims crowd out real craft
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Anyone can list a framework on a resume. Without supporting artifacts, genuine
                  practitioners look identical to surface-level applicants.
                </p>
              </Card>
              <Card className="p-6">
                <p className="font-mono text-xs text-accent-bright">02 / ACCESS BARRIER</p>
                <h3 className="mt-3 text-lg font-semibold text-ink-primary">
                  Degrees don’t capture modern hands-on skill
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Self-taught engineers, career switchers, and global talent often gain real mastery
                  outside traditional institutions.
                </p>
              </Card>
              <Card className="p-6">
                <p className="font-mono text-xs text-accent-bright">03 / EVALUATION FRICTION</p>
                <h3 className="mt-3 text-lg font-semibold text-ink-primary">
                  Repeated screening wastes time on both sides
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Candidates repeat take-home exercises for every application because proof of work
                  isn’t portable across employers.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Section B — The Solution */}
        <section id="the-solution" className="border-b border-line-subtle bg-canvas py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SectionHeader
                eyebrow="The Solution"
                title="One Skill Passport anchored in practical evidence."
                description="Global Skill-To-Job OS turns hands-on work into a structured credential layer—separating self-declared skills from evaluated, evidence-backed proof."
              />
              <ul className="mt-6 space-y-3 text-sm text-ink-secondary">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-bright" />
                  <span>
                    Structured candidate profiles keep education, experience, and links organized
                    without inflating claims.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-teal" />
                  <span>
                    Every skill explicitly tracks its verification tier—so trust is earned and
                    auditable, never self-assigned.
                  </span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6">
              <Card className="border-line-strong/40 bg-surface p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-4">
                  <div>
                    <p className="font-mono text-xs text-accent-bright uppercase">
                      Skill Passport Architecture
                    </p>
                    <p className="mt-1 text-base font-semibold text-ink-primary">
                      Transparent Competency Record
                    </p>
                  </div>
                  <Badge variant="planned">Passport Output: Roadmap</Badge>
                </div>
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas/70 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-primary">
                        Candidate Profile &amp; Skill Catalog
                      </p>
                      <p className="text-xs text-ink-muted">Education, experience, links</p>
                    </div>
                    <Badge variant="accent">Live</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas/70 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-primary">
                        Practical Assessments &amp; Evidence
                      </p>
                      <p className="text-xs text-ink-muted">Challenge submissions &amp; artifacts</p>
                    </div>
                    <Badge variant="planned">Upcoming</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas/70 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-primary">
                        Verified Skill Passport &amp; Matching
                      </p>
                      <p className="text-xs text-ink-muted">Employer discovery &amp; verification</p>
                    </div>
                    <Badge variant="planned">Upcoming</Badge>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Section C — How It Works */}
        <section id="how-it-works" className="border-b border-line-subtle bg-subtle py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="How It Works"
              title="From structured profile to verified Skill Passport."
              description="Our six-step workflow builds incrementally—start with your profile and self-reported skill map today while assessment and verification modules roll out."
            />

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <Card key={item.step} interactive className="flex flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-accent-bright">
                        {item.step}
                      </span>
                      <Badge variant={item.available ? 'accent' : 'planned'}>{item.status}</Badge>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-ink-primary">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {item.description}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Section D & E — For Candidates & For Employers */}
        <section className="border-b border-line-subtle bg-canvas py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-2">
            {/* For Candidates */}
            <Card id="for-candidates" className="flex flex-col justify-between p-7 sm:p-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
                    For Candidates
                  </p>
                  <Badge variant="accent">Profile Foundation Live</Badge>
                </div>
                <h2 className="mt-3 text-2xl font-bold text-ink-primary">
                  Showcase real ability beyond a static CV
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  Present your background clearly today and prepare for upcoming practical
                  evaluations that verify what you build.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-ink-secondary">
                  <li>• Organize education, work history, certifications, and portfolio links</li>
                  <li>• Map competencies using a shared, structured skill catalog</li>
                  <li>• Prepare to attach practical challenge evidence in future milestones</li>
                  <li>• Control profile visibility as employer discovery launches</li>
                </ul>
              </div>
              <div className="mt-7">
                <Link
                  to="/register"
                  className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
                >
                  Create Candidate Account
                </Link>
              </div>
            </Card>

            {/* For Employers */}
            <Card id="for-employers" className="flex flex-col justify-between p-7 sm:p-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
                    For Employers
                  </p>
                  <Badge variant="planned">Discovery Coming Soon</Badge>
                </div>
                <h2 className="mt-3 text-2xl font-bold text-ink-primary">
                  Hire with confidence based on demonstrated proof
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  Employer accounts can register now; talent discovery, evidence review, and
                  skill-matched opportunities will arrive in upcoming milestones.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-ink-secondary">
                  <li>• Planned: Search talent by verified skill depth rather than keyword stuffing</li>
                  <li>• Planned: Inspect practical task submissions and supporting repositories</li>
                  <li>• Planned: Distinguish self-reported claims from formally verified skills</li>
                  <li>• Planned: Publish opportunities aligned to measurable competencies</li>
                </ul>
              </div>
              <div className="mt-7">
                <Link
                  to="/register"
                  className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-5 py-2.5 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
                >
                  Register Employer Workspace
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* Section F — Trust and Verification */}
        <section id="trust" className="border-b border-line-subtle bg-subtle py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="Trust & Verification"
              title="Every claim carries an explicit verification tier."
              description="Credibility requires clear boundaries. Candidates can record self-reported skills today, while verified status is strictly reserved for future evaluated workflows."
            />

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {TRUST_TIERS.map((item) => (
                <Card key={item.tier} className="p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-muted">{item.tier}</span>
                    <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-ink-primary">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                  <p className="mt-4 font-mono text-xs text-ink-muted">{item.status}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Section G — Final CTA */}
        <section className="bg-canvas py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <Badge variant="accent">Start Building Today</Badge>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              Ready to structure your verifiable skill identity?
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-ink-secondary">
              Create your account, build your candidate profile, and organize your skills on a
              platform built around transparent proof.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                to={primaryHref}
                className="rounded-[var(--radius-control)] bg-accent-primary px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_28px_-6px_rgba(6,182,212,0.55)] transition hover:bg-accent-bright sm:text-base"
              >
                {primaryLabel}
              </Link>
              <Link
                to="/login"
                className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-6 py-3 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover sm:text-base"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line-subtle bg-subtle py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <BrandLogo compact />
          <p className="text-xs text-ink-muted">
            Global Skill-To-Job OS — Milestone 4 Design System &amp; Candidate Foundation.
          </p>
        </div>
      </footer>
    </div>
  );
}
