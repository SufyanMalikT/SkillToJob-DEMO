import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { listAdminIntegrityReviews } from '../adminApi';
import type {
  AdminIntegrityReviewListResponse,
  AttemptMonitoringStatus,
  IntegrityCameraPolicy,
  IntegrityReviewStatus,
  IntegritySignalCategory,
  IntegritySignalEventType,
} from '../types';

const PAGE_SIZE = 20;

const VALID_REVIEW_STATUSES = new Set<IntegrityReviewStatus>([
  'PENDING',
  'UNDER_REVIEW',
  'CLEARED',
  'WARNING_ISSUED',
  'VIOLATION_CONFIRMED',
]);

const VALID_CAMERA_POLICIES = new Set<IntegrityCameraPolicy>(['OPTIONAL', 'REQUIRED']);

const VALID_SIGNAL_CATEGORIES = new Set<IntegritySignalCategory>(['BROWSER', 'CAMERA']);

const VALID_EVENT_TYPES = new Set<IntegritySignalEventType>([
  'CAMERA_DISCONNECTED',
  'CAMERA_PERMISSION_DENIED',
  'FACE_NOT_DETECTED',
  'MULTIPLE_FACES_DETECTED',
  'FACE_DETECTED',
  'TAB_HIDDEN',
  'TAB_VISIBLE',
  'WINDOW_BLUR',
  'WINDOW_FOCUS',
]);

const REVIEW_STATUS_OPTIONS: Array<{ value: IntegrityReviewStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending review' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'CLEARED', label: 'Cleared' },
  { value: 'WARNING_ISSUED', label: 'Warning issued' },
  { value: 'VIOLATION_CONFIRMED', label: 'Violation confirmed' },
];

const EVENT_TYPE_OPTIONS: Array<{ value: IntegritySignalEventType; label: string }> = [
  { value: 'CAMERA_DISCONNECTED', label: 'Camera disconnected' },
  { value: 'CAMERA_PERMISSION_DENIED', label: 'Camera permission denied' },
  { value: 'FACE_NOT_DETECTED', label: 'Face not detected' },
  { value: 'MULTIPLE_FACES_DETECTED', label: 'Multiple faces detected' },
  { value: 'FACE_DETECTED', label: 'Face detected' },
  { value: 'TAB_HIDDEN', label: 'Tab hidden' },
  { value: 'TAB_VISIBLE', label: 'Tab visible' },
  { value: 'WINDOW_BLUR', label: 'Window blur' },
  { value: 'WINDOW_FOCUS', label: 'Window focus' },
];

function parseReviewSearchParams(searchParams: URLSearchParams) {
  const search = searchParams.get('search')?.trim() ?? '';

  const rawStatus = (searchParams.get('status') ?? '').trim().toUpperCase();
  const status: IntegrityReviewStatus | '' = VALID_REVIEW_STATUSES.has(
    rawStatus as IntegrityReviewStatus,
  )
    ? (rawStatus as IntegrityReviewStatus)
    : '';

  const rawPolicy = (searchParams.get('camera_policy') ?? '').trim().toUpperCase();
  const cameraPolicy: IntegrityCameraPolicy | '' = VALID_CAMERA_POLICIES.has(
    rawPolicy as IntegrityCameraPolicy,
  )
    ? (rawPolicy as IntegrityCameraPolicy)
    : '';

  const rawCategory = (
    searchParams.get('signal_category') ??
    searchParams.get('category') ??
    ''
  )
    .trim()
    .toUpperCase();
  const signalCategory: IntegritySignalCategory | '' = VALID_SIGNAL_CATEGORIES.has(
    rawCategory as IntegritySignalCategory,
  )
    ? (rawCategory as IntegritySignalCategory)
    : '';

  const rawEventType = (searchParams.get('event_type') ?? '').trim().toUpperCase();
  const eventType: IntegritySignalEventType | '' = VALID_EVENT_TYPES.has(
    rawEventType as IntegritySignalEventType,
  )
    ? (rawEventType as IntegritySignalEventType)
    : '';

  const assessmentId = searchParams.get('assessment_id')?.trim() ?? '';

  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    search,
    status,
    cameraPolicy,
    signalCategory,
    eventType,
    assessmentId,
    page,
  };
}

function formatDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatEstimatedDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return 'Unknown';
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
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function formatReviewStatusLabel(status: IntegrityReviewStatus): string {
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
  }
}

function getReviewStatusBadgeVariant(status: IntegrityReviewStatus): BadgeVariant {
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
  }
}

function formatCameraPolicyLabel(policy: IntegrityCameraPolicy): string {
  return policy === 'REQUIRED' ? 'Camera Required' : 'Camera Optional';
}

function formatAttemptStatusLabel(status: AttemptMonitoringStatus | null): string {
  switch (status) {
    case 'IN_PROGRESS':
      return 'In progress';
    case 'SUBMITTED':
      return 'Submitted';
    case 'EXPIRED':
      return 'Expired';
    default:
      return 'Unknown';
  }
}

function formatSubmissionStatusLabel(status: string | null): string {
  switch (status) {
    case 'PENDING_EVALUATION':
      return 'Pending evaluation';
    case 'AUTO_GRADED':
      return 'Auto-graded';
    case 'EVALUATED':
      return 'Evaluated';
    default:
      return status ?? 'No submission';
  }
}

function formatEventTypeLabel(eventType: IntegritySignalEventType): string {
  return (
    EVENT_TYPE_OPTIONS.find((opt) => opt.value === eventType)?.label ?? eventType
  );
}

export function AdminIntegrityReviewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const returnToQueue = `${location.pathname}${location.search}`;
  const parsed = useMemo(() => parseReviewSearchParams(searchParams), [searchParams]);

  const [searchInput, setSearchInput] = useState(parsed.search);
  const [prevAppliedSearch, setPrevAppliedSearch] = useState(parsed.search);
  const [reloadTick, setReloadTick] = useState(0);

  if (parsed.search !== prevAppliedSearch) {
    setPrevAppliedSearch(parsed.search);
    setSearchInput(parsed.search);
  }

  const queryKey = useMemo(
    () =>
      JSON.stringify({
        search: parsed.search,
        status: parsed.status,
        cameraPolicy: parsed.cameraPolicy,
        signalCategory: parsed.signalCategory,
        eventType: parsed.eventType,
        assessmentId: parsed.assessmentId,
        page: parsed.page,
      }),
    [
      parsed.search,
      parsed.status,
      parsed.cameraPolicy,
      parsed.signalCategory,
      parsed.eventType,
      parsed.assessmentId,
      parsed.page,
    ],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminIntegrityReviewListResponse | null;
    error: string | null;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const listRequestIdRef = useRef(0);

  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const loadError = settledState?.requestKey === requestKey ? settledState.error : null;

  useEffect(() => {
    let active = true;
    const requestId = ++listRequestIdRef.current;

    const fetchQueue = async () => {
      try {
        const response = await listAdminIntegrityReviews({
          search: parsed.search,
          status: parsed.status,
          camera_policy: parsed.cameraPolicy,
          signal_category: parsed.signalCategory,
          event_type: parsed.eventType,
          assessment_id: parsed.assessmentId,
          page: parsed.page,
          page_size: PAGE_SIZE,
        });

        if (!active || requestId !== listRequestIdRef.current) {
          return;
        }

        const maxValidPage = Math.max(1, response.total_pages || 1);
        if (parsed.page > maxValidPage) {
          const fallbackParams = new URLSearchParams(searchParams);
          if (maxValidPage > 1) {
            fallbackParams.set('page', String(maxValidPage));
          } else {
            fallbackParams.delete('page');
          }
          setSearchParams(fallbackParams, { replace: true });
          return;
        }

        setSettledState({
          requestKey,
          data: response,
          error: null,
        });
      } catch (err) {
        if (!active || requestId !== listRequestIdRef.current) {
          return;
        }
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load the integrity review queue right now.';
        setSettledState({
          requestKey,
          data: null,
          error: message,
        });
      }
    };

    void fetchQueue();

    return () => {
      active = false;
    };
  }, [
    parsed.search,
    parsed.status,
    parsed.cameraPolicy,
    parsed.signalCategory,
    parsed.eventType,
    parsed.assessmentId,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  const updateQueryParams = (updates: {
    search?: string;
    status?: IntegrityReviewStatus | '';
    camera_policy?: IntegrityCameraPolicy | '';
    signal_category?: IntegritySignalCategory | '';
    event_type?: IntegritySignalEventType | '';
    assessment_id?: string;
    page?: number;
  }) => {
    const next = new URLSearchParams(searchParams);
    next.delete('category');

    if (updates.search !== undefined) {
      if (updates.search) next.set('search', updates.search);
      else next.delete('search');
    }
    if (updates.status !== undefined) {
      if (updates.status) next.set('status', updates.status);
      else next.delete('status');
    }
    if (updates.camera_policy !== undefined) {
      if (updates.camera_policy) next.set('camera_policy', updates.camera_policy);
      else next.delete('camera_policy');
    }
    if (updates.signal_category !== undefined) {
      if (updates.signal_category) next.set('signal_category', updates.signal_category);
      else next.delete('signal_category');
    }
    if (updates.event_type !== undefined) {
      if (updates.event_type) next.set('event_type', updates.event_type);
      else next.delete('event_type');
    }
    if (updates.assessment_id !== undefined) {
      if (updates.assessment_id) next.set('assessment_id', updates.assessment_id);
      else next.delete('assessment_id');
    }
    if (updates.page !== undefined) {
      if (updates.page > 1) next.set('page', String(updates.page));
      else next.delete('page');
    }

    if (next.toString() === searchParams.toString()) {
      setReloadTick((prev) => prev + 1);
    } else {
      setSearchParams(next);
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateQueryParams({
      search: searchInput.trim(),
      page: 1,
    });
  };

  const handleClearFilters = () => {
    setSearchInput('');
    if (searchParams.toString() === '') {
      setReloadTick((prev) => prev + 1);
    } else {
      setSearchParams(new URLSearchParams());
    }
  };

  const summary = data?.summary ?? null;
  const reviews = useMemo(() => data?.results ?? [], [data]);
  const totalPages = data?.total_pages ?? 1;
  const totalCount = data?.count ?? 0;
  const currentPageCount = data?.current_page_count ?? reviews.length;

  const hasActiveFilters = Boolean(
    parsed.search ||
      parsed.status ||
      parsed.cameraPolicy ||
      parsed.signalCategory ||
      parsed.eventType ||
      parsed.assessmentId,
  );

  const activeFilterChips: string[] = [];
  if (parsed.search) activeFilterChips.push(`Search: "${parsed.search}"`);
  if (parsed.status) activeFilterChips.push(`Status: ${formatReviewStatusLabel(parsed.status)}`);
  if (parsed.cameraPolicy)
    activeFilterChips.push(`Camera policy: ${formatCameraPolicyLabel(parsed.cameraPolicy)}`);
  if (parsed.signalCategory)
    activeFilterChips.push(
      `Signal category: ${parsed.signalCategory === 'CAMERA' ? 'Camera' : 'Browser'}`,
    );
  if (parsed.eventType)
    activeFilterChips.push(`Event type: ${formatEventTypeLabel(parsed.eventType)}`);
  if (parsed.assessmentId) activeFilterChips.push(`Assessment ID: ${parsed.assessmentId}`);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-xs tracking-wider text-accent-primary uppercase">
            Admin Integrity Oversight
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Integrity Review Queue
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            Review assessment attempts flagged for human verification. Monitoring signals do not
            automatically fail attempts, alter scores, or restrict candidates.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/admin/integrity-appeals"
            className="inline-flex h-8 items-center justify-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary whitespace-nowrap transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          >
            Integrity Appeals
          </Link>
          <Button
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

      {/* Trust Boundary Notice */}
      <Card className="bg-subtle p-4 sm:px-5 sm:py-4">
        <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed sm:grid-cols-2 sm:gap-6">
          <div>
            <p className="font-semibold text-ink-primary">
              Client monitoring signals{' '}
              <span className="font-mono text-[11px] font-medium text-ink-muted">
                (CLIENT_OBSERVATION)
              </span>
            </p>
            <p className="mt-1 text-ink-secondary">
              Browser focus changes, camera disconnections, and face-detection events are signals
              recorded for context during review—not confirmed misconduct.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink-primary">
              Session &amp; review state{' '}
              <span className="font-mono text-[11px] font-medium text-ink-muted">
                (SERVER_AUTHORITATIVE)
              </span>
            </p>
            <p className="mt-1 text-ink-secondary">
              Attempt status, submission state, camera policy, and queue workflow status are enforced
              by the server.
            </p>
          </div>
        </div>
      </Card>

      {/* Summary KPI Strip */}
      <div
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
        aria-label="Integrity review summary"
      >
        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Total Reviews
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink-primary tabular-nums sm:text-3xl">
            {summary ? summary.total : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">All reviews across queue</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Pending Review
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-status-self-reported-fg tabular-nums sm:text-3xl">
            {summary ? summary.pending : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Awaiting initial review</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Under Review
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-status-evidence-fg tabular-nums sm:text-3xl">
            {summary ? summary.under_review : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Active assessment check</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Cleared
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-status-verified-fg tabular-nums sm:text-3xl">
            {summary ? summary.cleared : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Verified without issue</p>
        </Card>

        <Card className="col-span-2 p-4 sm:col-span-1 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Warnings &amp; Confirmed
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink-primary tabular-nums sm:text-3xl">
            {summary ? summary.warning_issued + summary.violation_confirmed : '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary
              ? `Warnings: ${summary.warning_issued} · Confirmed: ${summary.violation_confirmed}`
              : 'Recorded review outcomes'}
          </p>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
            <div className="sm:col-span-2 lg:col-span-4">
              <label htmlFor="integrity-search" className={labelClassName}>
                Search Queue
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="integrity-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Candidate name, email, or assessment..."
                  className={inputClassName}
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                >
                  Search
                </Button>
              </div>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="integrity-status-filter" className={labelClassName}>
                Review Status
              </label>
              <select
                id="integrity-status-filter"
                value={parsed.status}
                onChange={(e) =>
                  updateQueryParams({
                    status: e.target.value as IntegrityReviewStatus | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All statuses</option>
                {REVIEW_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="integrity-camera-policy-filter" className={labelClassName}>
                Camera Policy
              </label>
              <select
                id="integrity-camera-policy-filter"
                value={parsed.cameraPolicy}
                onChange={(e) =>
                  updateQueryParams({
                    camera_policy: e.target.value as IntegrityCameraPolicy | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All policies</option>
                <option value="REQUIRED">Required</option>
                <option value="OPTIONAL">Optional</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="integrity-category-filter" className={labelClassName}>
                Signal Category
              </label>
              <select
                id="integrity-category-filter"
                value={parsed.signalCategory}
                onChange={(e) =>
                  updateQueryParams({
                    signal_category: e.target.value as IntegritySignalCategory | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All categories</option>
                <option value="CAMERA">Camera</option>
                <option value="BROWSER">Browser</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="integrity-event-type-filter" className={labelClassName}>
                Event Type
              </label>
              <select
                id="integrity-event-type-filter"
                value={parsed.eventType}
                onChange={(e) =>
                  updateQueryParams({
                    event_type: e.target.value as IntegritySignalEventType | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All event types</option>
                {EVENT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-secondary">
                <span className="font-medium text-ink-primary">Active filters:</span>
                {activeFilterChips.map((chip, index) => (
                  <span key={chip} className="inline-flex items-center gap-2">
                    {index > 0 && <span aria-hidden="true">·</span>}
                    <span className="font-medium text-ink-primary">{chip}</span>
                  </span>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="whitespace-nowrap shrink-0"
              >
                Clear all filters
              </Button>
            </div>
          )}
        </form>
      </Card>

      {/* Error State (never falls back to empty queue) */}
      {loadError && (
        <Card
          className="border-status-danger-border bg-status-danger-bg p-5"
          role="alert"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-status-danger-fg">
                Unable to load integrity review queue
              </p>
              <p className="mt-0.5 text-sm text-status-danger-fg">{loadError}</p>
            </div>
            <Button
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

      {/* Loading State */}
      {loading && (
        <Card className="space-y-4 p-5" role="status" aria-label="Loading integrity reviews">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4 last:border-0 last:pb-0"
            >
              <div className="space-y-2">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-3 w-64" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-6 w-28" />
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Populated & Empty Queue States */}
      {!loading && !loadError && (
        <div className="space-y-4">
          {reviews.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-base font-semibold text-ink-primary">
                {hasActiveFilters
                  ? 'No integrity reviews match your active filters.'
                  : 'No integrity reviews in queue.'}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
                {hasActiveFilters
                  ? 'Try adjusting your search query or clearing active filters to view other queue records.'
                  : 'Attempts flagged for camera interruptions or monitoring review will appear here when recorded.'}
              </p>
              {hasActiveFilters && (
                <div className="mt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleClearFilters}
                    className="whitespace-nowrap shrink-0"
                  >
                    Clear Filters
                  </Button>
                </div>
              )}
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line-subtle bg-subtle font-mono text-[11px] text-ink-muted uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Candidate</th>
                      <th className="px-5 py-3.5">Assessment &amp; Attempt</th>
                      <th className="px-5 py-3.5">Review Status</th>
                      <th className="px-5 py-3.5">Monitoring Signals</th>
                      <th className="px-5 py-3.5">Session State</th>
                      <th className="px-5 py-3.5">Created</th>
                      <th className="px-5 py-3.5 text-right">Timeline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {reviews.map((item) => {
                      const signalCounts = item.event_counts;
                      const detailPath = `/admin/integrity-reviews/${encodeURIComponent(item.attempt_id)}`;
                      return (
                        <tr
                          key={item.id}
                          onClick={(event) => {
                            if (
                              event.target instanceof Element &&
                              event.target.closest('a, button')
                            ) {
                              return;
                            }
                            navigate(detailPath, { state: { returnTo: returnToQueue } });
                          }}
                          className="cursor-pointer align-top transition-colors duration-150 hover:bg-elevated/60"
                        >
                          {/* Candidate identity */}
                          <td className="px-5 py-4">
                            <div className="font-semibold text-ink-primary">
                              {item.candidate.full_name}
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-ink-muted">
                              {item.candidate.email}
                            </div>
                          </td>

                          {/* Assessment, attempt ID, camera policy */}
                          <td className="px-5 py-4">
                            <div className="font-medium text-ink-primary">
                              {item.assessment.title}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                              <span className="font-mono tabular-nums">
                                Attempt ID: {item.attempt_id}
                              </span>
                              {item.attempt_number !== null && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    #{item.attempt_number}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="mt-1.5">
                              <Badge
                                variant={item.camera_policy === 'REQUIRED' ? 'accent' : 'neutral'}
                              >
                                {formatCameraPolicyLabel(item.camera_policy)}
                              </Badge>
                            </div>
                          </td>

                          {/* Server-managed review status */}
                          <td className="px-5 py-4">
                            <div className="space-y-1">
                              <Badge variant={getReviewStatusBadgeVariant(item.review_status)}>
                                {formatReviewStatusLabel(item.review_status)}
                              </Badge>
                              {item.integrity_review_required &&
                                (item.review_status === 'PENDING' ||
                                  item.review_status === 'UNDER_REVIEW') && (
                                  <p className="text-xs text-ink-secondary">
                                    Monitoring signal recorded
                                  </p>
                                )}
                            </div>
                          </td>

                          {/* Client-observed monitoring signal summary & first interruption */}
                          <td className="px-5 py-4">
                            <div className="font-mono text-xs text-ink-primary tabular-nums">
                              Browser: {signalCounts.by_category.BROWSER}
                              <span aria-hidden="true"> · </span>
                              Camera: {signalCounts.by_category.CAMERA}
                              <span aria-hidden="true"> · </span>
                              Total: {signalCounts.total}
                            </div>
                            {item.browser_interruption_summary && (
                              <p className="mt-1 text-xs text-ink-secondary">
                                Tab/focus interruptions:{' '}
                                <span className="font-mono font-medium text-ink-primary tabular-nums">
                                  {item.browser_interruption_summary.interruption_count}
                                </span>
                                <span aria-hidden="true"> · </span>
                                Reported hidden:{' '}
                                <span className="font-mono font-medium text-ink-primary tabular-nums">
                                  {formatEstimatedDurationMs(
                                    item.browser_interruption_summary.reported_hidden_duration_ms,
                                  )}
                                </span>
                              </p>
                            )}
                            {item.camera_intelligence_summary &&
                              (item.camera_intelligence_summary.face_absence.observation_count > 0 ||
                                item.camera_intelligence_summary.multiple_faces.observation_count >
                                  0) && (
                                <div className="mt-1 space-y-0.5 text-xs text-ink-secondary">
                                  {item.camera_intelligence_summary.face_absence.observation_count >
                                    0 && (
                                    <p>
                                      Face absence:{' '}
                                      <span className="font-mono font-medium text-ink-primary tabular-nums">
                                        {
                                          item.camera_intelligence_summary.face_absence
                                            .observation_count
                                        }{' '}
                                        obs
                                      </span>
                                      <span aria-hidden="true"> · </span>
                                      Duration:{' '}
                                      <span className="font-mono font-medium text-ink-primary tabular-nums">
                                        {formatEstimatedDurationMs(
                                          item.camera_intelligence_summary.face_absence
                                            .measured_duration_ms,
                                        )}
                                      </span>
                                      {item.camera_intelligence_summary.face_absence.recovered && (
                                        <>
                                          <span aria-hidden="true"> · </span>
                                          <span>Recovered</span>
                                        </>
                                      )}
                                    </p>
                                  )}
                                  {item.camera_intelligence_summary.multiple_faces
                                    .observation_count > 0 && (
                                    <p>
                                      Multiple faces:{' '}
                                      <span className="font-mono font-medium text-ink-primary tabular-nums">
                                        {
                                          item.camera_intelligence_summary.multiple_faces
                                            .observation_count
                                        }{' '}
                                        obs
                                      </span>
                                      <span aria-hidden="true"> · </span>
                                      Duration:{' '}
                                      <span className="font-mono font-medium text-ink-primary tabular-nums">
                                        {formatEstimatedDurationMs(
                                          item.camera_intelligence_summary.multiple_faces
                                            .measured_duration_ms,
                                        )}
                                      </span>
                                      {item.camera_intelligence_summary.multiple_faces
                                        .recovered && (
                                        <>
                                          <span aria-hidden="true"> · </span>
                                          <span>Recovered</span>
                                        </>
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}
                            <p className="mt-1 text-xs text-ink-secondary">
                              {item.first_camera_interrupted_at ? (
                                <>
                                  First interruption:{' '}
                                  <span className="font-mono tabular-nums text-ink-primary">
                                    {formatDateTime(item.first_camera_interrupted_at)}
                                  </span>
                                </>
                              ) : (
                                'No camera interruption'
                              )}
                            </p>
                            {item.trigger_reason && (
                              <p className="mt-1 max-w-xs text-xs leading-snug text-ink-secondary">
                                Trigger: {item.trigger_reason}
                              </p>
                            )}
                            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                              CLIENT_OBSERVATION
                            </p>
                          </td>

                          {/* Server-authoritative attempt & submission state */}
                          <td className="px-5 py-4">
                            <div className="text-xs text-ink-primary">
                              Attempt:{' '}
                              <span className="font-medium">
                                {formatAttemptStatusLabel(item.attempt_status)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-ink-secondary">
                              Submission:{' '}
                              <span className="font-medium text-ink-primary">
                                {formatSubmissionStatusLabel(item.submission_status)}
                              </span>
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                              SERVER_AUTHORITATIVE
                            </p>
                          </td>

                          {/* Review creation time */}
                          <td className="px-5 py-4 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                            {formatDateTime(item.created_at)}
                          </td>

                          {/* Detail timeline navigation */}
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <Link
                              to={detailPath}
                              state={{ returnTo: returnToQueue }}
                              className="inline-flex h-8 items-center justify-center rounded-md border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
                            >
                              Inspect Timeline
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3.5 text-xs">
                <span className="text-ink-secondary tabular-nums">
                  Showing <span className="font-semibold text-ink-primary">{currentPageCount}</span>{' '}
                  of <span className="font-semibold text-ink-primary">{totalCount}</span> matching
                  review{totalCount === 1 ? '' : 's'}
                  <span aria-hidden="true"> · </span>
                  Page <span className="font-semibold text-ink-primary">{parsed.page}</span> of{' '}
                  <span className="font-semibold text-ink-primary">{totalPages}</span>
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={parsed.page <= 1 || loading}
                    onClick={() => updateQueryParams({ page: parsed.page - 1 })}
                    className="whitespace-nowrap shrink-0"
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={parsed.page >= totalPages || loading}
                    onClick={() => updateQueryParams({ page: parsed.page + 1 })}
                    className="whitespace-nowrap shrink-0"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
