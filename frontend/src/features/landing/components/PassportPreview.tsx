import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';

const PREVIEW_RECORDS = [
  {
    skill: 'REST API Architecture',
    category: 'Backend Engineering',
    badgeVariant: 'verified' as const,
    badgeLabel: 'Formally Verified',
    detail: 'Evaluated practical submission · 92% rubric score',
  },
  {
    skill: 'PostgreSQL Query Tuning',
    category: 'Data Systems',
    badgeVariant: 'evidence' as const,
    badgeLabel: 'Evidence-Backed',
    detail: 'Timed execution plan review & artifact attached',
  },
  {
    skill: 'Container Orchestration',
    category: 'Infrastructure',
    badgeVariant: 'self-reported' as const,
    badgeLabel: 'Self-Reported',
    detail: 'Candidate-declared · Pending practical assessment',
  },
];

export function PassportPreview() {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle bg-subtle px-5 py-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">Example Skill Passport Record</p>
          <p className="mt-0.5 text-sm font-semibold text-ink-primary">
            Verified Competency Breakdown
          </p>
        </div>
        <Badge variant="verified">Employer-Inspectable</Badge>
      </div>

      <div className="divide-y divide-line-subtle">
        {PREVIEW_RECORDS.map((record) => (
          <div
            key={record.skill}
            className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-ink-primary">{record.skill}</p>
                <span className="text-xs text-ink-muted">{record.category}</span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary">{record.detail}</p>
            </div>
            <Badge variant={record.badgeVariant} className="shrink-0 self-start sm:self-center">
              {record.badgeLabel}
            </Badge>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle bg-subtle/60 px-5 py-3 text-xs text-ink-secondary">
        <span>Rubric-evaluated work remains visually distinct from declarations.</span>
        <span className="font-mono text-[11px] text-ink-muted tabular-nums">3 trust tiers</span>
      </div>
    </Card>
  );
}
