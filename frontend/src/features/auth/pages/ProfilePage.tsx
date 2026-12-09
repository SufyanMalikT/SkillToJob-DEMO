import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { FormField } from '../../../components/ui/FormField';
import { ErrorAlert, SuccessBanner } from '../../../components/ui/StateFeedback';
import { inputClassName } from '../../../components/ui/formStyles';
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
        <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">Account</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">Your Profile</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Account details retrieved from the backend authentication service.
        </p>
      </div>

      <Card className="p-6">
        <dl className="grid grid-cols-1 gap-4 rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-ink-muted">Email</dt>
            <dd className="mt-1 text-sm font-semibold text-ink-primary">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Role</dt>
            <dd className="mt-1">
              <Badge variant="accent">{user.role}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">User ID</dt>
            <dd className="mt-1 truncate font-mono text-xs text-ink-secondary tabular-nums">
              {user.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Joined</dt>
            <dd className="mt-1 font-mono text-xs text-ink-secondary tabular-nums">
              {new Date(user.date_joined).toLocaleDateString()}
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {serverError && <ErrorAlert message={serverError} />}

          {successMessage && (
            <SuccessBanner
              message={successMessage}
              onDismiss={() => setSuccessMessage(null)}
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="profile-first-name" label="First name" error={errors.first_name}>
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
                className={inputClassName}
              />
            </FormField>

            <FormField id="profile-last-name" label="Last name" error={errors.last_name}>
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
                className={inputClassName}
              />
            </FormField>
          </div>

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save changes'}
          </Button>
        </form>
      </Card>
    </section>
  );
}
