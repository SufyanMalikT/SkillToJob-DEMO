import { Card } from '../../../components/ui/Card';
import type { EmployerPassportSummary } from '../types';

interface EmployerPassportSummaryComponentProps {
  summary: EmployerPassportSummary;
}

export function EmployerPassportSummaryComponent({ summary }: EmployerPassportSummaryComponentProps) {
  const metrics = [
    {
      label: 'Verified Skills',
      value: summary.verified_skills_count,
      tone: 'text-emerald-300',
    },
    {
      label: 'Evidence Records',
      value: summary.total_evidence_count,
      tone: 'text-accent-bright',
    },
    {
      label: 'Self-Reported Only',
      value: summary.self_reported_only_count,
      tone: 'text-amber-300',
    },
    {
      label: 'Passed Assessments',
      value: summary.passed_assessments_count,
      tone: 'text-ink-primary',
    },
    {
      label: 'Total Skills',
      value: summary.total_skills,
      tone: 'text-sky-300',
    },
  ];

  return (
    <Card className="overflow-hidden" role="region" aria-label="Candidate Skill Passport summary metrics">
      <dl className="grid grid-cols-2 divide-y divide-line-subtle sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="p-5">
            <dt className="text-xs font-medium text-ink-muted">{metric.label}</dt>
            <dd className={`mt-2 font-mono text-2xl font-bold tabular-nums ${metric.tone}`}>
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
