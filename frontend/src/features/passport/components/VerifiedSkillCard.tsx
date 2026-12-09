import { useId, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { DifficultyBadge } from '../../assessments/components/AssessmentBadges';
import {
  formatPassportDate,
  proficiencyLabels,
  verificationSourceLabels,
} from '../formatters';
import type { PassportVerifiedSkill } from '../types';

interface VerifiedSkillCardProps {
  item: PassportVerifiedSkill;
}

export function VerifiedSkillCard({ item }: VerifiedSkillCardProps) {
  const [expanded, setExpanded] = useState(true);
  const evidenceListId = useId();

  return (
    <Card className="overflow-hidden border-l-4 border-l-status-verified p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-semibold text-ink-primary">{item.skill.name}</h3>
            <Badge variant="verified">Verified</Badge>
          </div>
          <p className="mt-1 text-xs text-ink-muted">{item.skill.category}</p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          aria-expanded={expanded}
          aria-controls={evidenceListId}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? 'Hide evidence' : `Show evidence (${item.evidence_count})`}
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
        <span className="font-mono tabular-nums">
          {item.evidence_count} supporting assessment{item.evidence_count === 1 ? '' : 's'}
        </span>
        <span aria-hidden="true" className="text-ink-muted">
          /
        </span>
        <span className="font-mono font-medium tabular-nums text-status-verified-fg">
          Best score: {item.best_percentage}%
        </span>
        <span aria-hidden="true" className="text-ink-muted">
          /
        </span>
        <span className="font-mono tabular-nums">
          Latest verified: {formatPassportDate(item.latest_verified_at)}
        </span>
      </div>

      <div className="mt-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle/60 px-3.5 py-2 text-xs text-ink-secondary">
        {item.self_reported ? (
          <>
            Self-reported proficiency:{' '}
            <span className="font-semibold text-ink-primary">
              {proficiencyLabels[item.self_reported.proficiency_level]}
            </span>
            {item.self_reported.years_of_experience !== null && (
              <span className="font-mono tabular-nums text-ink-muted">
                {' '}
                ({item.self_reported.years_of_experience} yrs)
              </span>
            )}
          </>
        ) : (
          <span className="text-ink-muted">No self-reported proficiency declared.</span>
        )}
      </div>

      {expanded && (
        <div id={evidenceListId} className="mt-4 border-t border-line-subtle pt-4">
          <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
            Supporting Assessment Evidence
          </p>
          <ul className="mt-2 divide-y divide-line-subtle">
            {item.evidence.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink-primary">
                      {ev.assessment_title}
                    </span>
                    <DifficultyBadge difficulty={ev.assessment_difficulty} />
                    <Badge variant="evidence">
                      {verificationSourceLabels[ev.verification_source]}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-muted">
                    <span className="font-mono tabular-nums">
                      Submitted {formatPassportDate(ev.submitted_at)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">
                      Verified {formatPassportDate(ev.verified_at)}
                    </span>
                  </p>
                </div>

                <div className="shrink-0 text-left sm:text-right">
                  <p className="font-mono text-sm font-semibold tabular-nums text-status-verified-fg">
                    {ev.final_score} / {ev.total_max_points} pts ({ev.final_percentage}%)
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-ink-muted">
                    Passing threshold: {ev.passing_score}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
