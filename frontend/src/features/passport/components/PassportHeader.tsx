import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import type { ProfileVisibility } from '../../candidate/types';
import { availabilityLabels, safeExternalHref, visibilityLabels } from '../formatters';
import type { PassportProfile } from '../types';

interface PassportHeaderProps {
  profile: PassportProfile;
}

function getVisibilityVariant(visibility: ProfileVisibility) {
  if (visibility === 'PUBLIC') return 'verified' as const;
  if (visibility === 'EMPLOYERS_ONLY') return 'evidence' as const;
  return 'neutral' as const;
}

export function PassportHeader({ profile }: PassportHeaderProps) {
  const fullName = `${profile.first_name} ${profile.last_name}`.trim() || 'Candidate';
  const githubHref = safeExternalHref(profile.github_url);
  const linkedinHref = safeExternalHref(profile.linkedin_url);
  const portfolioHref = safeExternalHref(profile.portfolio_url);

  const externalLinks = [
    githubHref ? { label: 'GitHub', href: githubHref } : null,
    linkedinHref ? { label: 'LinkedIn', href: linkedinHref } : null,
    portfolioHref ? { label: 'Portfolio', href: portfolioHref } : null,
  ].filter((item): item is { label: string; href: string } => item !== null);

  return (
    <Card className="p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
            Candidate Skill Passport
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            {fullName}
          </h1>
          <p className="text-base text-ink-secondary">
            {profile.headline || 'Add a professional headline in your candidate profile.'}
          </p>
          {profile.bio && (
            <p className="pt-1 text-sm leading-relaxed text-ink-secondary">{profile.bio}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant={getVisibilityVariant(profile.visibility)}>
            Visibility: {visibilityLabels[profile.visibility]}
          </Badge>
          <Link
            to="/candidate/profile"
            className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
          >
            Edit Candidate Profile
          </Link>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-4 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-1.5">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5 text-ink-muted"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M8 14s4.5-4.1 4.5-7.8a4.5 4.5 0 1 0-9 0C3.5 9.9 8 14 8 14Z" />
              <circle cx="8" cy="6.2" r="1.5" />
            </svg>
            <span>{profile.location || 'Location not specified'}</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5 text-ink-muted"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <rect x="2" y="4.5" width="12" height="9" rx="1.5" />
              <path d="M5.5 4.5V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5" />
            </svg>
            <span>{availabilityLabels[profile.availability_status]}</span>
          </span>

          {profile.years_of_experience !== null && (
            <span className="inline-flex items-center gap-1.5">
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5 text-ink-muted"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <circle cx="8" cy="8" r="5.5" />
                <path d="M8 5v3.2l2 1.2" strokeLinecap="round" />
              </svg>
              <span className="font-mono tabular-nums">
                {profile.years_of_experience} yrs experience
              </span>
            </span>
          )}
        </div>

        {externalLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-4">
            {externalLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent-primary transition-colors hover:underline"
              >
                <span>{link.label}</span>
                <svg
                  aria-hidden="true"
                  className="h-3 w-3"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path d="M6 3.5h6.5V10M12.5 3.5 5 11" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
