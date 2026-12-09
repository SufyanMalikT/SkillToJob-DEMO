import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { ErrorAlert, SuccessBanner } from '../../../components/ui/StateFeedback';
import {
  inputClassName,
  selectClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import {
  availabilityLabels,
  safeExternalHref,
  visibilityLabels,
} from '../../passport/formatters';
import { updateCandidateProfile } from '../candidateApi';
import type { AvailabilityStatus, CandidateProfile, ProfileVisibility } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

interface ProfileOverviewSectionProps {
  profile: CandidateProfile;
  onUpdated: (profile: CandidateProfile) => void;
}

const visibilityDescriptions: Record<ProfileVisibility, string> = {
  PUBLIC: 'Visible in employer talent discovery and public passport previews.',
  EMPLOYERS_ONLY: 'Visible only to authenticated employer accounts.',
  PRIVATE: 'Hidden from employer talent discovery while you prepare your record.',
};

function getVisibilityVariant(visibility: ProfileVisibility) {
  if (visibility === 'PUBLIC') return 'verified' as const;
  if (visibility === 'EMPLOYERS_ONLY') return 'evidence' as const;
  return 'neutral' as const;
}

export function ProfileOverviewSection({ profile, onUpdated }: ProfileOverviewSectionProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [headline, setHeadline] = useState(profile.headline);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [visibility, setVisibility] = useState<ProfileVisibility>(profile.visibility);
  const [availability, setAvailability] = useState<AvailabilityStatus>(profile.availability_status);
  const [yearsExp, setYearsExp] = useState(
    profile.years_of_experience !== null ? String(profile.years_of_experience) : '',
  );
  const [githubUrl, setGithubUrl] = useState(profile.github_url);
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedin_url);
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolio_url);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const startEdit = () => {
    setHeadline(profile.headline);
    setBio(profile.bio);
    setLocation(profile.location);
    setVisibility(profile.visibility);
    setAvailability(profile.availability_status);
    setYearsExp(profile.years_of_experience !== null ? String(profile.years_of_experience) : '');
    setGithubUrl(profile.github_url);
    setLinkedinUrl(profile.linkedin_url);
    setPortfolioUrl(profile.portfolio_url);
    setError(null);
    setSuccess(null);
    setIsEditing(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateCandidateProfile({
        headline: headline.trim(),
        bio: bio.trim(),
        location: location.trim(),
        visibility,
        availability_status: availability,
        years_of_experience: yearsExp.trim() === '' ? null : Number(yearsExp),
        github_url: githubUrl.trim(),
        linkedin_url: linkedinUrl.trim(),
        portfolio_url: portfolioUrl.trim(),
      });
      onUpdated(updated);
      setIsEditing(false);
      setSuccess('Candidate profile updated.');
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Unable to save profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const githubHref = safeExternalHref(profile.github_url);
  const linkedinHref = safeExternalHref(profile.linkedin_url);
  const portfolioHref = safeExternalHref(profile.portfolio_url);

  return (
    <ProfileSectionCard
      id="overview"
      title="Candidate Overview & Visibility"
      subtitle="Your primary professional summary, privacy visibility, and external links."
      action={
        !isEditing ? (
          <Button variant="secondary" size="sm" onClick={startEdit}>
            Edit profile
          </Button>
        ) : null
      }
    >
      {success && (
        <SuccessBanner message={success} onDismiss={() => setSuccess(null)} className="mb-5" />
      )}

      {!isEditing ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-ink-primary">
                {profile.first_name} {profile.last_name}
              </h3>
              <p className="text-sm text-ink-secondary">
                {profile.headline || (
                  <span className="text-ink-muted">
                    No professional headline added yet — add one so employers understand your focus.
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={getVisibilityVariant(profile.visibility)}>
                Visibility: {visibilityLabels[profile.visibility]}
              </Badge>
              <Badge variant="accent">{availabilityLabels[profile.availability_status]}</Badge>
            </div>
          </div>

          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-4 py-3 text-xs text-ink-secondary">
            <span className="font-semibold text-ink-primary">Privacy setting:</span>{' '}
            {visibilityDescriptions[profile.visibility]}
          </div>

          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary">
            {profile.bio || (
              <span className="text-ink-muted">
                Add a short biography describing your engineering background, core strengths, and
                target roles.
              </span>
            )}
          </p>

          <dl className="grid grid-cols-1 gap-4 rounded-[var(--radius-panel)] border border-line-subtle bg-subtle/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-ink-muted">Location</dt>
              <dd className="mt-1 text-ink-primary">
                {profile.location || <span className="text-ink-muted">Not specified</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-muted">Experience</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-ink-primary">
                {profile.years_of_experience !== null ? (
                  `${profile.years_of_experience} years`
                ) : (
                  <span className="font-sans text-ink-muted">Not specified</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-muted">GitHub</dt>
              <dd className="mt-1 truncate text-ink-primary">
                {githubHref ? (
                  <a
                    href={githubHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-primary hover:underline"
                  >
                    {profile.github_url}
                  </a>
                ) : (
                  <span className="text-ink-muted">Not added</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-muted">LinkedIn</dt>
              <dd className="mt-1 truncate text-ink-primary">
                {linkedinHref ? (
                  <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-primary hover:underline"
                  >
                    {profile.linkedin_url}
                  </a>
                ) : (
                  <span className="text-ink-muted">Not added</span>
                )}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-ink-muted">Portfolio</dt>
              <dd className="mt-1 truncate text-ink-primary">
                {portfolioHref ? (
                  <a
                    href={portfolioHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-primary hover:underline"
                  >
                    {profile.portfolio_url}
                  </a>
                ) : (
                  <span className="text-ink-muted">Not added</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <ErrorAlert message={error} />}

          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle/60 px-4 py-3 text-xs text-ink-secondary">
            Editing mode — all fields below are optional unless marked with{' '}
            <span className="font-semibold text-status-danger-fg">*</span>. Visibility controls who
            can discover your profile and Skill Passport.
          </div>

          <FormField
            id="cand-headline"
            label="Headline"
            hint="Optional — displayed beneath your name on your Skill Passport (max 160 characters)."
          >
            <input
              id="cand-headline"
              type="text"
              maxLength={160}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Full-Stack Python & React Engineer"
              className={inputClassName}
            />
          </FormField>

          <FormField
            id="cand-bio"
            label="Biography"
            hint="Optional — summarize your background, technical focus, and career goals."
          >
            <textarea
              id="cand-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={textareaClassName}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="cand-location" label="Location" hint="Optional">
              <input
                id="cand-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. London, UK or Remote"
                className={inputClassName}
              />
            </FormField>

            <FormField id="cand-years" label="Years of experience" hint="Optional (0–60)">
              <input
                id="cand-years"
                type="number"
                min={0}
                max={60}
                value={yearsExp}
                onChange={(e) => setYearsExp(e.target.value)}
                className={inputClassName}
              />
            </FormField>

            <FormField
              id="cand-visibility"
              label="Profile visibility"
              hint={visibilityDescriptions[visibility]}
            >
              <select
                id="cand-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}
                className={selectClassName}
              >
                <option value="PUBLIC">Public</option>
                <option value="EMPLOYERS_ONLY">Employers Only</option>
                <option value="PRIVATE">Private</option>
              </select>
            </FormField>

            <FormField id="cand-availability" label="Availability">
              <select
                id="cand-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                className={selectClassName}
              >
                <option value="OPEN_TO_OPPORTUNITIES">Open to Opportunities</option>
                <option value="ACTIVELY_LOOKING">Actively Looking</option>
                <option value="NOT_AVAILABLE">Not Available</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField id="cand-github" label="GitHub URL" hint="Optional">
              <input
                id="cand-github"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/..."
                className={inputClassName}
              />
            </FormField>
            <FormField id="cand-linkedin" label="LinkedIn URL" hint="Optional">
              <input
                id="cand-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className={inputClassName}
              />
            </FormField>
            <FormField id="cand-portfolio" label="Portfolio URL" hint="Optional">
              <input
                id="cand-portfolio"
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-line-subtle pt-4">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save profile'}
            </Button>
            <Button variant="secondary" onClick={() => setIsEditing(false)} disabled={isSaving}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </ProfileSectionCard>
  );
}
