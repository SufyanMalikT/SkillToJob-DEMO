import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { availabilityLabels, safeExternalHref } from '../../passport/formatters';
import type { EmployerPassportProfile } from '../types';

interface EmployerPassportHeaderProps {
  profile: EmployerPassportProfile;
  backTo?: string;
  backLabel?: string;
}

export function EmployerPassportHeader({
  profile,
  backTo = '/employer/talent',
  backLabel = '← Back to Talent Discovery',
}: EmployerPassportHeaderProps) {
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
          <div className="flex items-center gap-3">
            <Link to={backTo} className="text-xs font-medium text-accent-bright hover:underline">
              {backLabel}
            </Link>
          </div>
          <p className="font-mono text-xs font-medium tracking-widest text-accent-teal uppercase">
            Employer Verified Candidate Passport
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            {fullName}
          </h1>
          <p className="text-base text-ink-secondary">
            {profile.headline || 'No professional headline specified.'}
          </p>
          {profile.bio && (
            <p className="pt-1 text-sm leading-relaxed text-ink-secondary">{profile.bio}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="verified">Verified Profile</Badge>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-4 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{profile.location || 'Location not specified'}</span>
          <span aria-hidden="true" className="text-ink-muted">·</span>
          <span>{availabilityLabels[profile.availability_status]}</span>
          {profile.years_of_experience !== null && (
            <>
              <span aria-hidden="true" className="text-ink-muted">·</span>
              <span className="font-mono tabular-nums">
                {profile.years_of_experience} yrs experience
              </span>
            </>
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
                className="font-medium text-accent-bright transition-colors hover:underline"
              >
                {link.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
