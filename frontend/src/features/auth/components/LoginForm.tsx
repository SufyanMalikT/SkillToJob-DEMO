import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../authApi';
import type { LoginPayload } from '../types';
import { validateLoginForm, type LoginFormValues, type ValidationErrors } from '../validation';

interface LoginFormProps {
  onSubmit: (payload: LoginPayload) => Promise<void>;
}

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [values, setValues] = useState<LoginFormValues>({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<ValidationErrors<LoginFormValues>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field: keyof LoginFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) {
      setServerError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validateLoginForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setServerError(null);

    try {
      await onSubmit({
        email: values.email.trim(),
        password: values.password,
      });
    } catch (error) {
      if (error instanceof AuthApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-sm text-rose-200"
        >
          {serverError}
        </div>
      )}

      <div>
        <label htmlFor="login-email" className={labelClassName}>
          Email address
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          required
          value={values.email}
          onChange={(e) => handleChange('email', e.target.value)}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
          className={`mt-1.5 ${inputClassName}`}
        />
        {errors.email && (
          <p id="login-email-error" className="mt-1.5 text-xs font-medium text-rose-300">
            {errors.email}
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="login-password" className={labelClassName}>
            Password
          </label>
          <button
            type="button"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((prev) => !prev)}
            className="text-xs font-medium text-accent-bright hover:text-ink-primary"
          >
            {showPassword ? 'Hide password' : 'Show password'}
          </button>
        </div>
        <input
          id="login-password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={values.password}
          onChange={(e) => handleChange('password', e.target.value)}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'login-password-error' : undefined}
          className={`mt-1.5 ${inputClassName}`}
        />
        {errors.password && (
          <p id="login-password-error" className="mt-1.5 text-xs font-medium text-rose-300">
            {errors.password}
          </p>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </Button>
    </form>
  );
}
