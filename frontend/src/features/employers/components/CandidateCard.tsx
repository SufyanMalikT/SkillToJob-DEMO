import type { AvailabilityStatus } from '../../candidate/types';
import type { EmployerCandidate } from '../types';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';

interface CandidateCardProps {
  candidate: EmployerCandidate;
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

export function CandidateCard({ candidate }: CandidateCardProps) {
  const avail = formatAvailability(candidate.availability_status);

  return (
    <Card className="flex flex-col justify-between p-6 transition hover:border-line-strong">
      <div className="space-y-4">
        {/* Header row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink-primary">
              {candidate.first_name} {candidate.last_name}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-accent-teal">
              {candidate.headline || 'Software Engineer'}
            </p>
          </div>
          <Badge variant={avail.variant}>{avail.label}</Badge>
        </div>

        {/* Location & Experience summary */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
          {candidate.location && (
            <span>
              📍 <span className="text-ink-primary">{candidate.location}</span>
            </span>
          )}
          {candidate.years_of_experience !== null && (
            <span className="font-mono tabular-nums">
              💼 <span className="font-semibold text-ink-primary">{candidate.years_of_experience} yrs</span> exp
            </span>
          )}
          <span className="font-mono tabular-nums">
            🛡️ <span className="font-semibold text-ink-primary">{candidate.verified_skills_count}</span> verified skill{candidate.verified_skills_count === 1 ? '' : 's'} ({candidate.total_evidence_count} evidence item{candidate.total_evidence_count === 1 ? '' : 's'})
          </span>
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

      {/* Footer action and external links */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          {candidate.github_url && (
            <a
              href={candidate.github_url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              GitHub
            </a>
          )}
          {candidate.linkedin_url && (
            <a
              href={candidate.linkedin_url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              LinkedIn
            </a>
          )}
          {candidate.portfolio_url && (
            <a
              href={candidate.portfolio_url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink-primary underline transition"
            >
              Portfolio
            </a>
          )}
          {!candidate.github_url && !candidate.linkedin_url && !candidate.portfolio_url && (
            <span className="text-ink-muted">No external links provided</span>
          )}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            // Emits navigation or callback to view passport for this candidate
            window.location.href = `/employer/candidates/${candidate.id}/passport`;
          }}
        >
          View Skill Passport
        </Button>
      </div>
    </Card>
  );
}
