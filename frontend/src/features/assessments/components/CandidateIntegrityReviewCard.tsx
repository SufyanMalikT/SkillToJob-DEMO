import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import type { CandidateIntegrityReview, IntegrityReviewStatus } from '../types';

interface CandidateIntegrityReviewCardProps {
  review: CandidateIntegrityReview | null;
  loading: boolean;
  error: string | null;
  fallbackAssessmentTitle?: string;
  fallbackAttemptNumber?: number;
  onRetry?: () => void;
}

interface StatusPresentation {
  label: string;
  variant: BadgeVariant;
  panelToneClass: string;
}

const STATUS_PRESENTATION: Record<IntegrityReviewStatus, StatusPresentation> = {
  PENDING: {
    label: 'Pending Review',
    variant: 'self-reported',
    panelToneClass:
      'border-status-self-reported-border bg-status-self-reported-bg text-status-self-reported-fg',
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    variant: 'evidence',
    panelToneClass: 'border-accent-primary/30 bg-accent-tint text-ink-primary',
  },
  CLEARED: {
    label: 'Cleared',
    variant: 'verified',
    panelToneClass:
      'border-status-verified-border bg-status-verified-bg text-status-verified-fg',
  },
  WARNING_ISSUED: {
    label: 'Warning Issued',
    variant: 'self-reported',
    panelToneClass:
      'border-status-self-reported-border bg-status-self-reported-bg text-status-self-reported-fg',
  },
  VIOLATION_CONFIRMED: {
    label: 'Violation Confirmed',
    variant: 'danger',
    panelToneClass: 'border-status-danger-border bg-status-danger-bg text-status-danger-fg',
  },
};

function formatReviewTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function CandidateIntegrityReviewCard({
  review,
  loading,
  error,
  fallbackAssessmentTitle,
  fallbackAttemptNumber,
  onRetry,
}: CandidateIntegrityReviewCardProps) {
  const assessmentTitle = review?.assessment_title || fallbackAssessmentTitle || 'Assessment';
  const attemptNumber = review?.attempt_number ?? fallbackAttemptNumber;

  if (loading) {
    return (
      <Card
        className="border-line-subtle bg-surface p-6"
        role="status"
        aria-label="Loading integrity review status"
      >
        <span className="sr-only">Loading integrity review status...</span>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="mt-3 h-16 w-full" />
      </Card>
    );
  }

  if (error) {
    return (
      <Card
        className="border-line-subtle bg-surface p-6"
        role="region"
        aria-label="Integrity review status"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-wider text-accent-primary uppercase">
              Integrity Review
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-ink-primary">
              Integrity Review Status
            </h2>
          </div>
          <Badge variant="neutral">Unavailable</Badge>
        </div>
        <ErrorAlert message={error} onRetry={onRetry} />
      </Card>
    );
  }

  if (!review) {
    return null;
  }

  const presentation = review.status ? STATUS_PRESENTATION[review.status] : null;

  return (
    <Card
      className="border-line-subtle bg-surface p-6"
      role="region"
      aria-label="Integrity review status"
      data-testid="candidate-integrity-review-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-wider text-accent-primary uppercase">
            Integrity Review
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink-primary">
            Integrity Review Status
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {assessmentTitle}
            {attemptNumber !== undefined ? ` · Attempt #${attemptNumber}` : ''}
          </p>
        </div>

        <Badge variant={presentation ? presentation.variant : 'neutral'}>
          {presentation ? presentation.label : 'No Review Recorded'}
        </Badge>
      </div>

      {!review.has_review || !review.status ? (
        <div
          data-testid="candidate-integrity-no-review"
          className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-4 py-3.5 text-sm leading-relaxed text-ink-secondary"
        >
          No administrative integrity review has been recorded for this attempt.
        </div>
      ) : (
        <>
          <div
            data-testid="candidate-integrity-explanation"
            className={`mt-4 rounded-[var(--radius-control)] border px-4 py-3.5 text-sm leading-relaxed ${presentation?.panelToneClass ?? 'border-line-subtle bg-subtle text-ink-primary'}`}
          >
            <p className="font-medium">{review.outcome_explanation}</p>
            {review.is_pending && (
              <p className="mt-1.5 text-xs opacity-90">
                Pending administrative decision. No final integrity determination has been recorded
                yet.
              </p>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-1 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-subtle sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Assessment</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">{assessmentTitle}</dd>
            </div>

            <div className="p-3.5">
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Attempt</dt>
              <dd className="mt-1 font-mono text-sm font-medium text-ink-primary tabular-nums">
                {attemptNumber !== undefined ? `Attempt #${attemptNumber}` : review.attempt_id}
              </dd>
            </div>

            <div className="p-3.5">
              <dt className="font-mono text-[11px] text-ink-muted uppercase">Review Recorded</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {review.created_at ? formatReviewTimestamp(review.created_at) : '—'}
              </dd>
            </div>

            <div className="p-3.5">
              <dt className="font-mono text-[11px] text-ink-muted uppercase">
                {review.is_pending ? 'Decision Status' : 'Decision Recorded'}
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {review.latest_decision_at
                  ? formatReviewTimestamp(review.latest_decision_at)
                  : review.is_pending
                    ? 'Pending final decision'
                    : '—'}
              </dd>
            </div>
          </dl>
        </>
      )}

      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Integrity review records are maintained separately from your technical assessment score and
        Skill Passport credentials.
      </p>
    </Card>
  );
}
