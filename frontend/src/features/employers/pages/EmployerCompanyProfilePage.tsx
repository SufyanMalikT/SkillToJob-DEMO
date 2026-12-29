import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { FormField } from '../../../components/ui/FormField';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert, SuccessBanner } from '../../../components/ui/StateFeedback';
import {
  inputClassName,
  selectClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { getEmployerCompanyProfile, saveEmployerCompanyProfile } from '../employersApi';
import type { EmployerCompanyProfile, EmployerCompanyProfilePayload } from '../types';

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+',
] as const;

const MAX_LENGTHS = {
  company_name: 120,
  website_url: 255,
  industry: 100,
  company_size: 60,
  location: 120,
  description: 2000,
} as const;

type CompanyFieldErrors = Partial<Record<keyof EmployerCompanyProfilePayload, string>>;

function isValidHttpUrl(value: string): boolean {
  if (/\s/.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function validateCompanyProfileForm(values: EmployerCompanyProfilePayload): CompanyFieldErrors {
  const errors: CompanyFieldErrors = {};

  const companyName = values.company_name.trim();
  if (!companyName) {
    errors.company_name = 'Company name is required.';
  } else if (companyName.length > MAX_LENGTHS.company_name) {
    errors.company_name = `Company name cannot exceed ${MAX_LENGTHS.company_name} characters.`;
  }

  const websiteUrl = values.website_url.trim();
  if (websiteUrl) {
    if (websiteUrl.length > MAX_LENGTHS.website_url) {
      errors.website_url = `Website URL cannot exceed ${MAX_LENGTHS.website_url} characters.`;
    } else if (!isValidHttpUrl(websiteUrl)) {
      errors.website_url = 'Enter a valid URL starting with http:// or https://.';
    }
  }

  if (values.industry.trim().length > MAX_LENGTHS.industry) {
    errors.industry = `Industry cannot exceed ${MAX_LENGTHS.industry} characters.`;
  }
  if (values.company_size.trim().length > MAX_LENGTHS.company_size) {
    errors.company_size = `Company size cannot exceed ${MAX_LENGTHS.company_size} characters.`;
  }
  if (values.location.trim().length > MAX_LENGTHS.location) {
    errors.location = `Headquarters location cannot exceed ${MAX_LENGTHS.location} characters.`;
  }
  if (values.description.trim().length > MAX_LENGTHS.description) {
    errors.description = `Company description cannot exceed ${MAX_LENGTHS.description} characters.`;
  }

  return errors;
}

function toFormValues(profile: EmployerCompanyProfile): EmployerCompanyProfilePayload {
  return {
    company_name: profile.company_name,
    website_url: profile.website_url,
    industry: profile.industry,
    company_size: profile.company_size,
    location: profile.location,
    description: profile.description,
  };
}

export function EmployerCompanyProfilePage() {
  const [values, setValues] = useState<EmployerCompanyProfilePayload>({
    company_name: '',
    website_url: '',
    industry: '',
    company_size: '',
    location: '',
    description: '',
  });
  const [profileMeta, setProfileMeta] = useState<{
    has_profile: boolean;
    company_profile_completed: boolean;
    company_profile_completion_percentage: number;
    updated_at: string | null;
  }>({
    has_profile: false,
    company_profile_completed: false,
    company_profile_completion_percentage: 0,
    updated_at: null,
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [fieldErrors, setFieldErrors] = useState<CompanyFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitInFlightRef = useRef(false);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const profile = await getEmployerCompanyProfile();
        if (!active) return;

        setValues(toFormValues(profile));
        setProfileMeta({
          has_profile: profile.has_profile,
          company_profile_completed: profile.company_profile_completed,
          company_profile_completion_percentage: profile.company_profile_completion_percentage,
          updated_at: profile.updated_at,
        });
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load your company profile right now.',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleFieldChange = (field: keyof EmployerCompanyProfilePayload, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) {
      setServerError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitInFlightRef.current) {
      return;
    }

    setSuccessMessage(null);
    setServerError(null);

    const validationErrors = validateCompanyProfileForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);

    const payload: EmployerCompanyProfilePayload = {
      company_name: values.company_name.trim(),
      website_url: values.website_url.trim(),
      industry: values.industry.trim(),
      company_size: values.company_size.trim(),
      location: values.location.trim(),
      description: values.description.trim(),
    };

    const wasInitialCreation = !profileMeta.has_profile;

    try {
      const saved = await saveEmployerCompanyProfile(payload);
      setValues(toFormValues(saved));
      setProfileMeta({
        has_profile: saved.has_profile,
        company_profile_completed: saved.company_profile_completed,
        company_profile_completion_percentage: saved.company_profile_completion_percentage,
        updated_at: saved.updated_at,
      });
      setFieldErrors({});
      setSuccessMessage(
        wasInitialCreation
          ? 'Company profile created successfully.'
          : 'Company profile updated successfully.',
      );
    } catch (err) {
      if (err instanceof AuthApiError) {
        const mappedFieldErrors: CompanyFieldErrors = {};
        const fields: Array<keyof EmployerCompanyProfilePayload> = [
          'company_name',
          'website_url',
          'industry',
          'company_size',
          'location',
          'description',
        ];
        for (const field of fields) {
          const msg = err.fieldErrors[field]?.[0];
          if (msg) {
            mappedFieldErrors[field] = msg;
          }
        }
        if (Object.keys(mappedFieldErrors).length > 0) {
          setFieldErrors(mappedFieldErrors);
        }
        setServerError(err.message);
      } else {
        setServerError('Unable to save your company profile. Please try again.');
      }
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6" role="status" aria-label="Loading company profile">
        <p className="text-sm font-medium text-ink-secondary">Loading company profile...</p>
        <Card className="space-y-4 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <Skeleton className="h-24 w-full" />
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <ErrorAlert
          message={loadError}
          detail="Check your connection or employer permissions and try again."
          onRetry={() => {
            setLoading(true);
            setLoadError(null);
            setReloadTick((prev) => prev + 1);
          }}
        />
      </div>
    );
  }

  const hasCustomSize =
    values.company_size !== '' &&
    !COMPANY_SIZE_OPTIONS.includes(values.company_size as (typeof COMPANY_SIZE_OPTIONS)[number]);

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Company Profile
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {profileMeta.has_profile
              ? 'Manage your organization profile details displayed across your employer workspace.'
              : 'Create your organization profile to establish your company identity on SkillToJob.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Badge variant={profileMeta.company_profile_completed ? 'verified' : 'accent'}>
            {profileMeta.company_profile_completed
              ? '100% Complete'
              : `${profileMeta.company_profile_completion_percentage}% Complete`}
          </Badge>
        </div>
      </div>

      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {!profileMeta.has_profile && (
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-4 py-3 text-sm text-ink-secondary">
              No company profile has been saved yet. Enter your company name and optional
              organization details below to create your profile.
            </div>
          )}

          {serverError && <ErrorAlert message={serverError} />}

          {successMessage && (
            <SuccessBanner
              message={successMessage}
              onDismiss={() => setSuccessMessage(null)}
            />
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              id="company-name"
              label="Company name"
              required
              error={fieldErrors.company_name}
            >
              <input
                id="company-name"
                name="company_name"
                type="text"
                required
                maxLength={MAX_LENGTHS.company_name}
                value={values.company_name}
                onChange={(e) => handleFieldChange('company_name', e.target.value)}
                aria-invalid={Boolean(fieldErrors.company_name)}
                placeholder="e.g. Compiler Systems Labs"
                className={inputClassName}
              />
            </FormField>

            <FormField
              id="company-website"
              label="Website"
              hint="Include http:// or https://"
              error={fieldErrors.website_url}
            >
              <input
                id="company-website"
                name="website_url"
                type="url"
                maxLength={MAX_LENGTHS.website_url}
                value={values.website_url}
                onChange={(e) => handleFieldChange('website_url', e.target.value)}
                aria-invalid={Boolean(fieldErrors.website_url)}
                placeholder="https://company.example.com"
                className={inputClassName}
              />
            </FormField>

            <FormField id="company-industry" label="Industry" error={fieldErrors.industry}>
              <input
                id="company-industry"
                name="industry"
                type="text"
                maxLength={MAX_LENGTHS.industry}
                value={values.industry}
                onChange={(e) => handleFieldChange('industry', e.target.value)}
                aria-invalid={Boolean(fieldErrors.industry)}
                placeholder="e.g. Developer Tools & Infrastructure"
                className={inputClassName}
              />
            </FormField>

            <FormField id="company-size" label="Company size" error={fieldErrors.company_size}>
              <select
                id="company-size"
                name="company_size"
                value={values.company_size}
                onChange={(e) => handleFieldChange('company_size', e.target.value)}
                aria-invalid={Boolean(fieldErrors.company_size)}
                className={selectClassName}
              >
                <option value="">Select company size</option>
                {hasCustomSize && <option value={values.company_size}>{values.company_size}</option>}
                {COMPANY_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} employees
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="company-location"
              label="Headquarters / location"
              error={fieldErrors.location}
              className="sm:col-span-2"
            >
              <input
                id="company-location"
                name="location"
                type="text"
                maxLength={MAX_LENGTHS.location}
                value={values.location}
                onChange={(e) => handleFieldChange('location', e.target.value)}
                aria-invalid={Boolean(fieldErrors.location)}
                placeholder="e.g. New York, NY"
                className={inputClassName}
              />
            </FormField>

            <FormField
              id="company-description"
              label="Company description"
              hint="Share what your engineering team builds and what competencies you value."
              error={fieldErrors.description}
              className="sm:col-span-2"
            >
              <textarea
                id="company-description"
                name="description"
                rows={4}
                maxLength={MAX_LENGTHS.description}
                value={values.description}
                onChange={(e) => handleFieldChange('description', e.target.value)}
                aria-invalid={Boolean(fieldErrors.description)}
                placeholder="Describe your company mission, engineering culture, and products..."
                className={textareaClassName}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-4">
            <span className="font-mono text-xs text-ink-muted">
              {profileMeta.updated_at
                ? `Last updated ${new Date(profileMeta.updated_at).toLocaleDateString()}`
                : 'Not yet saved'}
            </span>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : profileMeta.has_profile
                  ? 'Save Company Profile'
                  : 'Create Company Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </section>
  );
}
