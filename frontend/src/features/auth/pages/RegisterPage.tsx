import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { Card } from '../../../components/ui/Card';
import { RegisterForm } from '../components/RegisterForm';
import { getDashboardPathForRole } from '../roleRoutes';
import type { RegisterPayload } from '../types';
import { useAuth } from '../useAuth';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleRegister = async (payload: RegisterPayload) => {
    const user = await register(payload);
    navigate(getDashboardPathForRole(user.role), { replace: true });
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
          Get Started
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary">
          Create your account
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Register as a Candidate or Employer to continue.
        </p>

        <div className="mt-6">
          <RegisterForm onSubmit={handleRegister} />
        </div>

        <p className="mt-6 text-center text-sm text-ink-secondary">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-accent-bright underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
