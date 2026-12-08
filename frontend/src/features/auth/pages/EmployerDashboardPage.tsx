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
        <Badge variant="planned">Discovery Placeholder</Badge>
      </div>

      <Card className="p-6">
        <p className="text-sm leading-relaxed text-ink-secondary">
          Authenticated as <span className="font-semibold text-ink-primary">{user?.email}</span>{' '}
          with role <span className="font-semibold text-ink-primary">{user?.role}</span>.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
          Employer talent discovery, verified Skill Passport inspection, and opportunity matching
          will be implemented in upcoming milestones.
        </p>
        <div className="mt-5">
          <Link
            to="/profile"
            className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
          >
            View account
          </Link>
        </div>
      </Card>
    </div>
  );
}
