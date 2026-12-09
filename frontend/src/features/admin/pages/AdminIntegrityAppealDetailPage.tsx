import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Dialog } from '../../../components/ui/Dialog';
import { Skeleton } from '../../../components/ui/Skeleton';
import {
  fieldErrorClassName,
  fieldHintClassName,
  labelClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { getAdminIntegrityAppeal, submitAdminAppealDecision } from '../adminApi';
import type {
  AdminAppealDecisionTargetStatus,
  AdminIntegrityAppealDetailResponse,
  IntegrityAppealAuditAction,
  IntegrityAppealStatus,
  IntegrityReviewStatus,
} from '../types';

interface AppealLocationState {
  returnTo?: unknown;
}

function resolveSafeQueueBackLink(state: unknown): string {
  if (
    state &&
    typeof state === 'object' &&
    'returnTo' in state &&
    typeof (state as AppealLocationState).returnTo === 'string'
  ) {
    const candidate = (state as AppealLocationState).returnTo as string;
    if (
      candidate === '/admin/integrity-appeals' ||
      candidate.startsWith('/admin/integrity-appeals?')
    ) {
      return candidate;
    }
  }
  return '/admin/integrity-appeals';
}

function formatDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}

function formatAppealStatusLabel(status: IntegrityAppealStatus): string {
  switch (status) {
    case 'SUBMITTED':
      return 'Submitted';
    case 'UNDER_REVIEW':
      return 'Under review';
    case 'UPHELD':
      return 'Upheld';
    case 'OVERTURNED':
      return 'Overturned';
  }
}

function getAppealStatusBadgeVariant(status: IntegrityAppealStatus): BadgeVariant {
  switch (status) {
    case 'SUBMITTED':
      return 'accent';
    case 'UNDER_REVIEW':
      return 'evidence';
    case 'UPHELD':
      return 'self-reported';
    case 'OVERTURNED':
      return 'verified';
  }
}

function formatOriginalDecisionLabel(status: IntegrityReviewStatus): string {
  switch (status) {
    case 'WARNING_ISSUED':
      return 'Warning issued';
    case 'VIOLATION_CONFIRMED':
      return 'Violation confirmed';
    case 'CLEARED':
      return 'Cleared';
    case 'UNDER_REVIEW':
      return 'Under review';
    case 'PENDING':
      return 'Pending review';
  }
}

function getOriginalDecisionBadgeVariant(status: IntegrityReviewStatus): BadgeVariant {
  switch (status) {
    case 'WARNING_ISSUED':
      return 'accent';
    case 'VIOLATION_CONFIRMED':
      return 'danger';
    case 'CLEARED':
      return 'verified';
    case 'UNDER_REVIEW':
      return 'evidence';
    case 'PENDING':
      return 'self-reported';
  }
}

function formatAuditActionLabel(action: IntegrityAppealAuditAction): string {
  switch (action) {
    case 'APPEAL_SUBMITTED':
      return 'Appeal Submitted';
    case 'STATUS_CHANGED':
      return 'Status Updated';
    case 'DECISION_RECORDED':
      return 'Appeal Decision Recorded';
  }
}

function formatTargetStatusDialogTitle(target: AdminAppealDecisionTargetStatus): string {
  switch (target) {
    case 'UNDER_REVIEW':
      return 'Start Appeal Review';
    case 'UPHELD':
      return 'Uphold Original Decision';
    case 'OVERTURNED':
      return 'Overturn Integrity Finding';
  }
}

function formatConfirmButtonLabel(target: AdminAppealDecisionTargetStatus): string {
  switch (target) {
    case 'UNDER_REVIEW':
      return 'Confirm Start Review';
    case 'UPHELD':
      return 'Confirm Uphold Decision';
    case 'OVERTURNED':
      return 'Confirm Overturn Finding';
  }
}

export function AdminIntegrityAppealDetailPage() {
  const { appealId } = useParams<{ appealId: string }>();
  const location = useLocation();
  const backToQueuePath = resolveSafeQueueBackLink(location.state);

  const [reloadTick, setReloadTick] = useState(0);

  const [decisionModalTarget, setDecisionModalTarget] =
    useState<AdminAppealDecisionTargetStatus | null>(null);
  const [decisionRationale, setDecisionRationale] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const trimmedRationale = decisionRationale.trim();
  const isRationaleTooShort = trimmedRationale.length < 5;
  const isRationaleTooLong = trimmedRationale.length > 2000;
  const isRationaleValid = !isRationaleTooShort && !isRationaleTooLong;

  const requestKey = `${appealId ?? ''}:${reloadTick}`;
  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminIntegrityAppealDetailResponse | null;
    error: { message: string; isNotFound: boolean } | null;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const requestIdRef = useRef(0);
  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const loadError = settledState?.requestKey === requestKey ? settledState.error : null;

  useEffect(() => {
    let active = true;
    const currentRequestId = ++requestIdRef.current;

    const loadDetail = async () => {
      if (!appealId?.trim()) {
        if (active) {
          setSettledState({
            requestKey,
            data: null,
            error: { message: 'Appeal identifier is missing.', isNotFound: true },
          });
        }
        return;
      }

      try {
        const response = await getAdminIntegrityAppeal(appealId.trim());
        if (!active || currentRequestId !== requestIdRef.current) {
          return;
        }
        setSettledState({
          requestKey,
          data: response,
          error: null,
        });
      } catch (err) {
        if (!active || currentRequestId !== requestIdRef.current) {
          return;
        }
        if (err instanceof AuthApiError) {
          setSettledState({
            requestKey,
            data: null,
            error: {
              message: err.message,
              isNotFound: err.status === 404,
            },
          });
        } else {
          setSettledState({
            requestKey,
            data: null,
            error: {
              message: 'Unable to load integrity appeal detail right now.',
              isNotFound: false,
            },
          });
        }
      }
    };

    void loadDetail();

    return () => {
      active = false;
    };
  }, [appealId, requestKey]);

  const handleCloseDecisionModal = () => {
    if (submittingDecision) {
      return;
    }
    setDecisionModalTarget(null);
    setDecisionRationale('');
    setDecisionError(null);
  };

  const handleOpenDecisionModal = (target: AdminAppealDecisionTargetStatus) => {
    setDecisionModalTarget(target);
    setDecisionRationale('');
    setDecisionError(null);
  };

  const handleSubmitDecision = async () => {
    if (submittingRef.current || !decisionModalTarget || !isRationaleValid || !appealId?.trim()) {
      return;
    }

    submittingRef.current = true;
    setSubmittingDecision(true);
    setDecisionError(null);

    try {
      await submitAdminAppealDecision(appealId.trim(), {
        status: decisionModalTarget,
        rationale: trimmedRationale,
      });

      const refreshed = await getAdminIntegrityAppeal(appealId.trim());
      setSettledState({
        requestKey,
        data: refreshed,
        error: null,
      });

      setDecisionModalTarget(null);
      setDecisionRationale('');
      setDecisionError(null);
    } catch (err) {
      if (err instanceof AuthApiError) {
        setDecisionError(err.message);
      } else {
        setDecisionError(
          'Unable to record appeal decision due to a network or server issue. Please try again.',
        );
      }
    } finally {
      setSubmittingDecision(false);
      submittingRef.current = false;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            to={backToQueuePath}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Integrity Appeals Queue</span>
          </Link>

          <div>
            <p className="font-mono text-xs tracking-wider text-accent-primary uppercase">
              Administrative Appeal Review
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              {data
                ? `${data.candidate.full_name} — ${data.assessment.title}`
                : 'Integrity Appeal Detail'}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {data && (
            <Link
              to={`/admin/integrity-reviews/${encodeURIComponent(data.attempt.id)}`}
              className="inline-flex h-8 items-center justify-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary whitespace-nowrap transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            >
              View Original Review
            </Link>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setReloadTick((prev) => prev + 1)}
            disabled={loading}
            className="whitespace-nowrap shrink-0"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="space-y-4" role="status" aria-label="Loading integrity appeal detail">
          <Card className="space-y-4 p-5 sm:p-6">
            <Skeleton className="h-5 w-48" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </Card>
          <Card className="space-y-3 p-5 sm:p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-20 w-full" />
          </Card>
        </div>
      )}

      {/* Not-Found (404) State */}
      {!loading && loadError?.isNotFound && (
        <Card className="p-8 text-center sm:p-10" role="alert">
          <p className="font-mono text-xs tracking-wider text-ink-muted uppercase">
            404 · Record Not Found
          </p>
          <h2 className="mt-1.5 text-lg font-semibold text-ink-primary">
            Integrity appeal not found
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary">{loadError.message}</p>
          <div className="mt-5">
            <Link
              to={backToQueuePath}
              className="inline-flex h-9 items-center justify-center rounded-md border border-line-strong bg-surface px-4 text-xs font-semibold text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            >
              Return to Integrity Appeals Queue
            </Link>
          </div>
        </Card>
      )}

      {/* General API Error State */}
      {!loading && loadError && !loadError.isNotFound && (
        <Card className="border-status-danger-border bg-status-danger-bg p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-status-danger-fg">
                Unable to load integrity appeal detail
              </p>
              <p className="mt-0.5 text-sm text-status-danger-fg">{loadError.message}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setReloadTick((prev) => prev + 1)}
              className="whitespace-nowrap shrink-0"
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Populated Appeal Detail */}
      {!loading && !loadError && data && (
        <div className="space-y-6">
          {/* Policy Separation Notice */}
          <Card className="bg-subtle p-4 sm:px-5 sm:py-4" role="note">
            <p className="text-xs font-semibold text-ink-primary">
              Policy Separation Boundary (Administrative Integrity vs. Technical Grading)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Decisions recorded on this appeal apply solely to the administrative integrity finding.
              Overturning an integrity finding does not automatically change assessment scores,
              pass/fail status, or Skill Passport evidence, and the original integrity review record
              remains preserved for audit traceability.
            </p>
          </Card>

          {/* 1. Appeal Overview */}
          <section aria-labelledby="appeal-overview-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div>
                  <h2
                    id="appeal-overview-heading"
                    className="text-base font-semibold text-ink-primary"
                  >
                    Appeal Overview
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Original finalized integrity decision context and current appeal lifecycle state.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={getOriginalDecisionBadgeVariant(
                      data.appeal.original_decision_status,
                    )}
                  >
                    Original: {formatOriginalDecisionLabel(data.appeal.original_decision_status)}
                  </Badge>
                  <Badge variant={getAppealStatusBadgeVariant(data.appeal.status)}>
                    {formatAppealStatusLabel(data.appeal.status)}
                  </Badge>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Candidate</dt>
                  <dd className="mt-1 font-semibold text-ink-primary">{data.candidate.full_name}</dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                    {data.candidate.email}
                  </dd>
                </div>

                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Assessment</dt>
                  <dd className="mt-1 font-semibold text-ink-primary">{data.assessment.title}</dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                    Difficulty: {data.assessment.difficulty} ·{' '}
                    {data.assessment.camera_policy === 'REQUIRED'
                      ? 'Camera Required'
                      : 'Camera Optional'}
                  </dd>
                </div>

                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">Attempt Record</dt>
                  <dd className="mt-1 font-mono text-xs font-semibold text-ink-primary tabular-nums">
                    {data.attempt.id}
                  </dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                    {data.attempt.attempt_number !== null
                      ? `Attempt #${data.attempt.attempt_number}`
                      : 'Attempt'}
                    {data.attempt.status ? ` · ${data.attempt.status}` : ''}
                  </dd>
                </div>

                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">
                    Original Integrity Decision
                  </dt>
                  <dd className="mt-1 font-medium text-ink-primary">
                    {formatOriginalDecisionLabel(data.appeal.original_decision_status)}
                  </dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                    {data.original_review?.latest_decision_at
                      ? `Decided ${formatDateTime(data.original_review.latest_decision_at)}`
                      : 'Timestamp unavailable'}
                  </dd>
                </div>

                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">
                    Appeal Submitted
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                    {formatDateTime(data.appeal.created_at)}
                  </dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                    Appeal ID: {data.appeal.id}
                  </dd>
                </div>

                <div>
                  <dt className="font-mono text-[11px] text-ink-muted uppercase">
                    Appeal Decision Status
                  </dt>
                  <dd className="mt-1 font-medium text-ink-primary">
                    {formatAppealStatusLabel(data.appeal.status)}
                  </dd>
                  <dd className="mt-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                    {data.appeal.final_decision_at
                      ? `Finalized ${formatDateTime(data.appeal.final_decision_at)}`
                      : 'Pending final decision'}
                  </dd>
                </div>
              </dl>
            </Card>
          </section>

          {/* 2. Candidate Appeal Explanation */}
          <section aria-labelledby="appeal-explanation-heading">
            <Card className="p-5 sm:p-6">
              <div className="border-b border-line-subtle pb-4">
                <h2
                  id="appeal-explanation-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  Candidate Appeal Explanation
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Written statement submitted by the candidate contesting the finalized integrity
                  finding.
                </p>
              </div>
              <div
                data-testid="admin-appeal-candidate-explanation"
                className="mt-4 rounded-md border border-line-subtle bg-subtle p-4"
              >
                <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-primary">
                  {data.appeal.explanation}
                </p>
              </div>
            </Card>
          </section>

          {/* 3. Administrative Appeal Decisions */}
          <section aria-labelledby="appeal-decision-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div>
                  <h2
                    id="appeal-decision-heading"
                    className="text-base font-semibold text-ink-primary"
                  >
                    Administrative Appeal Decision
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Advance the appeal into active review or record a final decision with audited
                    rationale.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-ink-muted">Current status:</span>
                  <Badge variant={getAppealStatusBadgeVariant(data.appeal.status)}>
                    {formatAppealStatusLabel(data.appeal.status)}
                  </Badge>
                </div>
              </div>

              <div className="mt-4" data-testid="admin-appeal-decision-controls">
                {data.appeal.status === 'SUBMITTED' && (
                  <div className="space-y-3">
                    <p className="text-xs text-ink-secondary">
                      This appeal is newly submitted and awaiting administrator examination. Choose
                      an action below:
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('UNDER_REVIEW')}
                      >
                        Start Review
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('UPHELD')}
                      >
                        Uphold Decision
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('OVERTURNED')}
                      >
                        Overturn Decision
                      </Button>
                    </div>
                  </div>
                )}

                {data.appeal.status === 'UNDER_REVIEW' && (
                  <div className="space-y-3">
                    <p className="text-xs text-ink-secondary">
                      This appeal is currently under active review. Record your final decision once
                      examination is complete:
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('UPHELD')}
                      >
                        Uphold Decision
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('OVERTURNED')}
                      >
                        Overturn Decision
                      </Button>
                    </div>
                  </div>
                )}

                {(data.appeal.status === 'UPHELD' || data.appeal.status === 'OVERTURNED') && (
                  <div className="rounded-md border border-line-subtle bg-subtle p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink-primary">
                        Appeal outcome finalized:
                      </span>
                      <Badge variant={getAppealStatusBadgeVariant(data.appeal.status)}>
                        {formatAppealStatusLabel(data.appeal.status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Appeal outcome finalized: {formatAppealStatusLabel(data.appeal.status)}. No
                      further appeal decision controls are available.
                    </p>
                    {data.appeal.admin_rationale && (
                      <div className="mt-2 rounded border border-line-subtle bg-surface p-3">
                        <p className="font-mono text-[11px] text-ink-muted uppercase">
                          Recorded Administrative Rationale
                        </p>
                        <p className="mt-1 text-sm text-ink-primary whitespace-pre-line">
                          {data.appeal.admin_rationale}
                        </p>
                      </div>
                    )}
                    {data.appeal.final_decision_at && (
                      <p className="font-mono text-xs text-ink-muted">
                        Decision recorded on {formatDateTime(data.appeal.final_decision_at)}
                        {data.appeal.reviewer_id ? ` by Admin ${data.appeal.reviewer_id}` : ''}.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </Card>
          </section>

          {/* 4. Appeal Audit History (Read-Only) */}
          <section aria-labelledby="appeal-audit-heading">
            <Card className="p-5 sm:p-6">
              <div className="border-b border-line-subtle pb-4">
                <h2 id="appeal-audit-heading" className="text-base font-semibold text-ink-primary">
                  Appeal Audit History
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Append-only audit trail of appeal submission, review transitions, and final
                  decisions.
                </p>
              </div>

              {data.audit_history.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium text-ink-primary">
                    No appeal audit entries recorded yet.
                  </p>
                </div>
              ) : (
                <ol className="mt-4 space-y-3" aria-label="Appeal audit history">
                  {data.audit_history.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-md border border-line-subtle bg-subtle p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-ink-primary">
                            {formatAuditActionLabel(entry.action)}
                          </span>
                          <span className="font-mono text-xs text-ink-secondary">
                            {entry.previous_status
                              ? `${formatAppealStatusLabel(entry.previous_status)} → `
                              : 'Initial → '}
                          </span>
                          <Badge variant={getAppealStatusBadgeVariant(entry.new_status)}>
                            {formatAppealStatusLabel(entry.new_status)}
                          </Badge>
                        </div>

                        <time
                          dateTime={entry.created_at}
                          className="font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap"
                        >
                          {formatDateTime(entry.created_at)}
                        </time>
                      </div>

                      <p className="mt-2 text-sm text-ink-primary whitespace-pre-line">
                        {entry.explanation}
                      </p>

                      <p className="mt-2 font-mono text-[11px] text-ink-muted">
                        Recorded by: {entry.actor_role}
                        {entry.actor_id ? ` (${entry.actor_id})` : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </section>
        </div>
      )}

      {/* Appeal Decision Rationale Confirmation Dialog */}
      <Dialog
        open={decisionModalTarget !== null}
        onClose={handleCloseDecisionModal}
        title={
          decisionModalTarget
            ? `Appeal Decision: ${formatTargetStatusDialogTitle(decisionModalTarget)}`
            : 'Appeal Decision'
        }
        eyebrow="Administrative Integrity Appeal"
        disableClose={submittingDecision}
        maxWidthClassName="max-w-xl"
      >
        {decisionModalTarget && (
          <div className="space-y-4">
            <div className="rounded-md border border-line-subtle bg-subtle p-3 text-xs">
              <span className="font-medium text-ink-muted">Intended Status Transition:</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-ink-secondary">From</span>
                {data && (
                  <Badge variant={getAppealStatusBadgeVariant(data.appeal.status)}>
                    {formatAppealStatusLabel(data.appeal.status)}
                  </Badge>
                )}
                <span className="text-ink-muted" aria-hidden="true">
                  →
                </span>
                <span className="text-ink-secondary">To</span>
                <Badge variant={getAppealStatusBadgeVariant(decisionModalTarget)}>
                  {formatAppealStatusLabel(decisionModalTarget)}
                </Badge>
              </div>
            </div>

            {decisionModalTarget === 'OVERTURNED' && (
              <div
                role="note"
                className="rounded-md border border-line-strong bg-subtle p-3.5 text-xs leading-relaxed text-ink-primary"
              >
                <p className="font-semibold text-accent-primary">Policy Separation Disclosure:</p>
                <p className="mt-1 text-ink-secondary">
                  Overturning this appeal reverses the administrative integrity finding only. It
                  does not automatically change assessment scores, pass/fail outcomes, grading, or
                  Skill Passport evidence.
                </p>
              </div>
            )}

            {decisionModalTarget === 'UPHELD' && (
              <div
                role="note"
                className="rounded-md border border-status-self-reported-border bg-status-self-reported-bg p-3.5 text-xs leading-relaxed text-status-self-reported-fg"
              >
                <p className="font-semibold">Final Appeal Confirmation:</p>
                <p className="mt-1">
                  Upholds the original administrative integrity decision. Once finalized, this appeal
                  decision cannot be modified.
                </p>
              </div>
            )}

            {decisionModalTarget === 'UNDER_REVIEW' && (
              <div className="rounded-md border border-line-subtle bg-subtle p-3 text-xs leading-relaxed text-ink-secondary">
                Marks this appeal as actively under administrator review.
              </div>
            )}

            {decisionError && (
              <div
                role="alert"
                className="rounded-md border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-fg"
              >
                <p className="font-semibold">Unable to record appeal decision</p>
                <p className="mt-0.5">{decisionError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="appeal-decision-rationale-input" className={labelClassName}>
                  Administrative Rationale{' '}
                  <span className="text-status-danger-fg" aria-hidden="true">
                    *
                  </span>
                </label>
                <span
                  id="appeal-decision-rationale-counter"
                  className={`font-mono text-xs ${
                    trimmedRationale.length > 2000
                      ? 'font-bold text-status-danger-fg'
                      : 'text-ink-muted'
                  }`}
                >
                  {`${trimmedRationale.length} / 2,000 characters`}
                </span>
              </div>

              <textarea
                id="appeal-decision-rationale-input"
                name="rationale"
                rows={4}
                className={textareaClassName}
                placeholder="Enter justification for this appeal decision (minimum 5 characters)..."
                value={decisionRationale}
                disabled={submittingDecision}
                onChange={(e) => {
                  setDecisionRationale(e.target.value);
                  if (decisionError) setDecisionError(null);
                }}
                aria-describedby="appeal-decision-rationale-hint appeal-decision-rationale-counter"
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p id="appeal-decision-rationale-hint" className={fieldHintClassName}>
                  Non-empty explanation between 5 and 2,000 characters is required.
                </p>
                {trimmedRationale.length > 0 && trimmedRationale.length < 5 && (
                  <p className={fieldErrorClassName}>
                    {5 - trimmedRationale.length} more character
                    {5 - trimmedRationale.length === 1 ? '' : 's'} needed.
                  </p>
                )}
                {trimmedRationale.length > 2000 && (
                  <p className={fieldErrorClassName}>
                    Exceeds 2,000 character limit by {trimmedRationale.length - 2000} character
                    {trimmedRationale.length - 2000 === 1 ? '' : 's'}.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line-subtle pt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submittingDecision}
                onClick={handleCloseDecisionModal}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!isRationaleValid || submittingDecision}
                onClick={() => void handleSubmitDecision()}
              >
                {submittingDecision
                  ? 'Submitting...'
                  : formatConfirmButtonLabel(decisionModalTarget)}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
