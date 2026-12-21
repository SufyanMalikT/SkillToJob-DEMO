import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { listAdminAssessments } from '../../assessments/assessmentsApi';
import { AuthApiError } from '../../auth/authApi';
import {
  getAdminAttempt,
  getAdminAttemptIntegrity,
  listAdminAttempts,
  listAdminUsers,
} from '../adminApi';
import { AttemptIntegritySection } from '../components/AttemptIntegritySection';
import {
  formatIntegrityReviewStatusLabel,
  getIntegrityReviewStatusBadgeVariant,
} from '../integrityFormatters';
import type {
  AdminAttemptDetailResponse,
  AdminAttemptIntegrityDetailResponse,
  AdminAttemptsListResponse,
  AttemptMonitoringStatus,
} from '../types';

const PAGE_SIZE = 20;

function parseAttemptsSearchParams(searchParams: URLSearchParams) {
  const search = searchParams.get('search')?.trim() ?? '';
  const rawStatus = (searchParams.get('status') ?? '').trim().toUpperCase();
  const status: AttemptMonitoringStatus | '' =
    rawStatus === 'IN_PROGRESS' || rawStatus === 'SUBMITTED' || rawStatus === 'EXPIRED'
      ? (rawStatus as AttemptMonitoringStatus)
      : '';
  const assessmentId = searchParams.get('assessment_id')?.trim() ?? '';
  const candidateId = searchParams.get('candidate_id')?.trim() ?? '';
  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { search, status, assessmentId, candidateId, page };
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

function getStatusBadgeVariant(
  status: AttemptMonitoringStatus,
): 'neutral' | 'accent' | 'evidence' | 'verified' | 'self-reported' {
  switch (status) {
    case 'IN_PROGRESS':
      return 'evidence'; // Sky
    case 'SUBMITTED':
      return 'verified'; // Emerald
    case 'EXPIRED':
      return 'neutral'; // Slate
  }
}

function formatStatusLabel(status: AttemptMonitoringStatus): string {
  switch (status) {
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'SUBMITTED':
      return 'Submitted';
    case 'EXPIRED':
      return 'Expired';
  }
}

export function AdminAttemptsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseAttemptsSearchParams(searchParams), [searchParams]);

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
        assessmentId: parsed.assessmentId,
        candidateId: parsed.candidateId,
        page: parsed.page,
      }),
    [parsed.search, parsed.status, parsed.assessmentId, parsed.candidateId, parsed.page],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminAttemptsListResponse | null;
    error: string | null;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);
  const integrityRequestIdRef = useRef(0);

  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const loadError = settledState?.requestKey === requestKey ? settledState.error : null;

  // Optional filter dropdown catalogs (best-effort; degrade gracefully)
  const [catalogAssessments, setCatalogAssessments] = useState<Array<{ id: string; label: string }>>([]);
  const [catalogCandidates, setCatalogCandidates] = useState<Array<{ id: string; label: string }>>([]);

  // Attempt detail modal state
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [detailOpenNonce, setDetailOpenNonce] = useState(0);
  const [detailRetryTick, setDetailRetryTick] = useState(0);
  const [integrityRetryTick, setIntegrityRetryTick] = useState(0);
  const detailKey = selectedAttemptId
    ? `${selectedAttemptId}:${detailOpenNonce}:${detailRetryTick}`
    : null;
  const integrityKey = selectedAttemptId
    ? `${selectedAttemptId}:${detailOpenNonce}:${integrityRetryTick}`
    : null;
  const [settledDetail, setSettledDetail] = useState<{
    key: string;
    data: AdminAttemptDetailResponse | null;
    error: string | null;
  } | null>(null);
  const [settledIntegrity, setSettledIntegrity] = useState<{
    key: string;
    data: AdminAttemptIntegrityDetailResponse | null;
    error: string | null;
  } | null>(null);

  const detailLoading = Boolean(detailKey && settledDetail?.key !== detailKey);
  const detailData = detailKey && settledDetail?.key === detailKey ? settledDetail.data : null;
  const detailError = detailKey && settledDetail?.key === detailKey ? settledDetail.error : null;

  const integrityLoading = Boolean(integrityKey && settledIntegrity?.key !== integrityKey);
  const integrityData =
    integrityKey && settledIntegrity?.key === integrityKey ? settledIntegrity.data : null;
  const integrityError =
    integrityKey && settledIntegrity?.key === integrityKey ? settledIntegrity.error : null;

  useEffect(() => {
    let active = true;

    const loadFilterCatalogs = async () => {
      const [assessmentsRes, candidatesRes] = await Promise.allSettled([
        listAdminAssessments({ page: 1 }),
        listAdminUsers({ role: 'CANDIDATE', page_size: 100 }),
      ]);

      if (!active) {
        return;
      }

      if (assessmentsRes.status === 'fulfilled' && Array.isArray(assessmentsRes.value?.results)) {
        setCatalogAssessments(
          assessmentsRes.value.results.map((item) => ({
            id: item.id,
            label: item.title,
          })),
        );
      }

      if (candidatesRes.status === 'fulfilled' && Array.isArray(candidatesRes.value?.results)) {
        setCatalogCandidates(
          candidatesRes.value.results.map((item) => ({
            id: item.id,
            label: item.full_name,
          })),
        );
      }
    };

    void loadFilterCatalogs();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = ++listRequestIdRef.current;

    const fetchAttempts = async () => {
      try {
        const response = await listAdminAttempts({
          search: parsed.search,
          status: parsed.status,
          assessment_id: parsed.assessmentId,
          candidate_id: parsed.candidateId,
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
            : 'Unable to load assessment attempts right now.';
        setSettledState({
          requestKey,
          data: null,
          error: message,
        });
      }
    };

    void fetchAttempts();

    return () => {
      active = false;
    };
  }, [
    parsed.search,
    parsed.status,
    parsed.assessmentId,
    parsed.candidateId,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  // Fetch attempt detail when selected
  useEffect(() => {
    if (!selectedAttemptId || !detailKey) {
      return;
    }

    let active = true;
    const reqId = ++detailRequestIdRef.current;

    const fetchDetail = async () => {
      try {
        const response = await getAdminAttempt(selectedAttemptId);
        if (!active || reqId !== detailRequestIdRef.current) {
          return;
        }
        setSettledDetail({
          key: detailKey,
          data: response,
          error: null,
        });
      } catch (err) {
        if (!active || reqId !== detailRequestIdRef.current) {
          return;
        }
        const msg =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load attempt details right now.';
        setSettledDetail({
          key: detailKey,
          data: null,
          error: msg,
        });
      }
    };

    void fetchDetail();

    return () => {
      active = false;
    };
  }, [selectedAttemptId, detailKey]);

  // Fetch attempt integrity observations independently so partial errors don't block scores/progress
  useEffect(() => {
    if (!selectedAttemptId || !integrityKey) {
      return;
    }

    let active = true;
    const reqId = ++integrityRequestIdRef.current;

    const fetchIntegrity = async () => {
      try {
        const response = await getAdminAttemptIntegrity(selectedAttemptId);
        if (!active || reqId !== integrityRequestIdRef.current) {
          return;
        }
        setSettledIntegrity({
          key: integrityKey,
          data: response,
          error: null,
        });
      } catch (err) {
        if (!active || reqId !== integrityRequestIdRef.current) {
          return;
        }
        const msg =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load integrity observations right now.';
        setSettledIntegrity({
          key: integrityKey,
          data: null,
          error: msg,
        });
      }
    };

    void fetchIntegrity();

    return () => {
      active = false;
    };
  }, [selectedAttemptId, integrityKey]);

  const closeAttemptModal = useCallback(() => {
    detailRequestIdRef.current += 1;
    integrityRequestIdRef.current += 1;
    setSelectedAttemptId(null);
    setSettledDetail(null);
    setSettledIntegrity(null);
    setDetailRetryTick(0);
    setIntegrityRetryTick(0);
  }, []);

  const openAttemptModal = (attemptId: string) => {
    setSettledDetail(null);
    setSettledIntegrity(null);
    setDetailRetryTick(0);
    setIntegrityRetryTick(0);
    setDetailOpenNonce((prev) => prev + 1);
    setSelectedAttemptId(attemptId);
  };

  // Close modal on Escape
  useEffect(() => {
    if (!selectedAttemptId) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAttemptModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedAttemptId, closeAttemptModal]);

  const updateQueryParams = (updates: {
    search?: string;
    status?: AttemptMonitoringStatus | '';
    assessment_id?: string;
    candidate_id?: string;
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
    if (updates.assessment_id !== undefined) {
      if (updates.assessment_id) next.set('assessment_id', updates.assessment_id);
      else next.delete('assessment_id');
    }
    if (updates.candidate_id !== undefined) {
      if (updates.candidate_id) next.set('candidate_id', updates.candidate_id);
      else next.delete('candidate_id');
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
  const attempts = useMemo(() => data?.results ?? [], [data]);
  const totalPages = data?.total_pages ?? 1;
  const hasActiveFilters = Boolean(
    parsed.search || parsed.status || parsed.assessmentId || parsed.candidateId,
  );

  const assessmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of catalogAssessments) {
      map.set(item.id, item.label);
    }
    for (const attempt of attempts) {
      if (!map.has(attempt.assessment.id)) {
        map.set(attempt.assessment.id, attempt.assessment.title);
      }
    }
    if (parsed.assessmentId && !map.has(parsed.assessmentId)) {
      map.set(parsed.assessmentId, `Assessment (${parsed.assessmentId})`);
    }
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalogAssessments, attempts, parsed.assessmentId]);

  const candidateOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of catalogCandidates) {
      map.set(item.id, item.label);
    }
    for (const attempt of attempts) {
      if (!map.has(attempt.candidate.id)) {
        map.set(attempt.candidate.id, attempt.candidate.full_name);
      }
    }
    if (parsed.candidateId && !map.has(parsed.candidateId)) {
      map.set(parsed.candidateId, `Candidate (${parsed.candidateId})`);
    }
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalogCandidates, attempts, parsed.candidateId]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Assessment Attempt Monitoring
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Live operational feed of candidate assessment sessions, progress status, and scoring results.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="accent">Live Operations</Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReloadTick((prev) => prev + 1)}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards (Authoritative from Backend) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Assessment attempt summary">
        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Total Attempts
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-ink-primary tabular-nums">
            {summary ? summary.total : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Filtered dataset attempts</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            In Progress
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-sky-300 tabular-nums">
            {summary ? summary.in_progress : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Active within timer window</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Submitted
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-emerald-300 tabular-nums">
            {summary ? summary.submitted : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Completed and handed in</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Expired
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-ink-muted tabular-nums">
            {summary ? summary.expired : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Past deadline unsubmitted</p>
        </Card>
      </div>

      {/* Search & Filter Bar */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Search Input */}
            <div className="md:col-span-6">
              <label htmlFor="attempt-search" className={labelClassName}>
                Search Attempts
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="attempt-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search candidate name, email, or assessment title..."
                  className={inputClassName}
                />
                <Button type="submit" variant="secondary" size="sm" className="shrink-0">
                  Search
                </Button>
                {(hasActiveFilters || searchInput) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleClearFilters}
                    className="shrink-0"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            {/* Status Filter */}
            <div className="md:col-span-2">
              <label htmlFor="attempt-status-filter" className={labelClassName}>
                Attempt Status
              </label>
              <select
                id="attempt-status-filter"
                value={parsed.status}
                onChange={(e) =>
                  updateQueryParams({
                    status: e.target.value as AttemptMonitoringStatus | '',
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All Statuses</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>

            {/* Assessment Filter */}
            <div className="md:col-span-2">
              <label htmlFor="attempt-assessment-filter" className={labelClassName}>
                Assessment
              </label>
              <select
                id="attempt-assessment-filter"
                value={parsed.assessmentId}
                onChange={(e) =>
                  updateQueryParams({
                    assessment_id: e.target.value,
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All Assessments</option>
                {assessmentOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Candidate Filter */}
            <div className="md:col-span-2">
              <label htmlFor="attempt-candidate-filter" className={labelClassName}>
                Candidate
              </label>
              <select
                id="attempt-candidate-filter"
                value={parsed.candidateId}
                onChange={(e) =>
                  updateQueryParams({
                    candidate_id: e.target.value,
                    page: 1,
                  })
                }
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="">All Candidates</option>
                {candidateOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-xs">
              <span className="text-ink-secondary">
                Filters applied:{' '}
                {parsed.search && (
                  <span className="font-semibold text-ink-primary">"{parsed.search}" </span>
                )}
                {parsed.status && (
                  <span className="font-semibold text-accent-bright">
                    Status: {formatStatusLabel(parsed.status)}{' '}
                  </span>
                )}
                {parsed.assessmentId && (
                  <span className="font-semibold text-ink-primary">
                    Assessment: {assessmentOptions.find((a) => a.id === parsed.assessmentId)?.label ?? parsed.assessmentId}{' '}
                  </span>
                )}
                {parsed.candidateId && (
                  <span className="font-semibold text-ink-primary">
                    Candidate: {candidateOptions.find((c) => c.id === parsed.candidateId)?.label ?? parsed.candidateId}{' '}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleClearFilters}
                className="font-semibold text-accent-bright hover:underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </form>
      </Card>

      {/* Load Error State */}
      {loadError && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{loadError}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadTick((prev) => prev + 1)}
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <Card className="space-y-4 p-5" role="status" aria-label="Loading assessment attempts">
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
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-8 w-24" />
              </div>
            </div>
          ))}
        </Card>
      ) : (
        /* Attempt Results */
        <div className="space-y-4">
          {attempts.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-base font-semibold text-ink-primary">
                {hasActiveFilters
                  ? 'No assessment attempts found matching your criteria.'
                  : 'No assessment attempts recorded yet.'}
              </p>
              <p className="mt-1.5 text-sm text-ink-secondary">
                {hasActiveFilters
                  ? 'Try modifying your search or clearing the status filter.'
                  : 'When candidates begin taking assessments, their sessions will appear here live.'}
              </p>
              {hasActiveFilters && (
                <div className="mt-4">
                  <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                    Clear Filters
                  </Button>
                </div>
              )}
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line-subtle bg-canvas/60 font-mono text-[11px] text-ink-muted uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Candidate</th>
                      <th className="px-5 py-3.5">Assessment</th>
                      <th className="px-5 py-3.5">Attempt Status</th>
                      <th className="px-5 py-3.5">Started &amp; Expiration</th>
                      <th className="px-5 py-3.5">Submission / Result</th>
                      <th className="px-5 py-3.5">Integrity</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {attempts.map((attempt) => (
                      <tr
                        key={attempt.id}
                        className="transition-colors hover:bg-elevated/40"
                      >
                        {/* Candidate */}
                        <td className="px-5 py-4">
                          <div className="font-semibold text-ink-primary">
                            {attempt.candidate.full_name}
                          </div>
                          <div className="font-mono text-xs text-ink-muted">
                            {attempt.candidate.email}
                          </div>
                        </td>

                        {/* Assessment */}
                        <td className="px-5 py-4">
                          <div className="font-medium text-ink-primary">
                            {attempt.assessment.title}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="neutral">
                              {attempt.assessment.difficulty}
                            </Badge>
                            <span className="font-mono text-xs text-ink-muted">
                              Attempt {attempt.attempt_number}/{attempt.max_attempts}
                            </span>
                          </div>
                        </td>

                        {/* Attempt Status */}
                        <td className="px-5 py-4">
                          <Badge variant={getStatusBadgeVariant(attempt.status)}>
                            {formatStatusLabel(attempt.status)}
                          </Badge>
                        </td>

                        {/* Timestamps */}
                        <td className="px-5 py-4 text-xs text-ink-secondary">
                          <div>Started: {formatDateTime(attempt.started_at)}</div>
                          <div className="text-ink-muted">
                            Expires: {formatDateTime(attempt.expires_at)}
                          </div>
                        </td>

                        {/* Submission / Result */}
                        <td className="px-5 py-4">
                          {attempt.submission ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {attempt.submission.passed !== null && (
                                  <Badge
                                    variant={attempt.submission.passed ? 'verified' : 'neutral'}
                                  >
                                    {attempt.submission.passed ? 'Passed' : 'Not Passed'}
                                  </Badge>
                                )}
                                <span className="font-mono text-xs font-semibold tabular-nums text-ink-primary">
                                  {attempt.submission.final_score !== null
                                    ? `${attempt.submission.final_score} pts${
                                        attempt.submission.final_percentage !== null
                                          ? ` (${attempt.submission.final_percentage}%)`
                                          : ''
                                      }`
                                    : 'Pending'}
                                </span>
                              </div>
                              <span className="block font-mono text-[11px] text-ink-muted">
                                {attempt.submission.status}
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-ink-muted">
                              {attempt.status === 'IN_PROGRESS'
                                ? 'In Progress'
                                : 'No Submission'}
                            </span>
                          )}
                        </td>

                        {/* Integrity Indicator */}
                        <td className="px-5 py-4">
                          {attempt.integrity_review_status ||
                          attempt.integrity_review_required ||
                          (attempt.integrity_event_count ?? 0) > 0 ? (
                            <div className="flex flex-col items-start gap-1">
                              {attempt.integrity_review_status ? (
                                <Badge
                                  variant={getIntegrityReviewStatusBadgeVariant(
                                    attempt.integrity_review_status,
                                  )}
                                >
                                  {formatIntegrityReviewStatusLabel(
                                    attempt.integrity_review_status,
                                  )}
                                </Badge>
                              ) : attempt.integrity_review_required ? (
                                <Badge variant="self-reported">Review Required</Badge>
                              ) : null}
                              {(attempt.integrity_event_count ?? 0) > 0 && (
                                <Badge variant="evidence">
                                  {attempt.integrity_event_count} observation
                                  {attempt.integrity_event_count === 1 ? '' : 's'}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-ink-muted">
                              No observations
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openAttemptModal(attempt.id)}
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3.5 text-xs">
                <span className="text-ink-secondary">
                  Showing page <span className="font-semibold text-ink-primary">{parsed.page}</span>{' '}
                  of <span className="font-semibold text-ink-primary">{totalPages}</span> (
                  {data?.count ?? 0} total)
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={parsed.page <= 1 || loading}
                    onClick={() => updateQueryParams({ page: parsed.page - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={parsed.page >= totalPages || loading}
                    onClick={() => updateQueryParams({ page: parsed.page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Attempt Detail Modal */}
      {selectedAttemptId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attempt-detail-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeAttemptModal();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[var(--radius-panel)] border border-line-strong bg-surface p-6 shadow-[var(--shadow-panel)]">
            {/* Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4">
              <div>
                <p className="font-mono text-xs tracking-wider text-amber-300 uppercase">
                  Attempt Operational Inspection
                </p>
                <h2 id="attempt-detail-modal-title" className="mt-1 text-xl font-bold text-ink-primary">
                  {detailData ? detailData.assessment.title : 'Assessment Attempt'}
                </h2>
                {detailData && (
                  <p className="mt-0.5 text-sm text-ink-secondary">
                    Candidate: <span className="font-semibold text-ink-primary">{detailData.candidate.full_name}</span>{' '}
                    ({detailData.candidate.email})
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {detailData && (
                  <Badge variant={getStatusBadgeVariant(detailData.status)}>
                    {formatStatusLabel(detailData.status)}
                  </Badge>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={closeAttemptModal}
                >
                  Close
                </Button>
              </div>
            </div>

            {/* Modal Content */}
            {detailLoading ? (
              <div className="space-y-4 py-6" role="status" aria-label="Loading attempt details">
                <Skeleton className="h-6 w-52" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : detailError ? (
              <Card className="mt-4 border-status-danger/40 bg-status-danger/10 p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-rose-200">{detailError}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDetailRetryTick((prev) => prev + 1)}
                  >
                    Retry
                  </Button>
                </div>
              </Card>
            ) : (
              detailData && (
                <div className="mt-5 space-y-5">
                  {/* Assessment & Session Timing Card */}
                  <Card className="p-4 sm:p-5">
                    <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                      Session Identity &amp; Timing
                    </h3>
                    <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div>
                        <span className="block font-mono text-[11px] text-ink-muted">Attempt</span>
                        <span className="mt-1 block font-mono text-sm font-semibold text-ink-primary">
                          {detailData.attempt_number} of {detailData.max_attempts}
                        </span>
                      </div>
                      <div>
                        <span className="block font-mono text-[11px] text-ink-muted">Difficulty</span>
                        <span className="mt-1 block font-mono text-sm font-semibold text-ink-primary">
                          {detailData.assessment.difficulty}
                        </span>
                      </div>
                      <div>
                        <span className="block font-mono text-[11px] text-ink-muted">Passing Score</span>
                        <span className="mt-1 block font-mono text-sm font-semibold text-ink-primary">
                          {detailData.assessment.passing_score} pts
                        </span>
                      </div>
                      <div>
                        <span className="block font-mono text-[11px] text-ink-muted">Duration</span>
                        <span className="mt-1 block font-mono text-sm font-semibold text-ink-primary">
                          {detailData.duration_minutes} mins
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-line-subtle pt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-ink-muted">Started: </span>
                        <span className="font-medium text-ink-primary">
                          {formatDateTime(detailData.started_at)}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted">Expires: </span>
                        <span className="font-medium text-ink-primary">
                          {formatDateTime(detailData.expires_at)}
                        </span>
                      </div>
                    </div>
                  </Card>

                  {/* Task Progress Summary */}
                  <Card className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                        Progress Summary
                      </h3>
                      <span className="font-mono text-xs font-semibold tabular-nums text-accent-bright">
                        {detailData.progress_summary.answered_tasks_count} /{' '}
                        {detailData.progress_summary.total_tasks_count} tasks answered
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-canvas/70">
                      <div
                        className="h-full bg-accent-bright transition-all"
                        style={{
                          width: `${
                            detailData.progress_summary.total_tasks_count > 0
                              ? (detailData.progress_summary.answered_tasks_count /
                                  detailData.progress_summary.total_tasks_count) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </Card>

                  {/* Submission Evaluation Summary */}
                  <Card className="p-4 sm:p-5">
                    <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                      Submission &amp; Evaluation
                    </h3>

                    {detailData.submission ? (
                      <div className="mt-3 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-ink-primary">
                              Status: {detailData.submission.status}
                            </span>
                            {detailData.submission.passed !== null && (
                              <Badge
                                variant={detailData.submission.passed ? 'verified' : 'neutral'}
                              >
                                {detailData.submission.passed ? 'Passed' : 'Not Passed'}
                              </Badge>
                            )}
                          </div>

                          <div className="text-xs text-ink-muted">
                            Submitted on {formatDateTime(detailData.submission.submitted_at)}
                          </div>
                        </div>

                        {/* Scoring Breakdown */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                            <span className="block font-mono text-[11px] text-ink-muted">
                              Objective Score
                            </span>
                            <span className="mt-1 block font-mono text-base font-semibold text-ink-primary">
                              {detailData.submission.objective_score} /{' '}
                              {detailData.submission.objective_max_points} pts
                              {detailData.submission.objective_percentage !== null &&
                                ` (${detailData.submission.objective_percentage}%)`}
                            </span>
                          </div>

                          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                            <span className="block font-mono text-[11px] text-ink-muted">
                              Manual Score
                            </span>
                            <span className="mt-1 block font-mono text-base font-semibold text-ink-primary">
                              {detailData.submission.manual_score !== null
                                ? `${detailData.submission.manual_score} / ${detailData.submission.manual_max_points} pts`
                                : detailData.submission.requires_manual_evaluation
                                  ? `Pending (${detailData.submission.pending_manual_tasks} task${
                                      detailData.submission.pending_manual_tasks === 1 ? '' : 's'
                                    })`
                                  : 'Not Required'}
                            </span>
                          </div>

                          <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3 col-span-2 sm:col-span-1">
                            <span className="block font-mono text-[11px] text-ink-muted">
                              Final Score
                            </span>
                            <span className="mt-1 block font-mono text-base font-bold text-emerald-300">
                              {detailData.submission.final_score !== null
                                ? `${detailData.submission.final_score} / ${detailData.submission.total_max_points} pts${
                                    detailData.submission.final_percentage !== null
                                      ? ` (${detailData.submission.final_percentage}%)`
                                      : ''
                                  }`
                                : 'In Evaluation'}
                            </span>
                          </div>
                        </div>

                        {/* Review info */}
                        {detailData.submission.reviewed_at && (
                          <p className="text-xs text-ink-muted">
                            Reviewed on {formatDateTime(detailData.submission.reviewed_at)}
                          </p>
                        )}

                        {/* Link to Submission Queue Detail */}
                        <div className="pt-2">
                          <Link
                            to={`/admin/submissions/${detailData.submission.id}`}
                            className="inline-flex items-center text-xs font-semibold text-accent-bright hover:underline"
                          >
                            Open in Submission Review Queue &rarr;
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40 p-4 text-center">
                        <p className="text-sm font-medium text-ink-primary">
                          No submission submitted yet for this attempt.
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {detailData.status === 'IN_PROGRESS'
                            ? 'Candidate is actively working within the time window.'
                            : 'Attempt expired without candidate submitting answers.'}
                        </p>
                      </div>
                    )}
                  </Card>

                  {/* Assessment Integrity Section */}
                  <AttemptIntegritySection
                    attemptId={detailData.id}
                    data={integrityData}
                    loading={integrityLoading}
                    error={integrityError}
                    onRetry={() => setIntegrityRetryTick((prev) => prev + 1)}
                    fallbackCameraPolicy={detailData.camera_policy}
                    fallbackReviewStatus={detailData.integrity_review_status}
                    fallbackReviewRequired={detailData.integrity_review_required}
                  />
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
