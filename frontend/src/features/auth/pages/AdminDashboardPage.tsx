import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { useAuth } from '../useAuth';

export function AdminDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Welcome, {user?.first_name || 'Admin'} {user?.last_name}
          </h1>
        </div>
        <Badge variant="accent">Assessment Engine Active</Badge>
      </div>

      <Card className="p-6">
        <p className="text-sm leading-relaxed text-ink-secondary">
          Authenticated as <span className="font-semibold text-ink-primary">{user?.email}</span>{' '}
          with role <span className="font-semibold text-ink-primary">{user?.role}</span>.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
          Author structured skill assessments, add tasks and evaluation criteria, and publish
          assessments for candidates. Platform verification oversight and analytics arrive in
          upcoming milestones.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/admin/submissions"
            className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
          >
            Review Submissions
          </Link>
          <Link
            to="/admin/assessments"
            className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
          >
            Manage Assessments
          </Link>
          <Link
            to="/profile"
            className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
          >
            View account
          </Link>
        </div>
      </Card>
    </div>
  );
}
