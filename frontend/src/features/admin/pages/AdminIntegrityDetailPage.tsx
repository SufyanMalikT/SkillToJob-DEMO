import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Dialog } from '../../../components/ui/Dialog';
import {
  fieldErrorClassName,
  fieldHintClassName,
  labelClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { getAdminAttemptIntegrity, submitAdminIntegrityDecision } from '../adminApi';
import type {
  AdminAttemptIntegrityDetailResponse,
  AdminDecisionTargetStatus,
  AdminIntegrityClientEvent,
  AdminIntegrityEventMetadata,
  AdminIntegrityLifecycleEvent,
  AttemptMonitoringStatus,
  IntegrityCameraPolicy,
  IntegrityLifecycleEventType,
  IntegrityReviewStatus,
  IntegritySignalEventType,
} from '../types';

type TimelineFilter = 'ALL' | 'SERVER_AUTHORITATIVE' | 'BROWSER' | 'CAMERA';

interface DetailLocationState {
  returnTo?: unknown;
}

interface UnifiedTimelineEntry {
  key: string;
  timestamp: string;
  parsedTimeMs: number;
  sortTieOrder: number;
  trustLevel: 'SERVER_AUTHORITATIVE' | 'CLIENT_OBSERVATION';
  category: 'LIFECYCLE' | 'BROWSER' | 'CAMERA';
  eventType: IntegrityLifecycleEventType | IntegritySignalEventType;
  label: string;
  metadataItems: Array<{ label: string; value: string }>;
}

const ORDERED_SIGNAL_TYPES: IntegritySignalEventType[] = [
  'CAMERA_DISCONNECTED',
  'CAMERA_PERMISSION_DENIED',
  'MULTIPLE_FACES_DETECTED',
  'FACE_NOT_DETECTED',
  'FACE_DETECTED',
  'TAB_HIDDEN',
  'TAB_VISIBLE',
  'WINDOW_BLUR',
  'WINDOW_FOCUS',
];

function resolveSafeQueueBackLink(state: unknown): string {
  if (
    state &&
    typeof state === 'object' &&
    'returnTo' in state &&
    typeof (state as DetailLocationState).returnTo === 'string'
  ) {
    const candidate = (state as DetailLocationState).returnTo as string;
    if (
      candidate === '/admin/integrity-reviews' ||
      candidate.startsWith('/admin/integrity-reviews?')
    ) {
      return candidate;
    }
  }
  return '/admin/integrity-reviews';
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

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return `${ms} ms`;
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function formatReviewStatusLabel(status: IntegrityReviewStatus | null): string {
  switch (status) {
    case 'PENDING':
      return 'Pending review';
    case 'UNDER_REVIEW':
      return 'Under review';
    case 'CLEARED':
      return 'Cleared';
    case 'WARNING_ISSUED':
      return 'Warning issued';
    case 'VIOLATION_CONFIRMED':
      return 'Violation confirmed';
    default:
      return 'Not flagged for review';
  }
}

function getReviewStatusBadgeVariant(status: IntegrityReviewStatus | null): BadgeVariant {
  switch (status) {
    case 'PENDING':
      return 'self-reported';
    case 'UNDER_REVIEW':
      return 'evidence';
    case 'CLEARED':
      return 'verified';
    case 'WARNING_ISSUED':
      return 'accent';
    case 'VIOLATION_CONFIRMED':
      return 'danger';
    default:
      return 'neutral';
  }
}

function formatAttemptStatusLabel(status: AttemptMonitoringStatus): string {
  switch (status) {
    case 'IN_PROGRESS':
      return 'In progress';
    case 'SUBMITTED':
      return 'Submitted';
    case 'EXPIRED':
      return 'Expired';
  }
}

function formatSubmissionStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'PENDING_EVALUATION':
      return 'Pending evaluation';
    case 'AUTO_GRADED':
      return 'Auto-graded';
    case 'EVALUATED':
      return 'Evaluated';
    default:
      return status ?? 'No submission recorded';
  }
}

function formatCameraPolicyLabel(policy: IntegrityCameraPolicy): string {
  return policy === 'REQUIRED' ? 'Camera Required' : 'Camera Optional';
}

function formatSignalEventLabel(eventType: IntegritySignalEventType): string {
  switch (eventType) {
    case 'TAB_HIDDEN':
      return 'Browser tab hidden';
    case 'TAB_VISIBLE':
      return 'Browser tab visible';
    case 'WINDOW_BLUR':
      return 'Browser window lost focus';
    case 'WINDOW_FOCUS':
      return 'Browser window regained focus';
    case 'FACE_NOT_DETECTED':
      return 'No face detected in camera frame';
    case 'MULTIPLE_FACES_DETECTED':
      return 'Multiple faces detected in camera frame';
    case 'FACE_DETECTED':
      return 'Single face detected in camera frame';
    case 'CAMERA_PERMISSION_DENIED':
      return 'Camera permission denied';
    case 'CAMERA_DISCONNECTED':
      return 'Camera disconnected';
  }
}

function formatLifecycleEventLabel(eventType: IntegrityLifecycleEventType): string {
  switch (eventType) {
    case 'ATTEMPT_STARTED':
      return 'Attempt started';
    case 'SUBMISSION_RECORDED':
      return 'Submission recorded';
    case 'SUBMISSION_EVALUATED':
      return 'Evaluation finalized';
    case 'ATTEMPT_EXPIRED':
      return 'Attempt window expired';
  }
}

function formatClientEventMetadata(
  metadata: AdminIntegrityEventMetadata | undefined,
): Array<{ label: string; value: string }> {
  if (!metadata) {
    return [];
  }
  const items: Array<{ label: string; value: string }> = [];
  if (typeof metadata.duration_ms === 'number' && Number.isFinite(metadata.duration_ms)) {
    items.push({ label: 'Duration', value: formatDurationMs(metadata.duration_ms) });
  }
  if (typeof metadata.face_count === 'number' && Number.isFinite(metadata.face_count)) {
    items.push({ label: 'Face count', value: String(metadata.face_count) });
  }
  if (typeof metadata.detector_backend === 'string' && metadata.detector_backend.trim()) {
    items.push({ label: 'Detector backend', value: metadata.detector_backend });
  }
  if (typeof metadata.reason === 'string' && metadata.reason.trim()) {
    items.push({ label: 'Reported reason', value: metadata.reason });
  }
  return items;
}

function formatLifecycleMetadata(
  metadata: Record<string, unknown> | undefined,
): Array<{ label: string; value: string }> {
  if (!metadata) {
    return [];
  }
  const items: Array<{ label: string; value: string }> = [];
  if (typeof metadata.attempt_number === 'number') {
    items.push({ label: 'Attempt number', value: `#${metadata.attempt_number}` });
  }
  if (typeof metadata.submission_id === 'string' && metadata.submission_id.trim()) {
    items.push({ label: 'Submission ID', value: metadata.submission_id });
  }
  if (typeof metadata.status === 'string' && metadata.status.trim()) {
    items.push({ label: 'Submission status', value: formatSubmissionStatusLabel(metadata.status) });
  }
  if (typeof metadata.expires_at === 'string' && metadata.expires_at.trim()) {
    items.push({ label: 'Scheduled expiry', value: formatDateTime(metadata.expires_at) });
  }
  return items;
}

function buildUnifiedTimeline(
  lifecycleEvents: AdminIntegrityLifecycleEvent[],
  clientEvents: AdminIntegrityClientEvent[],
): UnifiedTimelineEntry[] {
  const mappedLifecycle: UnifiedTimelineEntry[] = lifecycleEvents.map((ev, index) => ({
    key: `lifecycle-${ev.event_type}-${ev.timestamp}-${index}`,
    timestamp: ev.timestamp,
    parsedTimeMs: Date.parse(ev.timestamp),
    sortTieOrder: index,
    trustLevel: 'SERVER_AUTHORITATIVE',
    category: 'LIFECYCLE',
    eventType: ev.event_type,
    label: formatLifecycleEventLabel(ev.event_type),
    metadataItems: formatLifecycleMetadata(ev.metadata),
  }));

  const mappedClient: UnifiedTimelineEntry[] = clientEvents.map((ev, index) => ({
    key: `client-${ev.id || index}`,
    timestamp: ev.recorded_at,
    parsedTimeMs: Date.parse(ev.recorded_at),
    sortTieOrder: lifecycleEvents.length + index,
    trustLevel: 'CLIENT_OBSERVATION',
    category: ev.category,
    eventType: ev.event_type,
    label: formatSignalEventLabel(ev.event_type),
    metadataItems: formatClientEventMetadata(ev.metadata),
  }));

  const combined = [...mappedLifecycle, ...mappedClient];
  combined.sort((a, b) => {
    const aValid = !Number.isNaN(a.parsedTimeMs);
    const bValid = !Number.isNaN(b.parsedTimeMs);
    if (aValid && bValid && a.parsedTimeMs !== b.parsedTimeMs) {
      return a.parsedTimeMs - b.parsedTimeMs;
    }
    if (a.timestamp !== b.timestamp) {
      return a.timestamp.localeCompare(b.timestamp);
    }
    return a.sortTieOrder - b.sortTieOrder;
  });

  return combined;
}

function formatAuditActionLabel(
  action: 'REVIEW_CREATED' | 'STATUS_CHANGED' | 'DECISION_RECORDED',
): string {
  if (action === 'REVIEW_CREATED') return 'Review Record Created';
  if (action === 'DECISION_RECORDED') return 'Decision Recorded';
  return 'Status Updated';
}

function formatTargetStatusDialogTitle(target: AdminDecisionTargetStatus): string {
  switch (target) {
    case 'UNDER_REVIEW':
      return 'Start Review';
    case 'CLEARED':
      return 'Clear Review';
    case 'WARNING_ISSUED':
      return 'Issue Warning';
    case 'VIOLATION_CONFIRMED':
      return 'Confirm Violation';
  }
}

function formatConfirmButtonLabel(target: AdminDecisionTargetStatus): string {
  switch (target) {
    case 'UNDER_REVIEW':
      return 'Confirm Start Review';
    case 'CLEARED':
      return 'Confirm Clear Review';
    case 'WARNING_ISSUED':
      return 'Confirm Warning';
    case 'VIOLATION_CONFIRMED':
      return 'Confirm Violation';
  }
}

export function AdminIntegrityDetailPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const location = useLocation();
  const backToQueuePath = resolveSafeQueueBackLink(location.state);

  const [reloadTick, setReloadTick] = useState(0);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('ALL');

  const [decisionModalTarget, setDecisionModalTarget] =
    useState<AdminDecisionTargetStatus | null>(null);
  const [decisionRationale, setDecisionRationale] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const trimmedRationale = decisionRationale.trim();
  const isRationaleTooShort = trimmedRationale.length < 5;
  const isRationaleTooLong = decisionRationale.length > 2000;
  const isRationaleValid = !isRationaleTooShort && !isRationaleTooLong;

  const handleCloseDecisionModal = () => {
    if (submittingDecision) {
      return;
    }
    setDecisionModalTarget(null);
    setDecisionRationale('');
    setDecisionError(null);
  };

  const handleOpenDecisionModal = (target: AdminDecisionTargetStatus) => {
    setDecisionModalTarget(target);
    setDecisionRationale('');
    setDecisionError(null);
  };

  const handleSubmitDecision = async () => {
    if (submittingRef.current || !decisionModalTarget || !isRationaleValid || !attemptId?.trim()) {
      return;
    }

    submittingRef.current = true;
    setSubmittingDecision(true);
    setDecisionError(null);

    try {
      await submitAdminIntegrityDecision(attemptId.trim(), {
        status: decisionModalTarget,
        rationale: trimmedRationale,
      });

      const refreshed = await getAdminAttemptIntegrity(attemptId.trim());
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
          'Unable to record decision due to a network or server issue. Please try again.',
        );
      }
    } finally {
      setSubmittingDecision(false);
      submittingRef.current = false;
    }
  };
  const requestKey = `${attemptId ?? ''}:${reloadTick}`;
  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminAttemptIntegrityDetailResponse | null;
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
      if (!attemptId?.trim()) {
        if (active) {
          setSettledState({
            requestKey,
            data: null,
            error: { message: 'Attempt identifier is missing.', isNotFound: true },
          });
        }
        return;
      }

      try {
        const response = await getAdminAttemptIntegrity(attemptId.trim());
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
              message: 'Unable to load attempt integrity timeline right now.',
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
  }, [attemptId, requestKey]);

  const unifiedTimeline = useMemo(() => {
    if (!data) {
      return [];
    }
    return buildUnifiedTimeline(data.lifecycle_events, data.events);
  }, [data]);

  const filteredTimeline = useMemo(() => {
    if (timelineFilter === 'ALL') {
      return unifiedTimeline;
    }
    if (timelineFilter === 'SERVER_AUTHORITATIVE') {
      return unifiedTimeline.filter((entry) => entry.trustLevel === 'SERVER_AUTHORITATIVE');
    }
    return unifiedTimeline.filter((entry) => entry.category === timelineFilter);
  }, [timelineFilter, unifiedTimeline]);

  const nonZeroTypeCounts = useMemo(() => {
    if (!data) {
      return [];
    }
    return ORDERED_SIGNAL_TYPES.filter((type) => (data.event_counts.by_type[type] ?? 0) > 0).map(
      (type) => ({
        type,
        label: formatSignalEventLabel(type),
        count: data.event_counts.by_type[type],
      }),
    );
  }, [data]);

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
            <span>Back to Integrity Review Queue</span>
          </Link>

          <div>
            <p className="font-mono text-xs tracking-wider text-accent-primary uppercase">
              Read-Only Attempt Integrity Timeline
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              {data ? `${data.candidate.full_name} — ${data.assessment.title}` : 'Attempt Integrity Detail'}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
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
        <div className="space-y-4" role="status" aria-label="Loading attempt integrity timeline">
          <Card className="space-y-4 p-5 sm:p-6">
            <Skeleton className="h-5 w-48" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </Card>
          <Card className="space-y-3 p-5 sm:p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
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
            Assessment attempt not found
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary">
            {loadError.message}
          </p>
          <div className="mt-5">
            <Link
              to={backToQueuePath}
              className="inline-flex h-9 items-center justify-center rounded-md border border-line-strong bg-surface px-4 text-xs font-semibold text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            >
              Return to Integrity Review Queue
            </Link>
          </div>
        </Card>
      )}

      {/* General API Error State */}
      {!loading && loadError && !loadError.isNotFound && (
        <Card
          className="border-status-danger-border bg-status-danger-bg p-5"
          role="alert"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-status-danger-fg">
                Unable to load attempt integrity detail
              </p>
              <p className="mt-0.5 text-sm text-status-danger-fg">{loadError.message}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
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
          </div>
        </Card>
      )}

      {/* Populated Detail Content */}
      {!loading && !loadError && data && (
        <div className="space-y-6">
          {/* Trust Boundary & Privacy Notice */}
          <Card className="bg-subtle p-4 sm:px-5 sm:py-4">
            <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed sm:grid-cols-2 sm:gap-6">
              <div>
                <p className="font-semibold text-ink-primary">
                  Client-observed monitoring signals{' '}
                  <span className="font-mono text-[11px] font-medium text-ink-muted">
                    (CLIENT_OBSERVATION)
                  </span>
                </p>
                <p className="mt-1 text-ink-secondary">
                  Browser visibility changes, window focus shifts, camera disconnections, and
                  face-count events are client-reported signals for human review—not verified proof
                  of misconduct, nor identity verification.
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink-primary">
                  Server-authoritative records{' '}
                  <span className="font-mono text-[11px] font-medium text-ink-muted">
                    (SERVER_AUTHORITATIVE)
                  </span>
                </p>
                <p className="mt-1 text-ink-secondary">
                  Attempt lifecycle milestones, submission state, camera policy, and review audit
                  entries are recorded on the server. Candidate answers and raw camera media are
                  never stored or exposed here.
                </p>
              </div>
            </div>
          </Card>

          {/* 1. Attempt Overview */}
          <section aria-labelledby="attempt-overview-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div>
                  <h2 id="attempt-overview-heading" className="text-base font-semibold text-ink-primary">
                    Attempt Overview
                  </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Server-recorded attempt context, assessment configuration, and current review status.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={data.camera_policy === 'REQUIRED' ? 'accent' : 'neutral'}>
                  {formatCameraPolicyLabel(data.camera_policy)}
                </Badge>
                <Badge variant={getReviewStatusBadgeVariant(data.review_status)}>
                  {formatReviewStatusLabel(data.review_status)}
                </Badge>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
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
                  Difficulty: {data.assessment.difficulty}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">Attempt Record</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-ink-primary tabular-nums">
                  {data.attempt.id}
                </dd>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                  Attempt #{data.attempt.attempt_number} of {data.attempt.max_attempts}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">
                  Session &amp; Submission State
                </dt>
                <dd className="mt-1 font-medium text-ink-primary">
                  Attempt: {formatAttemptStatusLabel(data.attempt.status)}
                </dd>
                <dd className="mt-0.5 text-xs text-ink-secondary">
                  Submission: {formatSubmissionStatusLabel(data.submission?.status)}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">Review Flag Status</dt>
                <dd className="mt-1 font-medium text-ink-primary">
                  {formatReviewStatusLabel(data.review_status)}
                </dd>
                <dd className="mt-0.5 text-xs text-ink-secondary">
                  {data.integrity_review_required
                    ? 'Flagged for human review context'
                    : 'Standard monitoring record'}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">
                  Review Created
                </dt>
                <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                  {data.review ? formatDateTime(data.review.created_at) : 'No review record'}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">
                  Review Last Updated
                </dt>
                <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                  {data.review ? formatDateTime(data.review.updated_at) : 'No review record'}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] text-ink-muted uppercase">
                  First Camera Interruption
                </dt>
                <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                  {data.camera_interruption_summary.first_interrupted_at
                    ? formatDateTime(data.camera_interruption_summary.first_interrupted_at)
                    : 'None recorded'}
                </dd>
              </div>
            </dl>
            </Card>
          </section>

          {/* 2. Administrative Review Decisions */}
          <section aria-labelledby="review-decisions-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div>
                  <h2 id="review-decisions-heading" className="text-base font-semibold text-ink-primary">
                    Administrative Review Decisions
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Record formal findings, advance investigation stages, or finalize outcomes with audited rationale.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-ink-muted">Current status:</span>
                  <Badge variant={getReviewStatusBadgeVariant(data.review_status)}>
                    {formatReviewStatusLabel(data.review_status)}
                  </Badge>
                </div>
              </div>

              <div className="mt-4">
                {data.review_status === 'PENDING' && (
                  <div className="space-y-3">
                    <p className="text-xs text-ink-secondary">
                      This attempt is flagged and pending evaluation. Select an administrative action to proceed:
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
                        onClick={() => handleOpenDecisionModal('CLEARED')}
                      >
                        Clear Review
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('WARNING_ISSUED')}
                      >
                        Issue Warning
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('VIOLATION_CONFIRMED')}
                      >
                        Confirm Violation
                      </Button>
                    </div>
                  </div>
                )}

                {data.review_status === 'UNDER_REVIEW' && (
                  <div className="space-y-3">
                    <p className="text-xs text-ink-secondary">
                      This attempt is currently under active review. Select an administrative decision below once examination of the signals is complete:
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('CLEARED')}
                      >
                        Clear Review
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('WARNING_ISSUED')}
                      >
                        Issue Warning
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => handleOpenDecisionModal('VIOLATION_CONFIRMED')}
                      >
                        Confirm Violation
                      </Button>
                    </div>
                  </div>
                )}

                {(data.review_status === 'CLEARED' ||
                  data.review_status === 'WARNING_ISSUED' ||
                  data.review_status === 'VIOLATION_CONFIRMED') && (
                  <div className="rounded-md border border-line-subtle bg-subtle p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink-primary">
                        Review outcome finalized:
                      </span>
                      <Badge variant={getReviewStatusBadgeVariant(data.review_status)}>
                        {formatReviewStatusLabel(data.review_status)}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      Review outcome finalized: {formatReviewStatusLabel(data.review_status)}. No further decision controls are available.
                    </p>
                    {data.review?.latest_decision_at && (
                      <p className="mt-1 font-mono text-xs text-ink-muted">
                        Decision recorded on {formatDateTime(data.review.latest_decision_at)}
                        {data.review.reviewer_id ? ` by Admin ${data.review.reviewer_id}` : ''}.
                      </p>
                    )}
                  </div>
                )}

                {data.review_status === null && (
                  <div className="rounded-md border border-line-subtle bg-subtle p-4 text-xs text-ink-secondary">
                    No integrity review recorded for this attempt.
                  </div>
                )}
              </div>
            </Card>
          </section>

          {/* 3. Integrity Signal Summary */}
          <section aria-labelledby="signal-summary-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line-subtle pb-4">
                <div>
                  <h2 id="signal-summary-heading" className="text-base font-semibold text-ink-primary">
                    Integrity Signal Summary
                  </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Counts reflect client-reported signals (<span className="font-mono">CLIENT_OBSERVATION</span>)
                  recorded by the browser during this attempt and are not independently verified proof.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-md border border-line-subtle bg-subtle p-3.5">
                <span className="block font-mono text-[11px] text-ink-muted uppercase">
                  Total Signals
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                  {data.event_counts.total}
                </p>
              </div>

              <div className="rounded-md border border-line-subtle bg-subtle p-3.5">
                <span className="block font-mono text-[11px] text-ink-muted uppercase">
                  Browser Signals
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                  {data.event_counts.by_category.BROWSER}
                </p>
              </div>

              <div className="rounded-md border border-line-subtle bg-subtle p-3.5">
                <span className="block font-mono text-[11px] text-ink-muted uppercase">
                  Camera Signals
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                  {data.event_counts.by_category.CAMERA}
                </p>
              </div>

              <div className="rounded-md border border-line-subtle bg-subtle p-3.5">
                <span className="block font-mono text-[11px] text-ink-muted uppercase">
                  Camera Disconnects
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                  {data.camera_interruption_summary.disconnect_count}
                </p>
              </div>

              <div className="col-span-2 rounded-md border border-line-subtle bg-subtle p-3.5 sm:col-span-1">
                <span className="block font-mono text-[11px] text-ink-muted uppercase">
                  Permission Denied
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                  {data.camera_interruption_summary.permission_denied_count}
                </p>
              </div>
            </div>

            {data.camera_interruption_summary.latest_interrupted_at && (
              <p className="mt-3 text-xs text-ink-secondary">
                Latest camera interruption recorded at{' '}
                <span className="font-mono font-medium text-ink-primary tabular-nums">
                  {formatDateTime(data.camera_interruption_summary.latest_interrupted_at)}
                </span>
                .
              </p>
            )}

            {data.browser_interruption_summary && (
              <div
                className="mt-4 rounded-md border border-line-subtle bg-subtle p-4"
                data-testid="browser-interruption-summary"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-[11px] font-semibold text-ink-primary uppercase">
                    Browser Interruption Summary
                  </h3>
                  <Badge variant="self-reported">CLIENT_OBSERVATION</Badge>
                </div>
                <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="font-mono text-[11px] text-ink-muted uppercase">
                      Distinct Interruptions
                    </dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-ink-primary tabular-nums">
                      {data.browser_interruption_summary.interruption_count}
                    </dd>
                    {data.browser_interruption_summary.policy_thresholds && (
                      <dd className="mt-0.5 text-[11px] text-ink-muted">
                        Review threshold:{' '}
                        {data.browser_interruption_summary.policy_thresholds.min_interruption_count}
                      </dd>
                    )}
                  </div>

                  <div>
                    <dt className="font-mono text-[11px] text-ink-muted uppercase">
                      Reported Hidden Duration (Est.)
                    </dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-ink-primary tabular-nums">
                      {data.browser_interruption_summary.reported_hidden_duration_ms !== null
                        ? formatDurationMs(
                            data.browser_interruption_summary.reported_hidden_duration_ms,
                          )
                        : 'Unknown (not reported)'}
                    </dd>
                    <dd className="mt-0.5 text-[11px] text-ink-muted">
                      {data.browser_interruption_summary.unknown_hidden_duration_events > 0
                        ? `${data.browser_interruption_summary.unknown_hidden_duration_events} return event${data.browser_interruption_summary.unknown_hidden_duration_events === 1 ? '' : 's'} omitted duration`
                        : 'Estimated from client-reported tab returns'}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[11px] text-ink-muted uppercase">
                      First Browser Interruption
                    </dt>
                    <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                      {data.browser_interruption_summary.first_interrupted_at
                        ? formatDateTime(data.browser_interruption_summary.first_interrupted_at)
                        : 'None recorded'}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[11px] text-ink-muted uppercase">
                      Latest Browser Interruption
                    </dt>
                    <dd className="mt-1 font-mono text-xs text-ink-primary tabular-nums">
                      {data.browser_interruption_summary.latest_interrupted_at
                        ? formatDateTime(data.browser_interruption_summary.latest_interrupted_at)
                        : 'None recorded'}
                    </dd>
                  </div>
                </dl>

                {(data.browser_interruption_summary.trigger_reason ??
                  data.review?.summary.trigger_reason) && (
                  <p className="mt-3 border-t border-line-subtle pt-2.5 text-xs text-ink-secondary">
                    <span className="font-semibold text-ink-primary">Trigger reason:</span>{' '}
                    {data.browser_interruption_summary.trigger_reason ??
                      data.review?.summary.trigger_reason}
                  </p>
                )}
              </div>
            )}

            {data.camera_intelligence_summary &&
              (data.camera_intelligence_summary.face_absence.observation_count > 0 ||
                data.camera_intelligence_summary.multiple_faces.observation_count > 0 ||
                data.camera_intelligence_summary.detected_patterns.length > 0) && (
                <div
                  className="mt-4 rounded-md border border-line-subtle bg-subtle p-4"
                  data-testid="camera-intelligence-summary"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-[11px] font-semibold text-ink-primary uppercase">
                        Camera Pattern Summary
                      </h3>
                      {data.camera_intelligence_summary.active_pattern && (
                        <Badge variant="accent">
                          Active:{' '}
                          {data.camera_intelligence_summary.active_pattern === 'FACE_ABSENCE'
                            ? 'Face Absence'
                            : 'Multiple Faces'}
                        </Badge>
                      )}
                    </div>
                    <Badge variant="self-reported">CLIENT_OBSERVATION</Badge>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-md border border-line-subtle bg-surface p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink-primary">
                          Face Absence (FACE_NOT_DETECTED)
                        </span>
                        <Badge
                          variant={
                            data.camera_intelligence_summary.face_absence.threshold_met
                              ? 'accent'
                              : data.camera_intelligence_summary.face_absence.recovered
                                ? 'verified'
                                : 'neutral'
                          }
                        >
                          {data.camera_intelligence_summary.face_absence.threshold_met
                            ? 'Policy threshold met'
                            : data.camera_intelligence_summary.face_absence.recovered
                              ? 'Recovered'
                              : data.camera_intelligence_summary.face_absence.observation_count > 0
                                ? 'Observation only'
                                : 'None'}
                        </Badge>
                      </div>
                      <dl className="mt-2.5 grid grid-cols-2 gap-3">
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Observations / Streak
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-ink-primary tabular-nums">
                            {data.camera_intelligence_summary.face_absence.observation_count} total
                            {' · '}
                            {
                              data.camera_intelligence_summary.face_absence
                                .max_consecutive_observations
                            }{' '}
                            max streak
                          </dd>
                          <dd className="mt-0.5 text-[11px] text-ink-muted">
                            Threshold:{' '}
                            {
                              data.camera_intelligence_summary.policy_thresholds
                                .min_consecutive_absence_observations
                            }{' '}
                            consecutive or{' '}
                            {formatDurationMs(
                              data.camera_intelligence_summary.policy_thresholds
                                .min_sustained_absence_duration_ms,
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Measured Absence Duration
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-ink-primary tabular-nums">
                            {data.camera_intelligence_summary.face_absence.measured_duration_ms !==
                            null
                              ? formatDurationMs(
                                  data.camera_intelligence_summary.face_absence
                                    .measured_duration_ms,
                                )
                              : 'Unknown (not reported)'}
                          </dd>
                          <dd className="mt-0.5 text-[11px] text-ink-muted">
                            {data.camera_intelligence_summary.face_absence.recovered &&
                            data.camera_intelligence_summary.face_absence.recovered_at
                              ? `Recovered at ${formatDateTime(
                                  data.camera_intelligence_summary.face_absence.recovered_at,
                                )}`
                              : data.camera_intelligence_summary.face_absence
                                    .unknown_duration_episodes > 0
                                ? `${data.camera_intelligence_summary.face_absence.unknown_duration_episodes} episode(s) without duration`
                                : 'No recovery event recorded'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="rounded-md border border-line-subtle bg-surface p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink-primary">
                          Multiple Faces (MULTIPLE_FACES_DETECTED)
                        </span>
                        <Badge
                          variant={
                            data.camera_intelligence_summary.multiple_faces.threshold_met
                              ? 'accent'
                              : data.camera_intelligence_summary.multiple_faces.recovered
                                ? 'verified'
                                : 'neutral'
                          }
                        >
                          {data.camera_intelligence_summary.multiple_faces.threshold_met
                            ? 'Policy threshold met'
                            : data.camera_intelligence_summary.multiple_faces.recovered
                              ? 'Recovered'
                              : data.camera_intelligence_summary.multiple_faces.observation_count >
                                  0
                                ? 'Observation only'
                                : 'None'}
                        </Badge>
                      </div>
                      <dl className="mt-2.5 grid grid-cols-2 gap-3">
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Observations / Streak
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-ink-primary tabular-nums">
                            {data.camera_intelligence_summary.multiple_faces.observation_count}{' '}
                            total ·{' '}
                            {
                              data.camera_intelligence_summary.multiple_faces
                                .max_consecutive_observations
                            }{' '}
                            max streak
                          </dd>
                          <dd className="mt-0.5 text-[11px] text-ink-muted">
                            Threshold:{' '}
                            {
                              data.camera_intelligence_summary.policy_thresholds
                                .min_multiple_face_observations
                            }{' '}
                            obs or{' '}
                            {formatDurationMs(
                              data.camera_intelligence_summary.policy_thresholds
                                .min_sustained_multiple_face_duration_ms,
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Measured Duration / Max Faces
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-ink-primary tabular-nums">
                            {data.camera_intelligence_summary.multiple_faces
                              .measured_duration_ms !== null
                              ? formatDurationMs(
                                  data.camera_intelligence_summary.multiple_faces
                                    .measured_duration_ms,
                                )
                              : 'Unknown (not reported)'}
                            {data.camera_intelligence_summary.multiple_faces
                              .max_face_count_observed !== null &&
                              ` · Max ${data.camera_intelligence_summary.multiple_faces.max_face_count_observed} faces`}
                          </dd>
                          <dd className="mt-0.5 text-[11px] text-ink-muted">
                            {data.camera_intelligence_summary.multiple_faces.recovered &&
                            data.camera_intelligence_summary.multiple_faces.recovered_at
                              ? `Recovered at ${formatDateTime(
                                  data.camera_intelligence_summary.multiple_faces.recovered_at,
                                )}`
                              : data.camera_intelligence_summary.multiple_faces
                                    .unknown_duration_episodes > 0
                                ? `${data.camera_intelligence_summary.multiple_faces.unknown_duration_episodes} episode(s) without duration`
                                : 'No recovery event recorded'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {data.camera_intelligence_summary.trigger_reason && (
                    <p className="mt-3 border-t border-line-subtle pt-2.5 text-xs text-ink-secondary">
                      <span className="font-semibold text-ink-primary">
                        Camera pattern trigger:
                      </span>{' '}
                      {data.camera_intelligence_summary.trigger_reason}
                    </p>
                  )}
                </div>
              )}

            <div className="mt-4 border-t border-line-subtle pt-4">
              <h3 className="font-mono text-[11px] font-medium text-ink-muted uppercase">
                Recorded Signal Types Breakdown
              </h3>
              {nonZeroTypeCounts.length === 0 ? (
                <p className="mt-2 text-xs text-ink-secondary">
                  No client monitoring signals were recorded for this attempt.
                </p>
              ) : (
                <dl className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {nonZeroTypeCounts.map((item) => (
                    <div
                      key={item.type}
                      className="flex items-center justify-between gap-3 rounded-md border border-line-subtle px-3 py-2 text-xs"
                    >
                      <dt className="font-medium text-ink-primary">{item.label}</dt>
                      <dd className="font-mono font-semibold text-ink-primary tabular-nums">
                        {item.count}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            </Card>
          </section>

          {/* 3. Chronological Timeline */}
          <section aria-labelledby="timeline-heading">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4">
                <div>
                  <h2 id="timeline-heading" className="text-base font-semibold text-ink-primary">
                    Chronological Timeline
                  </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Ordered sequence of server-authoritative session milestones and client-observed
                  monitoring signals. Face-detection signals reflect frame presence counts only, not
                  identity verification.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter timeline entries">
                {(
                  [
                    { id: 'ALL', label: `All (${unifiedTimeline.length})` },
                    {
                      id: 'SERVER_AUTHORITATIVE',
                      label: `Server Lifecycle (${data.lifecycle_events.length})`,
                    },
                    {
                      id: 'BROWSER',
                      label: `Browser (${data.event_counts.by_category.BROWSER})`,
                    },
                    {
                      id: 'CAMERA',
                      label: `Camera (${data.event_counts.by_category.CAMERA})`,
                    },
                  ] as const
                ).map((option) => {
                  const selected = timelineFilter === option.id;
                  return (
                    <Button
                      key={option.id}
                      type="button"
                      size="sm"
                      variant={selected ? 'primary' : 'secondary'}
                      onClick={() => setTimelineFilter(option.id)}
                      aria-pressed={selected}
                      className="whitespace-nowrap shrink-0"
                    >
                      {option.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            {data.events.length === 0 && (
              <div className="mt-4 rounded-md border border-line-subtle bg-subtle px-4 py-3 text-xs text-ink-secondary">
                No client monitoring events were recorded for this attempt. Only server-authoritative
                lifecycle milestones appear below.
              </div>
            )}

            {filteredTimeline.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-ink-primary">
                  No timeline entries match the selected filter.
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Switch back to All entries to review the complete attempt record.
                </p>
              </div>
            ) : (
              <ol className="mt-5 space-y-3" aria-label="Attempt chronological timeline">
                {filteredTimeline.map((entry) => {
                  const isServer = entry.trustLevel === 'SERVER_AUTHORITATIVE';
                  return (
                    <li
                      key={entry.key}
                      className={`rounded-md border p-4 ${
                        isServer
                          ? 'border-line-strong bg-subtle'
                          : 'border-line-subtle bg-surface'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink-primary">
                              {entry.label}
                            </span>
                            <Badge variant={isServer ? 'verified' : 'self-reported'}>
                              {entry.trustLevel}
                            </Badge>
                            <span className="font-mono text-[11px] text-ink-muted uppercase">
                              {entry.category}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-ink-muted">
                            Event type: {entry.eventType}
                          </p>
                        </div>

                        <time
                          dateTime={entry.timestamp}
                          className="font-mono text-xs font-medium text-ink-secondary tabular-nums whitespace-nowrap"
                        >
                          {formatDateTime(entry.timestamp)}
                        </time>
                      </div>

                      {entry.metadataItems.length > 0 && (
                        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line-subtle pt-2.5 text-xs">
                          {entry.metadataItems.map((meta) => (
                            <div key={`${entry.key}-${meta.label}`} className="flex items-center gap-1.5">
                              <dt className="text-ink-muted">{meta.label}:</dt>
                              <dd className="font-mono font-medium text-ink-primary tabular-nums">
                                {meta.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            </Card>
          </section>

          {/* 4. Review Audit History (Read-Only) */}
          <section aria-labelledby="audit-history-heading">
            <Card className="p-5 sm:p-6">
              <div className="border-b border-line-subtle pb-4">
                <h2 id="audit-history-heading" className="text-base font-semibold text-ink-primary">
                  Review Audit History
                </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Immutable server-recorded audit trail of review status transitions and explanations.
              </p>
            </div>

            {data.audit_history.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-ink-primary">
                  No review audit entries recorded yet.
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Audit entries are created automatically when an attempt enters the integrity review
                  queue or when an administrator updates its review status.
                </p>
              </div>
            ) : (
              <ol className="mt-4 space-y-3" aria-label="Review audit history">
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
                            ? `${formatReviewStatusLabel(entry.previous_status)} → `
                            : 'Initial → '}
                        </span>
                        <Badge variant={getReviewStatusBadgeVariant(entry.new_status)}>
                          {formatReviewStatusLabel(entry.new_status)}
                        </Badge>
                      </div>

                      <time
                        dateTime={entry.created_at}
                        className="font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap"
                      >
                        {formatDateTime(entry.created_at)}
                      </time>
                    </div>

                    <p className="mt-2 text-sm text-ink-primary">{entry.explanation}</p>

                    <p className="mt-2 font-mono text-[11px] text-ink-muted">
                      Recorded by:{' '}
                      {entry.admin_id ? `Admin ${entry.admin_id}` : 'Automated System'}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            </Card>
          </section>
        </div>
      )}

      {/* Rationale Confirmation Dialog */}
      <Dialog
        open={decisionModalTarget !== null}
        onClose={handleCloseDecisionModal}
        title={
          decisionModalTarget
            ? `Review Decision: ${formatTargetStatusDialogTitle(decisionModalTarget)}`
            : 'Review Decision'
        }
        eyebrow="Administrative Integrity Review"
        disableClose={submittingDecision}
        maxWidthClassName="max-w-xl"
      >
        {decisionModalTarget && (
          <div className="space-y-4">
            {/* Status transition display */}
            <div className="rounded-md border border-line-subtle bg-subtle p-3 text-xs">
              <span className="font-medium text-ink-muted">Intended Status Transition:</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-ink-secondary">From</span>
                <Badge variant={getReviewStatusBadgeVariant(data?.review_status ?? null)}>
                  {formatReviewStatusLabel(data?.review_status ?? null)}
                </Badge>
                <span className="text-ink-muted" aria-hidden="true">
                  →
                </span>
                <span className="text-ink-secondary">To</span>
                <Badge variant={getReviewStatusBadgeVariant(decisionModalTarget)}>
                  {formatReviewStatusLabel(decisionModalTarget)}
                </Badge>
              </div>
            </div>

            {/* Special Policy Disclosures */}
            {decisionModalTarget === 'VIOLATION_CONFIRMED' && (
              <div
                role="note"
                className="rounded-md border border-status-danger-border bg-status-danger-bg p-3.5 text-xs leading-relaxed text-status-danger-fg"
              >
                <p className="font-semibold">Special Policy Disclosure Warning:</p>
                <p className="mt-1">
                  Records administrative finding; does not automatically fail assessment or revoke verified skills.
                </p>
              </div>
            )}

            {decisionModalTarget === 'WARNING_ISSUED' && (
              <div
                role="note"
                className="rounded-md border border-line-strong bg-subtle p-3.5 text-xs leading-relaxed text-ink-primary"
              >
                <p className="font-semibold text-accent-primary">Special Policy Disclosure Warning:</p>
                <p className="mt-1 text-ink-secondary">
                  Records administrative caution; does not modify assessment scores.
                </p>
              </div>
            )}

            {decisionModalTarget === 'UNDER_REVIEW' && (
              <div className="rounded-md border border-line-subtle bg-subtle p-3 text-xs leading-relaxed text-ink-secondary">
                Moves attempt into active administrator review. Indicates an administrator is currently inspecting the integrity timeline.
              </div>
            )}

            {decisionModalTarget === 'CLEARED' && (
              <div className="rounded-md border border-line-subtle bg-subtle p-3 text-xs leading-relaxed text-ink-secondary">
                Clears integrity flags for this attempt. Confirms no administrative violations were substantiated.
              </div>
            )}

            {/* Error Alert */}
            {decisionError && (
              <div
                role="alert"
                className="rounded-md border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-fg"
              >
                <p className="font-semibold">Unable to record decision</p>
                <p className="mt-0.5">{decisionError}</p>
              </div>
            )}

            {/* Rationale input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="decision-rationale-input" className={labelClassName}>
                  Administrative Rationale <span className="text-status-danger-fg" aria-hidden="true">*</span>
                </label>
                <span
                  id="decision-rationale-counter"
                  className={`font-mono text-xs ${
                    decisionRationale.length > 2000
                      ? 'font-bold text-status-danger-fg'
                      : 'text-ink-muted'
                  }`}
                >
                  {`${decisionRationale.length} / 2,000 characters`}
                </span>
              </div>

              <textarea
                id="decision-rationale-input"
                name="rationale"
                rows={4}
                className={textareaClassName}
                placeholder="Enter justification for this review decision (minimum 5 characters)..."
                value={decisionRationale}
                disabled={submittingDecision}
                onChange={(e) => {
                  setDecisionRationale(e.target.value);
                  if (decisionError) setDecisionError(null);
                }}
                aria-describedby="decision-rationale-hint decision-rationale-counter"
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p id="decision-rationale-hint" className={fieldHintClassName}>
                  Non-empty explanation between 5 and 2,000 characters is required.
                </p>
                {trimmedRationale.length > 0 && trimmedRationale.length < 5 && (
                  <p className={fieldErrorClassName}>
                    {5 - trimmedRationale.length} more character
                    {5 - trimmedRationale.length === 1 ? '' : 's'} needed.
                  </p>
                )}
                {decisionRationale.length > 2000 && (
                  <p className={fieldErrorClassName}>
                    Exceeds 2,000 character limit by {decisionRationale.length - 2000} character
                    {decisionRationale.length - 2000 === 1 ? '' : 's'}.
                  </p>
                )}
              </div>
            </div>

            {/* Modal actions */}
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
                variant={decisionModalTarget === 'VIOLATION_CONFIRMED' ? 'danger' : 'primary'}
                size="sm"
                disabled={!isRationaleValid || submittingDecision}
                onClick={handleSubmitDecision}
              >
                {submittingDecision ? 'Submitting...' : formatConfirmButtonLabel(decisionModalTarget)}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
