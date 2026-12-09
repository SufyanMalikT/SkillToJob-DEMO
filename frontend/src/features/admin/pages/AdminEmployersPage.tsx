import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { ConfirmDialog } from '../../assessments/components/ConfirmDialog';
import { AuthApiError } from '../../auth/authApi';
import { useAuth } from '../../auth/useAuth';
import {
  getAdminEmployerShortlist,
  getAdminOverview,
  listAdminUsers,
  updateAdminUserStatus,
} from '../adminApi';
import type {
  AdminEmployerShortlistResponse,
  AdminRoleUserCounts,
  AdminUserListResponse,
  AdminUserSummary,
} from '../types';

const PAGE_SIZE = 20;
const SHORTLIST_PAGE_SIZE = 10;

type StatusFilter = '' | 'true' | 'false';

function parseEmployerSearchParams(searchParams: URLSearchParams) {
  const search = searchParams.get('search')?.trim() ?? '';
  const rawIsActive = (searchParams.get('is_active') ?? '').trim().toLowerCase();
  const isActive: StatusFilter =
    rawIsActive === 'true' || rawIsActive === 'false' ? rawIsActive : '';
  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { search, isActive, page };
}

function formatDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleDateString(undefined, {
    dateStyle: 'medium',
  });
}

function formatEnumLabel(value: string | null): string {
  if (!value) {
    return 'Not specified';
  }
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AdminEmployersPage() {
  const { user: currentUser } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseEmployerSearchParams(searchParams), [searchParams]);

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
        isActive: parsed.isActive,
        page: parsed.page,
      }),
    [parsed.search, parsed.isActive, parsed.page],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminUserListResponse | null;
    employerSummary: AdminRoleUserCounts | null;
    error: string | null;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const listRequestIdRef = useRef(0);
  const shortlistRequestIdRef = useRef(0);

  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const employerSummary =
    settledState?.requestKey === requestKey ? settledState.employerSummary : null;
  const loadError = settledState?.requestKey === requestKey ? settledState.error : null;

  // Shortlist counts cache for listed employers
  const [shortlistCounts, setShortlistCounts] = useState<Record<string, number>>({});

  // Employer detail / shortlist modal state
  const [selectedEmployer, setSelectedEmployer] = useState<AdminUserSummary | null>(null);
  const [shortlistPage, setShortlistPage] = useState(1);
  const [shortlistRetryTick, setShortlistRetryTick] = useState(0);
  const selectedEmployerId = selectedEmployer?.id ?? null;
  const shortlistKey = selectedEmployerId
    ? `${selectedEmployerId}:${shortlistPage}:${shortlistRetryTick}`
    : null;
  const [settledShortlist, setSettledShortlist] = useState<{
    key: string;
    data: AdminEmployerShortlistResponse | null;
    error: string | null;
  } | null>(null);

  const shortlistLoading = Boolean(shortlistKey && settledShortlist?.key !== shortlistKey);
  const shortlistData =
    shortlistKey && settledShortlist?.key === shortlistKey ? settledShortlist.data : null;
  const shortlistError =
    shortlistKey && settledShortlist?.key === shortlistKey ? settledShortlist.error : null;

  // Status mutation state
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserSummary | null>(null);
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const requestId = ++listRequestIdRef.current;

    const fetchEmployers = async () => {
      try {
        const [usersResult, overviewResult] = await Promise.allSettled([
          listAdminUsers({
            role: 'EMPLOYER',
            search: parsed.search,
            is_active: parsed.isActive,
            page: parsed.page,
            page_size: PAGE_SIZE,
          }),
          getAdminOverview(),
        ]);

        if (!active || requestId !== listRequestIdRef.current) {
          return;
        }

        if (usersResult.status === 'rejected') {
          throw usersResult.reason;
        }

        const response = usersResult.value;
        const resolvedEmployerSummary =
          overviewResult.status === 'fulfilled'
            ? overviewResult.value.users.by_role.EMPLOYER
            : null;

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
          employerSummary: resolvedEmployerSummary,
          error: null,
        });

        // Prefetch shortlist count for listed employers
        void (async () => {
          const counts: Record<string, number> = {};
          await Promise.all(
            response.results.map(async (emp) => {
              try {
                const sl = await getAdminEmployerShortlist(emp.id, { page_size: 1 });
                if (typeof sl?.count === 'number') {
                  counts[emp.id] = sl.count;
                }
              } catch {
                // Ignore prefetch error so directory remains usable
              }
            }),
          );
          if (active && requestId === listRequestIdRef.current && Object.keys(counts).length > 0) {
            setShortlistCounts((prev) => ({ ...prev, ...counts }));
          }
        })();
      } catch (err) {
        if (!active || requestId !== listRequestIdRef.current) {
          return;
        }
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load employer accounts right now.';
        setSettledState({
          requestKey,
          data: null,
          employerSummary: null,
          error: message,
        });
      }
    };

    void fetchEmployers();

    return () => {
      active = false;
    };
  }, [
    parsed.search,
    parsed.isActive,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  // Fetch employer shortlist when an employer is selected or shortlistPage changes
  useEffect(() => {
    if (!selectedEmployerId || !shortlistKey) {
      return;
    }

    let active = true;
    const reqId = ++shortlistRequestIdRef.current;

    const fetchShortlist = async () => {
      try {
        const response = await getAdminEmployerShortlist(selectedEmployerId, {
          page: shortlistPage,
          page_size: SHORTLIST_PAGE_SIZE,
        });
        if (!active || reqId !== shortlistRequestIdRef.current) {
          return;
        }
        setSettledShortlist({
          key: shortlistKey,
          data: response,
          error: null,
        });
        setShortlistCounts((prev) => ({ ...prev, [selectedEmployerId]: response.count }));
      } catch (err) {
        if (!active || reqId !== shortlistRequestIdRef.current) {
          return;
        }
        const msg =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load shortlisted candidates for this employer.';
        setSettledShortlist({
          key: shortlistKey,
          data: null,
          error: msg,
        });
      }
    };

    void fetchShortlist();

    return () => {
      active = false;
    };
  }, [selectedEmployerId, shortlistPage, shortlistKey]);

  // Close modal on Escape
  useEffect(() => {
    if (!selectedEmployer) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deactivateTarget) {
        setSelectedEmployer(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedEmployer, deactivateTarget]);

  const updateQueryParams = (updates: {
    search?: string;
    is_active?: StatusFilter;
    page?: number;
  }) => {
    const next = new URLSearchParams(searchParams);

    if (updates.search !== undefined) {
      if (updates.search) next.set('search', updates.search);
      else next.delete('search');
    }
    if (updates.is_active !== undefined) {
      if (updates.is_active) next.set('is_active', updates.is_active);
      else next.delete('is_active');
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

  const handleOpenEmployerShortlist = (emp: AdminUserSummary) => {
    setSelectedEmployer(emp);
    setShortlistPage(1);
    setShortlistRetryTick(0);
    setActionError(null);
    setFeedbackMessage(null);
  };

  const handleToggleStatus = async (target: AdminUserSummary, nextStatus: boolean) => {
    if (mutatingUserId) {
      return;
    }

    if (!nextStatus) {
      if (target.id === currentUser?.id) {
        setActionError('Administrators cannot deactivate their own account.');
        return;
      }
      setDeactivateTarget(target);
      return;
    }

    setMutatingUserId(target.id);
    setActionError(null);
    setFeedbackMessage(null);

    try {
      const updated = await updateAdminUserStatus(target.id, true);
      setFeedbackMessage(`Activated account for ${updated.full_name} (${updated.email}).`);
      if (selectedEmployer && selectedEmployer.id === target.id) {
        setSelectedEmployer({
          ...selectedEmployer,
          is_active: true,
          updated_at: updated.updated_at,
        });
      }
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      const msg =
        err instanceof AuthApiError ? err.message : 'Unable to update account active status.';
      setActionError(msg);
    } finally {
      setMutatingUserId(null);
    }
  };

  const handleConfirmDeactivation = async () => {
    if (!deactivateTarget || mutatingUserId) {
      return;
    }

    const target = deactivateTarget;
    setMutatingUserId(target.id);
    setActionError(null);
    setFeedbackMessage(null);

    try {
      const updated = await updateAdminUserStatus(target.id, false);
      setDeactivateTarget(null);
      setFeedbackMessage(
        `Deactivated account for ${updated.full_name} (${updated.email}). Existing sessions have been invalidated.`,
      );
      if (selectedEmployer && selectedEmployer.id === target.id) {
        setSelectedEmployer({
          ...selectedEmployer,
          is_active: false,
          updated_at: updated.updated_at,
        });
      }
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      const msg =
        err instanceof AuthApiError ? err.message : 'Unable to deactivate account.';
      setActionError(msg);
      setDeactivateTarget(null);
    } finally {
      setMutatingUserId(null);
    }
  };

  const employers = data?.results ?? [];
  const totalPages = data?.total_pages ?? 1;
  const hasActiveFilters = Boolean(parsed.search || parsed.isActive);
  const totalEmployersDisplay =
    employerSummary !== null
      ? employerSummary.total
      : !hasActiveFilters && data
        ? data.count
        : '—';
  const activeEmployersDisplay = employerSummary !== null ? employerSummary.active : '—';
  const inactiveEmployersDisplay = employerSummary !== null ? employerSummary.inactive : '—';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Oversight
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Employer Oversight
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Monitor employer organizations, account status, and shortlisted talent pipelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="accent">Employer Operations</Badge>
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Employer account totals">
        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Total Employers
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-ink-primary tabular-nums">
            {totalEmployersDisplay}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Registered employer accounts</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Active Accounts
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-emerald-300 tabular-nums">
            {activeEmployersDisplay}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Enabled and able to shortlist candidates</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="block font-mono text-[11px] text-ink-muted uppercase">
            Inactive Accounts
          </span>
          <p className="mt-1.5 font-mono text-3xl font-bold text-ink-muted tabular-nums">
            {inactiveEmployersDisplay}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Deactivated with sessions revoked</p>
        </Card>
      </div>

      {/* Feedback & Action Banners */}
      {feedbackMessage && (
        <Card className="border-emerald-500/40 bg-emerald-950/20 p-4" role="status">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-emerald-200">{feedbackMessage}</p>
            <Button variant="secondary" size="sm" onClick={() => setFeedbackMessage(null)}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}

      {actionError && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-4" role="alert">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{actionError}</p>
            <Button variant="secondary" size="sm" onClick={() => setActionError(null)}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}

      {/* Search & Filter Bar */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Search Input */}
            <div className="md:col-span-8">
              <label htmlFor="employer-search" className={labelClassName}>
                Search Employers
              </label>
              <div className="flex gap-2">
                <input
                  id="employer-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by employer name or email..."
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
            <div className="md:col-span-4">
              <label htmlFor="employer-status-filter" className={labelClassName}>
                Account Status
              </label>
              <select
                id="employer-status-filter"
                value={parsed.isActive}
                onChange={(e) =>
                  updateQueryParams({
                    is_active: e.target.value as StatusFilter,
                    page: 1,
                  })
                }
                className={selectClassName}
              >
                <option value="">All Statuses</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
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
                {parsed.isActive === 'true' && (
                  <span className="font-semibold text-emerald-300">Active only </span>
                )}
                {parsed.isActive === 'false' && (
                  <span className="font-semibold text-rose-300">Inactive only </span>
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
        <Card className="space-y-4 p-5" role="status" aria-label="Loading employer accounts">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4 last:border-0 last:pb-0"
            >
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-64" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-8 w-28" />
              </div>
            </div>
          ))}
        </Card>
      ) : (
        /* Employer Table & Results */
        <div className="space-y-4">
          {employers.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-base font-semibold text-ink-primary">
                {hasActiveFilters
                  ? 'No employers found matching your criteria.'
                  : 'No employer accounts registered yet.'}
              </p>
              <p className="mt-1.5 text-sm text-ink-secondary">
                {hasActiveFilters
                  ? 'Try clearing or modifying your search and status filters.'
                  : 'When employer organizations register, they will be listed here.'}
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
                      <th className="px-5 py-3.5">Employer</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Date Joined</th>
                      <th className="px-5 py-3.5">Shortlisted Talent</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {employers.map((emp) => {
                      const count = shortlistCounts[emp.id];
                      const isSelf = emp.id === currentUser?.id;
                      const isMutating = mutatingUserId === emp.id;
                      return (
                        <tr
                          key={emp.id}
                          className="transition-colors hover:bg-elevated/40"
                        >
                          <td className="px-5 py-4">
                            <div className="font-semibold text-ink-primary">{emp.full_name}</div>
                            <div className="font-mono text-xs text-ink-muted">{emp.email}</div>
                          </td>
                          <td className="px-5 py-4">
                            <Badge variant={emp.is_active ? 'verified' : 'neutral'}>
                              {emp.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="px-5 py-4 text-xs text-ink-secondary">
                            {formatDate(emp.date_joined)}
                          </td>
                          <td className="px-5 py-4">
                            <span className="font-mono text-xs font-semibold tabular-nums text-ink-primary">
                              {typeof count === 'number'
                                ? `${count} candidate${count === 1 ? '' : 's'}`
                                : '—'}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenEmployerShortlist(emp)}
                              >
                                Inspect Shortlist
                              </Button>
                              {emp.is_active ? (
                                <Button
                                  variant="danger"
                                  size="sm"
                                  disabled={isSelf || isMutating}
                                  title={
                                    isSelf
                                      ? 'You cannot deactivate your own active admin account.'
                                      : undefined
                                  }
                                  onClick={() => void handleToggleStatus(emp, false)}
                                >
                                  {isMutating ? 'Updating...' : 'Deactivate'}
                                </Button>
                              ) : (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={isMutating}
                                  onClick={() => void handleToggleStatus(emp, true)}
                                >
                                  {isMutating ? 'Updating...' : 'Activate'}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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

      {/* Employer Detail & Shortlist Modal */}
      {selectedEmployer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="employer-shortlist-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[var(--radius-panel)] border border-line-strong bg-surface p-6 shadow-[var(--shadow-panel)]">
            {/* Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4">
              <div>
                <p className="font-mono text-xs tracking-wider text-amber-300 uppercase">
                  Employer Detail &amp; Shortlist Oversight
                </p>
                <h2
                  id="employer-shortlist-modal-title"
                  className="mt-1 text-xl font-bold text-ink-primary"
                >
                  {selectedEmployer.full_name}
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {selectedEmployer.email} &middot; Joined {formatDate(selectedEmployer.date_joined)}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Badge variant={selectedEmployer.is_active ? 'verified' : 'neutral'}>
                  {selectedEmployer.is_active ? 'Active' : 'Inactive'}
                </Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedEmployer(null)}
                >
                  Close
                </Button>
              </div>
            </div>

            {/* Modal Action Feedback & Error Alerts */}
            {feedbackMessage && (
              <Card className="mt-4 border-emerald-500/40 bg-emerald-950/20 p-3.5" role="status">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-emerald-200">{feedbackMessage}</p>
                  <Button variant="secondary" size="sm" onClick={() => setFeedbackMessage(null)}>
                    Dismiss
                  </Button>
                </div>
              </Card>
            )}

            {actionError && (
              <Card className="mt-4 border-status-danger/40 bg-status-danger/10 p-3.5" role="alert">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-rose-200">{actionError}</p>
                  <Button variant="secondary" size="sm" onClick={() => setActionError(null)}>
                    Dismiss
                  </Button>
                </div>
              </Card>
            )}

            {/* Employer Account Governance Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4">
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  Account Status: {selectedEmployer.is_active ? 'Active' : 'Deactivated'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {selectedEmployer.is_active
                    ? 'Employer is currently active and can discover candidates.'
                    : 'Employer is deactivated and cannot log in or make API calls.'}
                </p>
              </div>

              <div>
                {selectedEmployer.id === currentUser?.id ? (
                  <span className="text-xs text-ink-muted">Cannot modify current account</span>
                ) : selectedEmployer.is_active ? (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={mutatingUserId === selectedEmployer.id}
                    onClick={() => void handleToggleStatus(selectedEmployer, false)}
                  >
                    Deactivate Employer
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={mutatingUserId === selectedEmployer.id}
                    onClick={() => void handleToggleStatus(selectedEmployer, true)}
                  >
                    Reactivate Employer
                  </Button>
                )}
              </div>
            </div>

            {/* Shortlisted Candidates Content */}
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-ink-primary">
                  Shortlisted Candidates Pipeline
                </h3>
                {shortlistData && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-accent-bright">
                    {shortlistData.count} candidate{shortlistData.count === 1 ? '' : 's'} total
                  </span>
                )}
              </div>

              {shortlistLoading ? (
                <div className="space-y-3 py-4" role="status" aria-label="Loading shortlisted candidates">
                  {[0, 1, 2].map((i) => (
                    <Card key={i} className="space-y-2 p-4">
                      <Skeleton className="h-5 w-40" />
                      <Skeleton className="h-4 w-60" />
                      <Skeleton className="h-4 w-full" />
                    </Card>
                  ))}
                </div>
              ) : shortlistError ? (
                <Card className="border-status-danger/40 bg-status-danger/10 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-rose-200">{shortlistError}</p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShortlistRetryTick((prev) => prev + 1)}
                    >
                      Retry
                    </Button>
                  </div>
                </Card>
              ) : shortlistData && shortlistData.results.length === 0 ? (
                <Card className="p-8 text-center">
                  <p className="text-sm font-semibold text-ink-primary">
                    No candidates currently shortlisted by this employer.
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    When this employer adds candidates to their shortlist, they will appear here.
                  </p>
                </Card>
              ) : (
                shortlistData && (
                  <div className="space-y-3">
                    {shortlistData.results.map((c) => (
                      <Card
                        key={c.candidate_id}
                        className="space-y-3 p-4 transition-colors hover:border-line-strong"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-base font-semibold text-ink-primary">
                              {c.full_name}
                            </h4>
                            {c.headline && (
                              <p className="text-xs font-medium text-ink-secondary">
                                {c.headline}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {c.availability_status && (
                              <Badge variant="neutral">
                                {formatEnumLabel(c.availability_status)}
                              </Badge>
                            )}
                            {c.years_of_experience !== null && (
                              <Badge variant="evidence">
                                {c.years_of_experience} yrs exp
                              </Badge>
                            )}
                          </div>
                        </div>

                        {/* Location and Shortlisted Date */}
                        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                          {c.location && <span>Location: {c.location}</span>}
                          <span>
                            Shortlisted on {formatDate(c.shortlisted_at)}
                          </span>
                        </div>

                        {/* Verified Skills */}
                        {c.verified_skills.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="font-mono text-[11px] text-ink-muted uppercase">
                              Verified Competencies ({c.verified_skills_count})
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {c.verified_skills.map((skill) => (
                                <Badge key={skill.id} variant="verified">
                                  {skill.name} ({skill.best_percentage}% · {skill.evidence_count} evidence)
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Action Link to Candidate Skill Passport */}
                        <div className="pt-2">
                          <Link
                            to={`/employer/candidates/${c.candidate_id}/passport`}
                            state={{
                              fromPath: '/admin/employers',
                              fromSearch: location.search,
                            }}
                            className="inline-flex items-center text-xs font-semibold text-accent-bright hover:underline"
                          >
                            View Candidate Skill Passport &rarr;
                          </Link>
                        </div>
                      </Card>
                    ))}

                    {/* Shortlist Pagination */}
                    {shortlistData.total_pages > 1 && (
                      <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-xs">
                        <span className="text-ink-secondary">
                          Page {shortlistPage} of {shortlistData.total_pages}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={shortlistPage <= 1 || shortlistLoading}
                            onClick={() => setShortlistPage((p) => p - 1)}
                          >
                            Previous
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={
                              shortlistPage >= shortlistData.total_pages || shortlistLoading
                            }
                            onClick={() => setShortlistPage((p) => p + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Deactivation Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate Employer Account?"
        description={
          deactivateTarget
            ? `Are you sure you want to deactivate ${deactivateTarget.full_name} (${deactivateTarget.email})? Deactivating an employer account immediately invalidates all active session tokens and prevents the employer from logging in or making API requests.`
            : ''
        }
        confirmLabel={mutatingUserId ? 'Deactivating...' : 'Deactivate Account'}
        cancelLabel="Cancel"
        confirmVariant="danger"
        confirmDisabled={Boolean(mutatingUserId)}
        onConfirm={handleConfirmDeactivation}
        onCancel={() => {
          if (!mutatingUserId) {
            setDeactivateTarget(null);
          }
        }}
      />
    </div>
  );
}
