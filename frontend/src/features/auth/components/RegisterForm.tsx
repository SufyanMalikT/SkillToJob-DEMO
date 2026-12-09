import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import {
  fieldErrorClassName,
  fieldHintClassName,
  inputClassName,
  labelClassName,
} from '../../../components/ui/formStyles';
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

const ROLE_OPTIONS: Array<{
  value: PublicRegistrationRole;
  label: string;
  description: string;
}> = [
  {
    value: 'CANDIDATE',
    label: 'Candidate',
    description: 'Build a verified Skill Passport',
  },
  {
    value: 'EMPLOYER',
    label: 'Employer',
    description: 'Search & shortlist verified talent',
  },
];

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
      {serverError && <ErrorAlert message={serverError} />}

      <fieldset className="space-y-2">
        <legend className={labelClassName}>Account type</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ROLE_OPTIONS.map((option) => {
            const isSelected = values.role === option.value;
            const inputId = `register-role-${option.value.toLowerCase()}`;
            const descId = `${inputId}-desc`;
            return (
              <div
                key={option.value}
                onClick={() => handleChange('role', option.value)}
                className={`cursor-pointer rounded-[var(--radius-control)] border px-3.5 py-3 transition-colors duration-150 ${
                  isSelected
                    ? 'border-accent-primary bg-accent-tint text-ink-primary'
                    : 'border-line-subtle bg-surface text-ink-secondary hover:border-line-strong hover:bg-elevated/60'
                }`}
              >
                <label htmlFor={inputId} className="flex cursor-pointer items-center gap-2.5">
                  <input
                    id={inputId}
                    type="radio"
                    name="role"
                    value={option.value}
                    checked={isSelected}
                    onChange={(e) => handleChange('role', e.target.value as PublicRegistrationRole)}
                    aria-describedby={descId}
                    className="accent-accent-primary"
                  />
                  <span className="text-sm font-semibold text-ink-primary">{option.label}</span>
                </label>
                <p id={descId} className="mt-1 pl-6 text-xs text-ink-secondary">
                  {option.description}
                </p>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="register-first-name" label="First name" error={errors.first_name}>
          <input
            id="register-first-name"
            name="first_name"
            type="text"
            autoComplete="given-name"
            required
            value={values.first_name}
            onChange={(e) => handleChange('first_name', e.target.value)}
            aria-invalid={Boolean(errors.first_name)}
            className={inputClassName}
          />
        </FormField>

        <FormField id="register-last-name" label="Last name" error={errors.last_name}>
          <input
            id="register-last-name"
            name="last_name"
            type="text"
            autoComplete="family-name"
            required
            value={values.last_name}
            onChange={(e) => handleChange('last_name', e.target.value)}
            aria-invalid={Boolean(errors.last_name)}
            className={inputClassName}
          />
        </FormField>
      </div>

      <FormField id="register-email" label="Email address" error={errors.email}>
        <input
          id="register-email"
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
          <label htmlFor="register-password" className={labelClassName}>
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
        {!errors.password && (
          <p id="register-password-help" className={fieldHintClassName}>
            Use at least 8 characters with a mix of letters, numbers, or symbols.
          </p>
        )}
        {errors.password && (
          <p id="register-password-error" role="alert" className={fieldErrorClassName}>
            {errors.password}
          </p>
        )}
      </div>

      <FormField
        id="register-confirm-password"
        label="Confirm password"
        error={errors.confirmPassword}
      >
        <input
          id="register-confirm-password"
          name="confirmPassword"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          value={values.confirmPassword}
          onChange={(e) => handleChange('confirmPassword', e.target.value)}
          aria-invalid={Boolean(errors.confirmPassword)}
          className={inputClassName}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting ? 'Creating account...' : 'Create account'}
      </Button>
    </form>
  );
}
