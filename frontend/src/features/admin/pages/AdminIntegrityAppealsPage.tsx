import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { listAdminIntegrityAppeals } from '../adminApi';
import type {
  AdminIntegrityAppealListResponse,
  IntegrityAppealStatus,
  IntegrityReviewStatus,
} from '../types';

const PAGE_SIZE = 20;

const VALID_APPEAL_STATUSES = new Set<IntegrityAppealStatus>([
  'SUBMITTED',
  'UNDER_REVIEW',
  'UPHELD',
  'OVERTURNED',
]);

const VALID_ELIGIBLE_ORIGINAL_DECISIONS = new Set<IntegrityReviewStatus>([
  'WARNING_ISSUED',
  'VIOLATION_CONFIRMED',
]);

const APPEAL_STATUS_OPTIONS: Array<{ value: IntegrityAppealStatus; label: string }> = [
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'UPHELD', label: 'Upheld' },
  { value: 'OVERTURNED', label: 'Overturned' },
];

const ORIGINAL_DECISION_OPTIONS: Array<{ value: IntegrityReviewStatus; label: string }> = [
  { value: 'WARNING_ISSUED', label: 'Warning issued' },
  { value: 'VIOLATION_CONFIRMED', label: 'Violation confirmed' },
];

function parseAppealSearchParams(searchParams: URLSearchParams) {
  const search = searchParams.get('search')?.trim() ?? '';

  const rawStatus = (searchParams.get('status') ?? '').trim().toUpperCase();
  const status: IntegrityAppealStatus | '' = VALID_APPEAL_STATUSES.has(
    rawStatus as IntegrityAppealStatus,
  )
    ? (rawStatus as IntegrityAppealStatus)
    : '';

  const rawOriginalDecision = (searchParams.get('original_decision_status') ?? '')
    .trim()
    .toUpperCase();
  const originalDecisionStatus: IntegrityReviewStatus | '' = VALID_ELIGIBLE_ORIGINAL_DECISIONS.has(
    rawOriginalDecision as IntegrityReviewStatus,
  )
    ? (rawOriginalDecision as IntegrityReviewStatus)
    : '';

  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    search,
    status,
    originalDecisionStatus,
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

export function AdminIntegrityAppealsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const returnToQueue = `${location.pathname}${location.search}`;
  const parsed = useMemo(() => parseAppealSearchParams(searchParams), [searchParams]);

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
        originalDecisionStatus: parsed.originalDecisionStatus,
        page: parsed.page,
      }),
    [parsed.search, parsed.status, parsed.originalDecisionStatus, parsed.page],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminIntegrityAppealListResponse | null;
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

    const fetchAppeals = async () => {
      try {
        const response = await listAdminIntegrityAppeals({
          search: parsed.search,
          status: parsed.status,
          original_decision_status: parsed.originalDecisionStatus,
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
            : 'Unable to load the integrity appeals queue right now.';
        setSettledState({
          requestKey,
          data: null,
          error: message,
        });
      }
    };

    void fetchAppeals();

    return () => {
      active = false;
    };
  }, [
    parsed.search,
    parsed.status,
    parsed.originalDecisionStatus,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  const updateQueryParams = (updates: {
    search?: string;
    status?: IntegrityAppealStatus | '';
    original_decision_status?: IntegrityReviewStatus | '';
    page?: number;
  }) => {
    const next = new URLSearchParams(searchParams);

    if (updates.search !== undefined) {
      if (updates.search) next.set('search', updates.search);
      else next.delete('search');
    }
    if (updates.status !== undefined) {
      if (updates.status) next.set('status', updates.status);
      else next.delete('status');
    }
    if (updates.original_decision_status !== undefined) {
      if (updates.original_decision_status) {
        next.set('original_decision_status', updates.original_decision_status);
      } else {
        next.delete('original_decision_status');
      }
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
  const appeals = useMemo(() => data?.results ?? [], [data]);
  const totalPages = data?.total_pages ?? 1;
  const totalCount = data?.count ?? 0;
  const currentPageCount = data?.current_page_count ?? appeals.length;

  const hasActiveFilters = Boolean(
    parsed.search || parsed.status || parsed.originalDecisionStatus,
  );

  const activeFilterChips: string[] = [];
  if (parsed.search) activeFilterChips.push(`Search: "${parsed.search}"`);
  if (parsed.status) activeFilterChips.push(`Appeal status: ${formatAppealStatusLabel(parsed.status)}`);
  if (parsed.originalDecisionStatus) {
    activeFilterChips.push(
      `Original decision: ${formatOriginalDecisionLabel(parsed.originalDecisionStatus)}`,
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-xs tracking-wider text-accent-primary uppercase">
            Admin Integrity Oversight
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Integrity Appeals Queue
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            Review candidate appeals for finalized administrative integrity decisions. Appeal outcomes
            are audited independently and do not alter technical scores or Skill Passport evidence.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/admin/integrity-reviews"
            className="inline-flex h-8 items-center justify-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary whitespace-nowrap transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          >
            Integrity Reviews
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

      {/* Summary KPI Strip */}
      <div
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
        aria-label="Integrity appeals summary"
      >
        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Total Appeals
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink-primary tabular-nums sm:text-3xl">
            {summary ? summary.total : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">All recorded appeals</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Submitted
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-accent-primary tabular-nums sm:text-3xl">
            {summary ? summary.submitted : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Awaiting review start</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Under Review
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-status-evidence-fg tabular-nums sm:text-3xl">
            {summary ? summary.under_review : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Active administrator examination</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Finalized Appeals
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink-primary tabular-nums sm:text-3xl">
            {summary ? summary.upheld + summary.overturned : '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
            {summary
              ? `Upheld: ${summary.upheld} · Overturned: ${summary.overturned}`
              : 'Completed appeal decisions'}
          </p>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
            <div className="sm:col-span-2 lg:col-span-6">
              <label htmlFor="appeals-search" className={labelClassName}>
                Search Appeals
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="appeals-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Candidate name, email, assessment, or attempt ID..."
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

            <div className="lg:col-span-3">
              <label htmlFor="appeals-status-filter" className={labelClassName}>
                Appeal Status
              </label>
              <select
                id="appeals-status-filter"
                value={parsed.status}
                onChange={(e) =>
                  updateQueryParams({
                    status: e.target.value as IntegrityAppealStatus | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All statuses</option>
                {APPEAL_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="appeals-original-decision-filter" className={labelClassName}>
                Original Decision
              </label>
              <select
                id="appeals-original-decision-filter"
                value={parsed.originalDecisionStatus}
                onChange={(e) =>
                  updateQueryParams({
                    original_decision_status: e.target.value as IntegrityReviewStatus | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All decisions</option>
                {ORIGINAL_DECISION_OPTIONS.map((option) => (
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

      {/* Error State */}
      {loadError && (
        <Card className="border-status-danger-border bg-status-danger-bg p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-status-danger-fg">
                Unable to load integrity appeals queue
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
        <Card className="space-y-4 p-5" role="status" aria-label="Loading integrity appeals">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4 last:border-0 last:pb-0"
            >
              <div className="space-y-2">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-3 w-40" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-6 w-24" />
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Queue List & Empty States */}
      {!loading && !loadError && (
        <div className="space-y-4">
          {appeals.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-base font-semibold text-ink-primary">
                {hasActiveFilters
                  ? 'No integrity appeals match your active filters.'
                  : 'No integrity appeals in queue.'}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
                {hasActiveFilters
                  ? 'Try adjusting your search query or clearing active filters to view other appeals.'
                  : 'Appeals submitted by candidates for finalized warning or violation decisions will appear here.'}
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
                      <th className="px-5 py-3.5">Original Decision</th>
                      <th className="px-5 py-3.5">Appeal Status</th>
                      <th className="px-5 py-3.5">Submitted</th>
                      <th className="px-5 py-3.5">Final Decision</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {appeals.map((item) => {
                      const detailPath = `/admin/integrity-appeals/${encodeURIComponent(item.id)}`;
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
                          <td className="px-5 py-4">
                            <div className="font-semibold text-ink-primary">
                              {item.candidate.full_name}
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-ink-muted">
                              {item.candidate.email}
                            </div>
                          </td>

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
                          </td>

                          <td className="px-5 py-4">
                            <Badge
                              variant={getOriginalDecisionBadgeVariant(
                                item.original_decision_status,
                              )}
                            >
                              {formatOriginalDecisionLabel(item.original_decision_status)}
                            </Badge>
                          </td>

                          <td className="px-5 py-4">
                            <Badge variant={getAppealStatusBadgeVariant(item.status)}>
                              {formatAppealStatusLabel(item.status)}
                            </Badge>
                          </td>

                          <td className="px-5 py-4 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                            {formatDateTime(item.created_at)}
                          </td>

                          <td className="px-5 py-4 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                            {item.final_decision_at
                              ? formatDateTime(item.final_decision_at)
                              : 'Pending'}
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <Link
                              to={detailPath}
                              state={{ returnTo: returnToQueue }}
                              className="inline-flex h-8 items-center justify-center rounded-md border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
                            >
                              Inspect Appeal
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
                  appeal{totalCount === 1 ? '' : 's'}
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
