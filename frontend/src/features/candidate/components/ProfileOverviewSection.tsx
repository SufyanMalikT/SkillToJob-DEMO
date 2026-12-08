import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { updateCandidateProfile } from '../candidateApi';
import type { AvailabilityStatus, CandidateProfile, ProfileVisibility } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

interface ProfileOverviewSectionProps {
  profile: CandidateProfile;
  onUpdated: (profile: CandidateProfile) => void;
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

  return (
    <ProfileSectionCard
      title="Candidate Overview & Links"
      subtitle="Your primary professional summary and external portfolio links."
      action={
        !isEditing ? (
          <Button variant="secondary" size="sm" onClick={startEdit}>
            Edit profile
          </Button>
        ) : null
      }
    >
      {success && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-status-verified/35 bg-status-verified/10 px-4 py-2.5 text-sm text-emerald-200"
        >
          {success}
        </div>
      )}

      {!isEditing ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-ink-primary">
                {profile.first_name} {profile.last_name}
              </h3>
              <p className="text-sm text-ink-secondary">
                {profile.headline || 'No headline added yet.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">Visibility: {profile.visibility.replace('_', ' ')}</Badge>
              <Badge variant="accent">{profile.availability_status.replaceAll('_', ' ')}</Badge>
            </div>
          </div>

          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary">
            {profile.bio || 'Add a short biography to describe your background and focus.'}
          </p>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-line-subtle bg-canvas/70 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Location</dt>
              <dd className="mt-0.5 text-ink-primary">{profile.location || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Experience</dt>
              <dd className="mt-0.5 text-ink-primary">
                {profile.years_of_experience !== null
                  ? `${profile.years_of_experience} years`
                  : 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-ink-muted uppercase">GitHub</dt>
              <dd className="mt-0.5 truncate text-ink-primary">
                {profile.github_url || 'Not added'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-ink-muted uppercase">LinkedIn</dt>
              <dd className="mt-0.5 truncate text-ink-primary">
                {profile.linkedin_url || 'Not added'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Portfolio</dt>
              <dd className="mt-0.5 truncate text-ink-primary">
                {profile.portfolio_url || 'Not added'}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger/35 bg-status-danger/10 px-4 py-2.5 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cand-headline" className={labelClassName}>
              Headline
            </label>
            <input
              id="cand-headline"
              type="text"
              maxLength={160}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Full-Stack Python & React Engineer"
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div>
            <label htmlFor="cand-bio" className={labelClassName}>
              Biography
            </label>
            <textarea
              id="cand-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cand-location" className={labelClassName}>
                Location
              </label>
              <input
                id="cand-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>

            <div>
              <label htmlFor="cand-years" className={labelClassName}>
                Years of experience
              </label>
              <input
                id="cand-years"
                type="number"
                min={0}
                max={60}
                value={yearsExp}
                onChange={(e) => setYearsExp(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>

            <div>
              <label htmlFor="cand-visibility" className={labelClassName}>
                Profile visibility
              </label>
              <select
                id="cand-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="PUBLIC">Public</option>
                <option value="EMPLOYERS_ONLY">Employers Only</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>

            <div>
              <label htmlFor="cand-availability" className={labelClassName}>
                Availability
              </label>
              <select
                id="cand-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="OPEN_TO_OPPORTUNITIES">Open to Opportunities</option>
                <option value="ACTIVELY_LOOKING">Actively Looking</option>
                <option value="NOT_AVAILABLE">Not Available</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="cand-github" className={labelClassName}>
                GitHub URL
              </label>
              <input
                id="cand-github"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/..."
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="cand-linkedin" className={labelClassName}>
                LinkedIn URL
              </label>
              <input
                id="cand-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="cand-portfolio" className={labelClassName}>
                Portfolio URL
              </label>
              <input
                id="cand-portfolio"
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save profile'}
            </Button>
            <Button variant="secondary" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </ProfileSectionCard>
  );
}
