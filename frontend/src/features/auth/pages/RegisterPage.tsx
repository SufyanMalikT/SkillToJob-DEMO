import { Link, useNavigate } from 'react-router-dom';
import { AuthPageShell } from '../components/AuthPageShell';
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
    <AuthPageShell
      eyebrow="Get Started"
      title="Create your account"
      description="Register as a Candidate or Employer to build or evaluate verified skill proof."
      maxWidthClassName="max-w-lg"
      footer={
        <p>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-accent-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <RegisterForm onSubmit={handleRegister} />
    </AuthPageShell>
  );
}
