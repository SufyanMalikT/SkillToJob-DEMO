import { Card } from '../../../components/ui/Card';
import type { PassportSummary as PassportSummaryData } from '../types';

interface PassportSummaryProps {
  summary: PassportSummaryData;
}

export function PassportSummary({ summary }: PassportSummaryProps) {
  const metrics = [
    {
      label: 'Verified Skills',
      value: summary.verified_skills_count,
      caption: 'Assessment-proven',
      tone: 'text-status-verified-fg',
    },
    {
      label: 'Evidence Records',
      value: summary.total_evidence_count,
      caption: 'Evaluated submissions',
      tone: 'text-accent-primary',
    },
    {
      label: 'Self-Reported Only',
      value: summary.self_reported_only_count,
      caption: 'Unverified claims',
      tone: 'text-status-self-reported-fg',
    },
    {
      label: 'Passed Assessments',
      value: summary.passed_assessments_count,
      caption: 'Threshold achieved',
      tone: 'text-ink-primary',
    },
    {
      label: 'Pending Evaluations',
      value: summary.pending_evaluations_count,
      caption: 'Awaiting review',
      tone: 'text-status-evidence-fg',
    },
  ];

  return (
    <Card className="overflow-hidden" role="region" aria-label="Skill Passport summary metrics">
      <dl className="grid grid-cols-2 divide-y divide-line-subtle sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="p-5">
            <dt className="text-xs font-medium text-ink-muted">{metric.label}</dt>
            <dd className={`mt-2 font-mono text-2xl font-bold tabular-nums ${metric.tone}`}>
              {metric.value}
            </dd>
            <p className="mt-1 text-xs text-ink-secondary">{metric.caption}</p>
          </div>
        ))}
      </dl>
    </Card>
  );
}
