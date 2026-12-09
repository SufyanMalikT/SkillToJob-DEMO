import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { TaskTypeBadge } from './AssessmentBadges';
import type {
  AssessmentSubmission,
  CandidateAssessmentDetail,
  ResultDisclosureStatus,
} from '../types';

interface SubmissionSummaryCardProps {
  submission: AssessmentSubmission;
  assessment: CandidateAssessmentDetail | null;
  justSubmitted: boolean;
  resolvedDisclosureStatus: ResultDisclosureStatus;
  resultsDisclosed: boolean;
  formattedSubmittedAt: string;
}

export function SubmissionSummaryCard({
  submission,
  assessment,
  justSubmitted,
  resolvedDisclosureStatus,
  resultsDisclosed,
  formattedSubmittedAt,
}: SubmissionSummaryCardProps) {
  return (
    <Card
      className="border-line-strong bg-surface p-6 sm:p-7"
      role="region"
      aria-label="Submission confirmation and scoring summary"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-5">
        <div>
          <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
            {justSubmitted ? 'Submission Confirmed' : 'Submitted Attempt Summary'}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-ink-primary">
            {justSubmitted
              ? 'Assessment submitted successfully'
              : 'Assessment submission recorded'}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Submitted on {formattedSubmittedAt}
          </p>
        </div>

        {resolvedDisclosureStatus === 'PENDING_EVALUATION' ? (
          <Badge variant="accent">Pending Manual Evaluation</Badge>
        ) : !resultsDisclosed ? (
          <Badge variant="neutral">Results Withheld (Retakes Open)</Badge>
        ) : submission.passed === true ? (
          <Badge variant="verified">Passed ({submission.passing_score}% required)</Badge>
        ) : submission.passed === false ? (
          <Badge variant="self-reported">
            Below Passing Score ({submission.passing_score}% required)
          </Badge>
        ) : (
          <Badge variant="neutral">Auto-Graded</Badge>
        )}
      </div>

      {justSubmitted && (
        <p role="status" className="sr-only">
          Assessment submitted successfully.
        </p>
      )}

      <dl className="mt-5 grid grid-cols-1 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-subtle sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <dt className="font-mono text-[11px] text-ink-muted uppercase">Objective Score</dt>
          <dd
            data-testid="submission-objective-score"
            className="mt-1 text-base font-bold text-ink-primary tabular-nums sm:text-lg"
          >
            {!resultsDisclosed
              ? resolvedDisclosureStatus === 'PENDING_EVALUATION' &&
                submission.retake_window_closed
                ? 'Pending final evaluation'
                : 'Withheld until retake window closes'
              : submission.objective_max_points > 0 && submission.objective_score !== null
                ? `${submission.objective_score} / ${submission.objective_max_points} pts (${submission.objective_percentage ?? 0}%)`
                : 'No auto-scored tasks'}
          </dd>
        </div>

        <div className="p-4">
          <dt className="font-mono text-[11px] text-ink-muted uppercase">
            {resultsDisclosed && submission.final_score !== null
              ? 'Final Score'
              : 'Responses Captured'}
          </dt>
          <dd className="mt-1 text-base font-bold text-ink-primary tabular-nums sm:text-lg">
            {resultsDisclosed && submission.final_score !== null
              ? `${submission.final_score} / ${submission.total_max_points} pts (${submission.final_percentage ?? 0}%)`
              : `${submission.answered_tasks} / ${submission.total_tasks} tasks answered`}
          </dd>
        </div>

        <div className="p-4">
          <dt className="font-mono text-[11px] text-ink-muted uppercase">Manual Evaluation</dt>
          <dd className="mt-1 text-base font-bold text-ink-primary tabular-nums sm:text-lg">
            {resolvedDisclosureStatus === 'PENDING_EVALUATION'
              ? `${submission.pending_manual_tasks} task${submission.pending_manual_tasks === 1 ? '' : 's'} pending (${submission.manual_max_points} pts)`
              : !resultsDisclosed
                ? `${submission.attempts_remaining ?? 0} retake${(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining`
                : submission.status === 'EVALUATED'
                  ? `Completed (${submission.manual_score ?? 0} / ${submission.manual_max_points} pts)`
                  : 'Not required'}
          </dd>
        </div>
      </dl>

      {resolvedDisclosureStatus === 'PENDING_EVALUATION' && (
        <div
          data-testid="submission-disclosure-notice"
          className="mt-4 rounded-[var(--radius-control)] border border-accent-primary/30 bg-accent-tint px-4 py-3 text-sm leading-relaxed text-ink-primary"
        >
          {submission.retake_window_closed
            ? submission.assessment_status === 'ARCHIVED'
              ? 'This assessment is archived and closed. Short-answer and practical tasks are awaiting manual evaluation; your final results will be available as soon as grading completes.'
              : 'All permitted attempts have been used. Short-answer and practical tasks are awaiting manual evaluation before your final pass/fail results are released.'
            : `Submitted and awaiting manual evaluation. Final scores and outcomes also remain withheld until your retake window closes (${submission.attempts_remaining ?? 0} retake${(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining).`}
        </div>
      )}

      {resolvedDisclosureStatus === 'WITHHELD_RETAKES_OPEN' && (
        <div
          data-testid="submission-disclosure-notice"
          className="mt-4 rounded-[var(--radius-control)] border border-line-strong bg-subtle px-4 py-3 text-sm leading-relaxed text-ink-secondary"
        >
          {submission.status === 'EVALUATED'
            ? 'Evaluation is complete, but retakes remain.'
            : 'Submission recorded, and retakes remain.'}{' '}
          Your scores, pass/fail result, and reviewer feedback remain withheld until all attempts
          are exhausted or the assessment is closed ({submission.attempts_remaining ?? 0} retake
          {(submission.attempts_remaining ?? 0) === 1 ? '' : 's'} remaining).
        </div>
      )}

      {resultsDisclosed && (
        <div
          data-testid="submission-disclosure-notice"
          className="mt-4 rounded-[var(--radius-control)] border border-status-verified-border bg-status-verified-bg px-4 py-3 text-sm leading-relaxed text-status-verified-fg"
        >
          {submission.assessment_status === 'ARCHIVED'
            ? 'This assessment is archived and closed. Final results and any verified skill evidence are now available.'
            : 'All permitted attempts are exhausted. Final results and any verified skill evidence are now available.'}
        </div>
      )}

      {resultsDisclosed && submission.status === 'EVALUATED' && submission.overall_feedback && (
        <div className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-4 py-3.5 text-sm">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Reviewer Feedback
          </p>
          <p className="mt-1.5 max-w-prose whitespace-pre-line leading-relaxed text-ink-primary">
            {submission.overall_feedback}
          </p>
        </div>
      )}

      {submission.responses_snapshot.length > 0 && (
        <div className="mt-6 space-y-2.5">
          <h3 className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Submitted Task Snapshot
          </h3>
          <ul className="divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-subtle">
            {submission.responses_snapshot.map((item) => (
              <li
                key={item.task_id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-accent-primary">
                    Task {item.order}
                  </span>
                  <span className="font-medium text-ink-primary">{item.task_title}</span>
                  <TaskTypeBadge taskType={item.task_type} />
                  {!item.is_answered && <Badge variant="neutral">Unanswered</Badge>}
                </div>
                <span className="font-mono text-xs text-ink-secondary tabular-nums">
                  {item.evaluation_status === 'AUTO_SCORED'
                    ? `Auto-scored (${item.max_points} pts max)`
                    : `Pending manual evaluation (${item.max_points} pts)`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-5">
        <Link
          to="/candidate/passport"
          className={buttonClassNames({ variant: 'primary', size: 'sm' })}
        >
          View Skill Passport
        </Link>
        <Link
          to="/assessments"
          className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
        >
          Back to Assessments
        </Link>
        {assessment && (
          <Link
            to={`/assessments/${assessment.id}`}
            className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
          >
            View Assessment Overview
          </Link>
        )}
      </div>
    </Card>
  );
}
