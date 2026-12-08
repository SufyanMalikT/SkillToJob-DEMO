import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { Card } from '../../../components/ui/Card';
import { LoginForm } from '../components/LoginForm';
import { getDashboardPathForRole } from '../roleRoutes';
import type { LoginPayload } from '../types';
import { useAuth } from '../useAuth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const handleLogin = async (payload: LoginPayload) => {
    const user = await login(payload);
    navigate(fromPath || getDashboardPathForRole(user.role), { replace: true });
  };

  return (
    <main className="bg-network-grid flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="mb-6">
        <Link to="/" aria-label="Return to Global Skill-To-Job OS homepage">
          <BrandLogo />
        </Link>
      </div>

      <Card className="w-full max-w-md p-8">
        <p className="font-mono text-xs font-medium tracking-widest text-accent-bright uppercase">
          Account Access
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary">Sign in</h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Access your Talent Passport or employer workspace.
        </p>

        <div className="mt-6">
          <LoginForm onSubmit={handleLogin} />
        </div>

        <p className="mt-6 text-center text-sm text-ink-secondary">
          New to Global Skill-To-Job OS?{' '}
          <Link
            to="/register"
            className="font-semibold text-accent-bright underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </main>
  );
}
