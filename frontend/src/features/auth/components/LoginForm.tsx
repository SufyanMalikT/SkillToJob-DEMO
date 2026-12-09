import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { fieldErrorClassName, inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../authApi';
import type { LoginPayload } from '../types';
import { validateLoginForm, type LoginFormValues, type ValidationErrors } from '../validation';

interface LoginFormProps {
  onSubmit: (payload: LoginPayload) => Promise<void>;
}

function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
        <line x1="2" x2="22" y1="2" y2="22" />
      </svg>
    );
  }
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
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
      {serverError && <ErrorAlert message={serverError} />}

      <FormField id="login-email" label="Email address" error={errors.email}>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          required
          placeholder="you@example.com"
          value={values.email}
          onChange={(e) => handleChange('email', e.target.value)}
          aria-invalid={Boolean(errors.email)}
          className={inputClassName}
        />
      </FormField>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="login-password" className={labelClassName}>
            Password
          </label>
          <button
            type="button"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-1.5 py-0.5 text-xs font-medium text-accent-primary transition-colors hover:bg-accent-tint hover:text-accent-hover"
          >
            <PasswordVisibilityIcon visible={showPassword} />
            <span>{showPassword ? 'Hide password' : 'Show password'}</span>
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
          <p id="login-password-error" role="alert" className={fieldErrorClassName}>
            {errors.password}
          </p>
        )}
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </Button>
    </form>
  );
}
