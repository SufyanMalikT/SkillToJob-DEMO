import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthPageShell } from '../components/AuthPageShell';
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
    <AuthPageShell
      eyebrow="Account Access"
      title="Sign in"
      description="Access your Skill Passport, practical assessments, or employer workspace."
      footer={
        <p>
          New to Global Skill-To-Job OS?{' '}
          <Link
            to="/register"
            className="font-semibold text-accent-primary underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <LoginForm onSubmit={handleLogin} />
    </AuthPageShell>
  );
}
