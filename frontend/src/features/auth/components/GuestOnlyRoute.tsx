import { Navigate, Outlet } from 'react-router-dom';
import { getDashboardPathForRole } from '../roleRoutes';
import { useAuth } from '../useAuth';

export function GuestOnlyRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <p className="text-sm font-medium text-ink-secondary" role="status">
          Loading...
        </p>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
}
