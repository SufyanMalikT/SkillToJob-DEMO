import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { useAuth } from '../useAuth';

export function CandidateDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
            Candidate Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Welcome, {user?.first_name} {user?.last_name}
          </h1>
        </div>
        <Badge variant="accent">{user?.role}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Skill Passport</h2>
              <Badge variant="verified">Verified Record</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Inspect your verified skills, supporting assessment evidence, self-reported
              capabilities, and submission history in one credential view.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/candidate/passport"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              View Skill Passport
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Profile &amp; Skills</h2>
              <Badge variant="accent">Available now</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Manage your professional headline, education, work history, self-reported skills, and
              certifications.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/candidate/profile"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Manage Candidate Profile
            </Link>
            <Link
              to="/profile"
              className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
            >
              Account settings
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Practical Assessments</h2>
              <Badge variant="accent">Available now</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Explore published skill assessments, review evaluation rubrics, submit timed
              attempts, and earn verified Skill Passport evidence.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              to="/assessments"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Browse Assessments
            </Link>
            <span className="font-mono text-xs text-ink-muted">Signed in as {user?.email}</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
