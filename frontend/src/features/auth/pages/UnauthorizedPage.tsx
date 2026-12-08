import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import { getDashboardPathForRole } from '../roleRoutes';
import { useAuth } from '../useAuth';

export function UnauthorizedPage() {
  const { user } = useAuth();

  return (
    <Card className="mx-auto max-w-lg p-8 text-center">
      <p className="font-mono text-xs font-semibold tracking-widest text-rose-300 uppercase">
        Access Denied
      </p>
      <h1 className="mt-2 text-2xl font-bold text-ink-primary">Unauthorized</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        Your current role ({user?.role ?? 'unknown'}) does not have permission to view this page.
      </p>
      <div className="mt-6">
        <Link
          to={user ? getDashboardPathForRole(user.role) : '/login'}
          className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
        >
          Return to your dashboard
        </Link>
      </div>
    </Card>
  );
}
