import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../authApi';
import { useAuth } from '../useAuth';
import { validateProfileForm, type ProfileFormValues, type ValidationErrors } from '../validation';

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [values, setValues] = useState<ProfileFormValues>({
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
  });
  const [errors, setErrors] = useState<ValidationErrors<ProfileFormValues>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSuccessMessage(null);

    const validationErrors = validateProfileForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setServerError(null);

    try {
      await updateProfile({
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
      });
      setSuccessMessage('Profile updated successfully.');
    } catch (error) {
      if (error instanceof AuthApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to update profile. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">Account</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">Your Profile</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Account details retrieved from the backend authentication service.
        </p>
      </div>

      <Card className="p-6">
        <dl className="grid grid-cols-1 gap-4 rounded-xl border border-line-subtle bg-canvas/70 p-4 sm:grid-cols-2">
          <div>
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Email</dt>
            <dd className="mt-1 text-sm font-semibold text-ink-primary">{user.email}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Role</dt>
            <dd className="mt-1">
              <Badge variant="accent">{user.role}</Badge>
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] text-ink-muted uppercase">User ID</dt>
            <dd className="mt-1 truncate font-mono text-xs text-ink-secondary">{user.id}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] text-ink-muted uppercase">Joined</dt>
            <dd className="mt-1 text-sm text-ink-secondary">
              {new Date(user.date_joined).toLocaleDateString()}
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-sm text-rose-200"
            >
              {serverError}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="rounded-lg border border-status-verified/35 bg-status-verified/10 px-4 py-3 text-sm text-emerald-200"
            >
              {successMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-first-name" className={labelClassName}>
                First name
              </label>
              <input
                id="profile-first-name"
                name="first_name"
                type="text"
                autoComplete="given-name"
                required
                value={values.first_name}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, first_name: e.target.value }));
                  if (errors.first_name) {
                    setErrors((prev) => ({ ...prev, first_name: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.first_name)}
                aria-describedby={errors.first_name ? 'profile-first-name-error' : undefined}
                className={`mt-1.5 ${inputClassName}`}
              />
              {errors.first_name && (
                <p id="profile-first-name-error" className="mt-1 text-xs font-medium text-rose-300">
                  {errors.first_name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="profile-last-name" className={labelClassName}>
                Last name
              </label>
              <input
                id="profile-last-name"
                name="last_name"
                type="text"
                autoComplete="family-name"
                required
                value={values.last_name}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, last_name: e.target.value }));
                  if (errors.last_name) {
                    setErrors((prev) => ({ ...prev, last_name: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.last_name)}
                aria-describedby={errors.last_name ? 'profile-last-name-error' : undefined}
                className={`mt-1.5 ${inputClassName}`}
              />
              {errors.last_name && (
                <p id="profile-last-name-error" className="mt-1 text-xs font-medium text-rose-300">
                  {errors.last_name}
                </p>
              )}
            </div>
          </div>

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save changes'}
          </Button>
        </form>
      </Card>
    </section>
  );
}
