import { useLocation, useNavigate } from 'react-router-dom';
import type { AvailabilityStatus } from '../../candidate/types';
import type { EmployerCandidate } from '../types';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { formatPassportDate, safeExternalHref } from '../../passport/formatters';

interface CandidateCardProps {
  candidate: EmployerCandidate & { shortlisted_at?: string };
  onToggleShortlist?: (candidate: EmployerCandidate) => Promise<void> | void;
  shortlistPending?: boolean;
  shortlistDisabled?: boolean;
  shortlistError?: string | null;
}

function formatAvailability(status: AvailabilityStatus): { label: string; variant: 'verified' | 'neutral' | 'evidence' } {
  switch (status) {
    case 'OPEN_TO_OPPORTUNITIES':
      return { label: 'Open to Opportunities', variant: 'verified' };
    case 'ACTIVELY_LOOKING':
      return { label: 'Actively Looking', variant: 'evidence' };
    case 'NOT_AVAILABLE':
      return { label: 'Not Available', variant: 'neutral' };
    default:
      return { label: status, variant: 'neutral' };
  }
}

export function CandidateCard({
  candidate,
  onToggleShortlist,
  shortlistPending = false,
  shortlistDisabled = false,
  shortlistError = null,
}: CandidateCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const avail = formatAvailability(candidate.availability_status);
  const githubHref = safeExternalHref(candidate.github_url);
  const linkedinHref = safeExternalHref(candidate.linkedin_url);
  const portfolioHref = safeExternalHref(candidate.portfolio_url);

  const shortlistButtonLabel = shortlistPending
    ? candidate.is_shortlisted
      ? 'Removing...'
      : 'Adding...'
    : candidate.is_shortlisted
      ? 'Remove from Shortlist'
      : 'Add to Shortlist';
  const headingId = `candidate-card-heading-${candidate.id}`;

  return (
    <Card
      as="article"
      aria-labelledby={headingId}
      className="flex flex-col justify-between p-6 transition hover:border-line-strong"
    >
      <div className="space-y-4">
        {/* Header row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id={headingId} className="text-lg font-bold text-ink-primary">
              {candidate.first_name} {candidate.last_name}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-accent-teal">
              {candidate.headline || 'Software Engineer'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {candidate.is_shortlisted && <Badge variant="accent">Shortlisted</Badge>}
            <Badge variant={avail.variant}>{avail.label}</Badge>
          </div>
        </div>

        {/* Location & Experience summary */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
          {candidate.location && (
            <span>
              <span aria-hidden="true">📍</span>{' '}
              <span className="text-ink-primary">{candidate.location}</span>
            </span>
          )}
          {candidate.years_of_experience !== null && (
            <span className="font-mono tabular-nums">
              <span aria-hidden="true">💼</span>{' '}
              <span className="font-semibold text-ink-primary">{candidate.years_of_experience} yrs</span> exp
            </span>
          )}
          <span className="font-mono tabular-nums">
            <span aria-hidden="true">🛡️</span>{' '}
            <span className="font-semibold text-ink-primary">{candidate.verified_skills_count}</span> verified skill{candidate.verified_skills_count === 1 ? '' : 's'} ({candidate.total_evidence_count} evidence item{candidate.total_evidence_count === 1 ? '' : 's'})
          </span>
          {candidate.shortlisted_at && (
            <span className="font-mono tabular-nums">
              Shortlisted on{' '}
              <span className="font-semibold text-ink-primary">
                {formatPassportDate(candidate.shortlisted_at)}
              </span>
            </span>
          )}
        </div>

        {/* Verified skills breakdown */}
        {candidate.verified_skills.length > 0 ? (
          <div className="space-y-2 rounded-lg bg-elevated/40 p-3">
            <p className="font-mono text-[11px] tracking-widest text-ink-muted uppercase">
              Verified Assessment Skills
            </p>
            <div className="flex flex-wrap gap-2">
              {candidate.verified_skills.map((vs) => (
                <div
                  key={vs.id}
                  className="inline-flex items-center gap-2 rounded-full border border-status-verified/30 bg-status-verified/10 px-3 py-1 text-xs font-medium text-emerald-200"
                >
                  <span className="font-semibold text-ink-primary">{vs.name}</span>
                  <span className="font-mono text-[10px] tabular-nums text-emerald-300">
                    {vs.best_percentage}% best
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs italic text-ink-muted">No verified skills recorded yet.</p>
        )}
      </div>

      {/* Inline shortlist mutation error */}
      {shortlistError && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-rose-200"
        >
          {shortlistError}
        </p>
      )}

      {/* Footer action and external links */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          {githubHref && (
            <a
              href={githubHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              GitHub
            </a>
          )}
          {linkedinHref && (
            <a
              href={linkedinHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              LinkedIn
            </a>
          )}
          {portfolioHref && (
            <a
              href={portfolioHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              Portfolio
            </a>
          )}
          {!githubHref && !linkedinHref && !portfolioHref && (
            <span className="text-ink-muted">No external links provided</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleShortlist && (
            <Button
              variant="secondary"
              size="sm"
              disabled={shortlistPending || shortlistDisabled}
              aria-pressed={candidate.is_shortlisted}
              onClick={() => {
                void onToggleShortlist(candidate);
              }}
            >
              {shortlistButtonLabel}
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              navigate(`/employer/candidates/${encodeURIComponent(candidate.id)}/passport`, {
                state: {
                  fromPath: location.pathname,
                  fromSearch: location.search,
                },
              });
            }}
          >
            View Skill Passport
          </Button>
        </div>
      </div>
    </Card>
  );
}
