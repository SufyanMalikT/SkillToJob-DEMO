import { useRef, useState, type FormEvent } from 'react';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert, SuccessBanner } from '../../../components/ui/StateFeedback';
import {
  fieldErrorClassName,
  fieldHintClassName,
  labelClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import type {
  CandidateIntegrityAppealState,
  CandidateIntegrityReview,
  IntegrityAppealStatus,
  IntegrityReviewStatus,
} from '../types';

const MIN_APPEAL_EXPLANATION_LENGTH = 20;
const MAX_APPEAL_EXPLANATION_LENGTH = 3000;

interface CandidateIntegrityReviewCardProps {
  review: CandidateIntegrityReview | null;
  loading: boolean;
  error: string | null;
  fallbackAssessmentTitle?: string;
  fallbackAttemptNumber?: number;
  onRetry?: () => void;
  appealState?: CandidateIntegrityAppealState | null;
  appealLoading?: boolean;
  appealError?: string | null;
  onRetryAppeal?: () => void;
  onSubmitAppeal?: (explanation: string) => Promise<void>;
  appealSubmitError?: string | null;
  justSubmittedAppeal?: boolean;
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

const APPEAL_STATUS_PRESENTATION: Record<IntegrityAppealStatus, StatusPresentation> = {
  SUBMITTED: {
    label: 'Appeal Submitted',
    variant: 'accent',
    panelToneClass: 'border-accent-primary/30 bg-accent-tint text-ink-primary',
  },
  UNDER_REVIEW: {
    label: 'Appeal Under Review',
    variant: 'evidence',
    panelToneClass: 'border-accent-primary/30 bg-accent-tint text-ink-primary',
  },
  UPHELD: {
    label: 'Appeal Upheld',
    variant: 'self-reported',
    panelToneClass:
      'border-status-self-reported-border bg-status-self-reported-bg text-status-self-reported-fg',
  },
  OVERTURNED: {
    label: 'Appeal Overturned',
    variant: 'verified',
    panelToneClass:
      'border-status-verified-border bg-status-verified-bg text-status-verified-fg',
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
  appealState = null,
  appealLoading = false,
  appealError = null,
  onRetryAppeal,
  onSubmitAppeal,
  appealSubmitError = null,
  justSubmittedAppeal = false,
}: CandidateIntegrityReviewCardProps) {
  const [explanation, setExplanation] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const submitInFlightRef = useRef(false);

  const assessmentTitle = review?.assessment_title || fallbackAssessmentTitle || 'Assessment';
  const attemptNumber = review?.attempt_number ?? fallbackAttemptNumber;

  const trimmedExplanation = explanation.trim();
  const isExplanationValid =
    trimmedExplanation.length >= MIN_APPEAL_EXPLANATION_LENGTH &&
    trimmedExplanation.length <= MAX_APPEAL_EXPLANATION_LENGTH;

  const handleAppealSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSubmitAppeal || submitInFlightRef.current) {
      return;
    }

    if (!trimmedExplanation) {
      setValidationError('Please enter a written explanation for your appeal.');
      return;
    }
    if (trimmedExplanation.length < MIN_APPEAL_EXPLANATION_LENGTH) {
      setValidationError(
        `Appeal explanation must be at least ${MIN_APPEAL_EXPLANATION_LENGTH} characters.`,
      );
      return;
    }
    if (trimmedExplanation.length > MAX_APPEAL_EXPLANATION_LENGTH) {
      setValidationError(
        `Appeal explanation cannot exceed ${MAX_APPEAL_EXPLANATION_LENGTH} characters.`,
      );
      return;
    }

    setValidationError(null);
    submitInFlightRef.current = true;
    setSubmittingAppeal(true);
    try {
      await onSubmitAppeal(trimmedExplanation);
      setExplanation('');
    } catch {
      // Handled by parent via appealSubmitError prop
    } finally {
      submitInFlightRef.current = false;
      setSubmittingAppeal(false);
    }
  };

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
  const appeal = appealState?.appeal ?? null;
  const appealPresentation = appeal ? APPEAL_STATUS_PRESENTATION[appeal.status] : null;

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

          {/* Appeal Section */}
          {(appealLoading || appealError || appealState) && (
            <div
              className="mt-5 border-t border-line-subtle pt-5"
              data-testid="candidate-integrity-appeal-section"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-wider text-accent-primary uppercase">
                    Decision Appeal
                  </p>
                  <h3 className="mt-0.5 text-base font-semibold text-ink-primary">
                    Integrity Review Appeal
                  </h3>
                </div>

                {appealPresentation ? (
                  <Badge variant={appealPresentation.variant}>{appealPresentation.label}</Badge>
                ) : appealState?.is_eligible ? (
                  <Badge variant="accent">Eligible for Appeal</Badge>
                ) : appealState ? (
                  <Badge variant="neutral">Not Eligible</Badge>
                ) : null}
              </div>

              {appealLoading && (
                <div className="mt-3 space-y-2" role="status" aria-label="Loading appeal status">
                  <span className="sr-only">Loading appeal status...</span>
                  <Skeleton className="h-12 w-full" />
                </div>
              )}

              {!appealLoading && appealError && (
                <ErrorAlert message={appealError} onRetry={onRetryAppeal} className="mt-3" />
              )}

              {!appealLoading && !appealError && appealState && (
                <>
                  {justSubmittedAppeal && appeal && (
                    <SuccessBanner
                      message="Your appeal has been submitted and recorded for administrative review."
                      className="mt-3"
                    />
                  )}

                  {appeal ? (
                    <div className="mt-3 space-y-3" data-testid="candidate-appeal-status-panel">
                      <div
                        className={`rounded-[var(--radius-control)] border px-4 py-3 text-sm leading-relaxed ${
                          appealPresentation?.panelToneClass ??
                          'border-line-subtle bg-subtle text-ink-primary'
                        }`}
                      >
                        <p className="font-medium">{appeal.outcome_explanation}</p>
                      </div>

                      <dl className="grid grid-cols-1 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-subtle sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                        <div className="p-3.5">
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Appeal Submitted
                          </dt>
                          <dd className="mt-1 text-sm font-medium text-ink-primary">
                            {formatReviewTimestamp(appeal.created_at)}
                          </dd>
                        </div>

                        <div className="p-3.5">
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Appeal Status
                          </dt>
                          <dd className="mt-1 text-sm font-medium text-ink-primary">
                            {appealPresentation?.label ?? appeal.status}
                          </dd>
                        </div>

                        <div className="p-3.5">
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            {appeal.is_pending ? 'Decision Status' : 'Appeal Decision Recorded'}
                          </dt>
                          <dd className="mt-1 text-sm font-medium text-ink-primary">
                            {appeal.final_decision_at
                              ? formatReviewTimestamp(appeal.final_decision_at)
                              : 'Pending administrator review'}
                          </dd>
                        </div>
                      </dl>

                      <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-4">
                        <p className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                          Submitted Appeal Explanation (Read-Only)
                        </p>
                        <p className="mt-1.5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-primary">
                          {appeal.explanation}
                        </p>
                      </div>
                    </div>
                  ) : appealState.is_eligible && onSubmitAppeal ? (
                    <form
                      onSubmit={(e) => void handleAppealSubmit(e)}
                      className="mt-3 space-y-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-4"
                      data-testid="candidate-appeal-form"
                      noValidate
                    >
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        This finalized integrity decision is eligible for one appeal. Provide clear
                        context explaining any circumstances relevant to your session. Submitted
                        appeals cannot be edited or resubmitted.
                      </p>

                      {(validationError || appealSubmitError) && (
                        <ErrorAlert message={validationError ?? appealSubmitError ?? ''} />
                      )}

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="candidate-appeal-explanation" className={labelClassName}>
                            Appeal Explanation{' '}
                            <span className="text-status-danger-fg" aria-hidden="true">
                              *
                            </span>
                          </label>
                          <span
                            id="candidate-appeal-counter"
                            className={`font-mono text-xs tabular-nums ${
                              trimmedExplanation.length > MAX_APPEAL_EXPLANATION_LENGTH
                                ? 'font-bold text-status-danger-fg'
                                : 'text-ink-muted'
                            }`}
                          >
                            {trimmedExplanation.length} / 3,000 characters
                          </span>
                        </div>

                        <textarea
                          id="candidate-appeal-explanation"
                          name="appeal_explanation"
                          rows={4}
                          value={explanation}
                          disabled={submittingAppeal}
                          onChange={(e) => {
                            setExplanation(e.target.value);
                            if (validationError) {
                              setValidationError(null);
                            }
                          }}
                          placeholder="Describe the context or technical circumstances for your appeal (20 to 3,000 characters)..."
                          aria-describedby="candidate-appeal-hint candidate-appeal-counter"
                          className={textareaClassName}
                          required
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p id="candidate-appeal-hint" className={fieldHintClassName}>
                            Written explanation required ({MIN_APPEAL_EXPLANATION_LENGTH}–3,000
                            characters).
                          </p>
                          {trimmedExplanation.length > 0 &&
                            trimmedExplanation.length < MIN_APPEAL_EXPLANATION_LENGTH && (
                              <p className={fieldErrorClassName}>
                                {MIN_APPEAL_EXPLANATION_LENGTH - trimmedExplanation.length} more
                                character
                                {MIN_APPEAL_EXPLANATION_LENGTH - trimmedExplanation.length === 1
                                  ? ''
                                  : 's'}{' '}
                                needed.
                              </p>
                            )}
                          {trimmedExplanation.length > MAX_APPEAL_EXPLANATION_LENGTH && (
                            <p className={fieldErrorClassName}>
                              Exceeds 3,000 character limit by{' '}
                              {trimmedExplanation.length - MAX_APPEAL_EXPLANATION_LENGTH}{' '}
                              characters.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={submittingAppeal || !isExplanationValid}
                        >
                          {submittingAppeal ? 'Submitting Appeal...' : 'Submit Appeal'}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div
                      data-testid="candidate-appeal-ineligible"
                      className="mt-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-4 py-3 text-xs leading-relaxed text-ink-secondary"
                    >
                      {appealState.ineligible_reason ??
                        'This integrity review status is not eligible for appeal.'}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}

      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Integrity review records and appeals are maintained separately from your technical
        assessment score and Skill Passport credentials.
      </p>
    </Card>
  );
}
