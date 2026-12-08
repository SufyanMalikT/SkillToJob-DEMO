import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../authApi';
import type { PublicRegistrationRole, RegisterPayload } from '../types';
import {
  validateRegisterForm,
  type RegisterFormValues,
  type ValidationErrors,
} from '../validation';

interface RegisterFormProps {
  onSubmit: (payload: RegisterPayload) => Promise<void>;
}

export function RegisterForm({ onSubmit }: RegisterFormProps) {
  const [values, setValues] = useState<RegisterFormValues>({
    email: '',
    first_name: '',
    last_name: '',
    password: '',
    confirmPassword: '',
    role: 'CANDIDATE',
  });
  const [errors, setErrors] = useState<ValidationErrors<RegisterFormValues>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field: keyof RegisterFormValues, value: string) => {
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
    const validationErrors = validateRegisterForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setServerError(null);

    try {
      await onSubmit({
        email: values.email.trim(),
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        password: values.password,
        role: values.role,
      });
    } catch (error) {
      if (error instanceof AuthApiError) {
        const mappedErrors: ValidationErrors<RegisterFormValues> = {};
        if (error.fieldErrors.email?.[0]) {
          mappedErrors.email = error.fieldErrors.email[0];
        }
        if (error.fieldErrors.first_name?.[0]) {
          mappedErrors.first_name = error.fieldErrors.first_name[0];
        }
        if (error.fieldErrors.last_name?.[0]) {
          mappedErrors.last_name = error.fieldErrors.last_name[0];
        }
        if (error.fieldErrors.password?.[0]) {
          mappedErrors.password = error.fieldErrors.password[0];
        }
        if (Object.keys(mappedErrors).length > 0) {
          setErrors(mappedErrors);
        }
        setServerError(error.message);
      } else {
        setServerError('Unable to create account. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-sm text-rose-200"
        >
          {serverError}
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className={labelClassName}>Account type</legend>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              { value: 'CANDIDATE', label: 'Candidate' },
              { value: 'EMPLOYER', label: 'Employer' },
            ] as const
          ).map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-sm font-medium transition ${
                values.role === option.value
                  ? 'border-accent-bright bg-accent-primary/15 text-ink-primary'
                  : 'border-line-subtle bg-canvas/70 text-ink-secondary hover:border-line-strong'
              }`}
            >
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={values.role === option.value}
                onChange={(e) => handleChange('role', e.target.value as PublicRegistrationRole)}
                className="accent-cyan-400"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="register-first-name" className={labelClassName}>
            First name
          </label>
          <input
            id="register-first-name"
            name="first_name"
            type="text"
            autoComplete="given-name"
            required
            value={values.first_name}
            onChange={(e) => handleChange('first_name', e.target.value)}
            aria-invalid={Boolean(errors.first_name)}
            aria-describedby={errors.first_name ? 'register-first-name-error' : undefined}
            className={`mt-1.5 ${inputClassName}`}
          />
          {errors.first_name && (
            <p id="register-first-name-error" className="mt-1 text-xs font-medium text-rose-300">
              {errors.first_name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="register-last-name" className={labelClassName}>
            Last name
          </label>
          <input
            id="register-last-name"
            name="last_name"
            type="text"
            autoComplete="family-name"
            required
            value={values.last_name}
            onChange={(e) => handleChange('last_name', e.target.value)}
            aria-invalid={Boolean(errors.last_name)}
            aria-describedby={errors.last_name ? 'register-last-name-error' : undefined}
            className={`mt-1.5 ${inputClassName}`}
          />
          {errors.last_name && (
            <p id="register-last-name-error" className="mt-1 text-xs font-medium text-rose-300">
              {errors.last_name}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="register-email" className={labelClassName}>
          Email address
        </label>
        <input
          id="register-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          required
          value={values.email}
          onChange={(e) => handleChange('email', e.target.value)}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'register-email-error' : undefined}
          className={`mt-1.5 ${inputClassName}`}
        />
        {errors.email && (
          <p id="register-email-error" className="mt-1 text-xs font-medium text-rose-300">
            {errors.email}
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="register-password" className={labelClassName}>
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
          id="register-password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          minLength={8}
          required
          value={values.password}
          onChange={(e) => handleChange('password', e.target.value)}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            errors.password ? 'register-password-error' : 'register-password-help'
          }
          className={`mt-1.5 ${inputClassName}`}
        />
        <p id="register-password-help" className="mt-1 text-xs text-ink-muted">
          Minimum 8 characters.
        </p>
        {errors.password && (
          <p id="register-password-error" className="mt-1 text-xs font-medium text-rose-300">
            {errors.password}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="register-confirm-password" className={labelClassName}>
          Confirm password
        </label>
        <input
          id="register-confirm-password"
          name="confirmPassword"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          value={values.confirmPassword}
          onChange={(e) => handleChange('confirmPassword', e.target.value)}
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={errors.confirmPassword ? 'register-confirm-password-error' : undefined}
          className={`mt-1.5 ${inputClassName}`}
        />
        {errors.confirmPassword && (
          <p
            id="register-confirm-password-error"
            className="mt-1 text-xs font-medium text-rose-300"
          >
            {errors.confirmPassword}
          </p>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Creating account...' : 'Create account'}
      </Button>
    </form>
  );
}
