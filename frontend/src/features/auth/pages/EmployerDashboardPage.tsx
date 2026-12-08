import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { useAuth } from '../useAuth';

export function EmployerDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Welcome, {user?.first_name} {user?.last_name}
          </h1>
        </div>
        <Badge variant="accent">Talent Discovery Active</Badge>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Verified Talent Discovery</h2>
              <Badge variant="verified">Available now</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Search and filter candidates by assessment-verified skills, difficulty evidence,
              availability, and experience, then inspect read-only Skill Passports.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/employer/talent"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Open Talent Discovery
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Shortlisted Candidates</h2>
              <Badge variant="accent">Saved talent</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Review candidates you saved from Talent Discovery, open their verified Skill
              Passports, and manage your personal shortlist.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/employer/shortlist"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Open Shortlist
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-primary">Employer Account</h2>
              <Badge variant="accent">{user?.role}</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Authenticated as{' '}
              <span className="font-semibold text-ink-primary">{user?.email}</span>. Manage your
              account profile and review upcoming opportunity matching milestones.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/profile"
              className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
            >
              View account
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
