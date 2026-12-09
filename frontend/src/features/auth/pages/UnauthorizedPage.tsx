import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { getDashboardPathForRole } from '../roleRoutes';
import { useAuth } from '../useAuth';

export function UnauthorizedPage() {
  const { user } = useAuth();

  return (
    <Card className="mx-auto max-w-lg p-8 text-center">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-status-danger-border bg-status-danger-bg text-status-danger-fg">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <p className="text-xs font-semibold tracking-wide text-status-danger-fg uppercase">
        Access Denied
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary">Unauthorized</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        Your current role ({user?.role ?? 'unknown'}) does not have permission to view this page.
      </p>
      <div className="mt-6">
        <Link
          to={user ? getDashboardPathForRole(user.role) : '/login'}
          className={buttonClassNames({ variant: 'primary', size: 'md' })}
        >
          Return to your dashboard
        </Link>
      </div>
    </Card>
  );
}
