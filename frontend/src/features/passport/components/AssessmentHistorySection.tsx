import { Link } from 'react-router-dom';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { formatPassportDate } from '../formatters';
import type { PassportHistoryItem } from '../types';

interface AssessmentHistorySectionProps {
  items: PassportHistoryItem[];
}

function renderStatusBadge(item: PassportHistoryItem) {
  if (item.status === 'PENDING_EVALUATION' || item.disclosure_status === 'PENDING_EVALUATION') {
    return <Badge variant="evidence">Pending Evaluation</Badge>;
  }
  if (item.results_disclosed === false || item.disclosure_status === 'WITHHELD_RETAKES_OPEN') {
    return <Badge variant="neutral">Results Withheld</Badge>;
  }
  if (item.passed === true) {
    return <Badge variant="verified">Passed</Badge>;
  }
  if (item.passed === false) {
    return <Badge variant="danger">Not Passed</Badge>;
  }
  return <Badge variant="neutral">{item.status}</Badge>;
}

export function AssessmentHistorySection({ items }: AssessmentHistorySectionProps) {
  return (
    <section
      id="assessment-history"
      aria-labelledby="passport-history-heading"
      className="scroll-mt-6 space-y-4"
    >
      <SectionHeader
        eyebrow="Submission Record"
        title="Assessment History"
        titleId="passport-history-heading"
        description="Chronological log of your submitted attempts. Pending evaluations and non-passing attempts never grant verified skill badges."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-ink-primary">No assessment submissions yet</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Completed assessment attempts will appear here with their evaluation status and scores.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => (
              <li
                key={item.submission_id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-sm font-semibold text-ink-primary">
                      {item.assessment_title}
                    </h3>
                    {renderStatusBadge(item)}
                  </div>
                  <p className="text-xs text-ink-muted">
                    <span className="font-mono tabular-nums">Attempt #{item.attempt_number}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">
                      Submitted {formatPassportDate(item.submitted_at)}
                    </span>
                    {item.skills.length > 0 && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Skills: {item.skills.map((s) => s.name).join(', ')}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                  <div className="text-left sm:text-right">
                    {item.results_disclosed !== false &&
                    item.final_score !== null &&
                    item.final_percentage !== null ? (
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          item.passed === true ? 'text-status-verified-fg' : 'text-ink-primary'
                        }`}
                      >
                        {item.final_score} / {item.total_max_points} pts ({item.final_percentage}%)
                      </p>
                    ) : item.status === 'PENDING_EVALUATION' ? (
                      <p className="font-mono text-xs text-status-evidence-fg">
                        {item.retake_window_closed === false
                          ? 'Awaiting evaluation · Retakes open'
                          : 'Awaiting evaluation'}
                      </p>
                    ) : (
                      <p className="font-mono text-xs text-ink-muted">
                        Results withheld while retakes remain
                      </p>
                    )}
                    <p className="font-mono text-[11px] tabular-nums text-ink-muted">
                      Passing score: {item.passing_score}%
                    </p>
                  </div>

                  <Link
                    to={`/assessments/${item.assessment_id}/attempt/${item.attempt_id}`}
                    className={buttonClassNames({
                      variant: 'secondary',
                      size: 'sm',
                      className: 'whitespace-nowrap',
                    })}
                  >
                    View Attempt
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
