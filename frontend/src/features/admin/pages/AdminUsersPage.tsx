import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { ConfirmDialog } from '../../assessments/components/ConfirmDialog';
import { AuthApiError } from '../../auth/authApi';
import type { UserRole } from '../../auth/types';
import { useAuth } from '../../auth/useAuth';
import { getAdminUser, listAdminUsers, updateAdminUserStatus } from '../adminApi';
import type { AdminUserDetail, AdminUserListResponse, AdminUserSummary } from '../types';

const PAGE_SIZE = 20;
const VALID_ROLES = new Set<UserRole>(['CANDIDATE', 'EMPLOYER', 'ADMIN']);

type StatusFilter = '' | 'true' | 'false';

function parseUserSearchParams(searchParams: URLSearchParams) {
  const search = searchParams.get('search')?.trim() ?? '';
  const rawRole = (searchParams.get('role') ?? '').trim().toUpperCase();
  const role: UserRole | '' = VALID_ROLES.has(rawRole as UserRole) ? (rawRole as UserRole) : '';

  const rawIsActive = (searchParams.get('is_active') ?? '').trim().toLowerCase();
  const isActive: StatusFilter =
    rawIsActive === 'true' || rawIsActive === 'false' ? rawIsActive : '';

  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { search, role, isActive, page };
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

function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'CANDIDATE':
      return 'Candidate';
    case 'EMPLOYER':
      return 'Employer';
    case 'ADMIN':
      return 'Admin';
  }
}

function formatEnumLabel(value: string | null): string {
  if (!value) {
    return 'Not set';
  }
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getRoleBadgeVariant(role: UserRole): 'neutral' | 'accent' | 'evidence' {
  switch (role) {
    case 'ADMIN':
      return 'accent';
    case 'EMPLOYER':
      return 'evidence';
    case 'CANDIDATE':
      return 'neutral';
  }
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseUserSearchParams(searchParams), [searchParams]);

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
        role: parsed.role,
        isActive: parsed.isActive,
        page: parsed.page,
      }),
    [parsed.search, parsed.role, parsed.isActive, parsed.page],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: AdminUserListResponse | null;
    error: string | null;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);

  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const loadError = settledState?.requestKey === requestKey ? settledState.error : null;

  // Detail inspection state (isolated from search/filter/pagination state)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<AdminUserDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Status mutation state
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserSummary | null>(null);
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const requestId = ++listRequestIdRef.current;

    const fetchUsers = async () => {
      try {
        const response = await listAdminUsers({
          search: parsed.search,
          role: parsed.role,
          is_active: parsed.isActive,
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
          err instanceof AuthApiError ? err.message : 'Unable to load platform users right now.';
        setSettledState({
          requestKey,
          data: null,
          error: message,
        });
      }
    };

    void fetchUsers();

    return () => {
      active = false;
    };
  }, [
    parsed.search,
    parsed.role,
    parsed.isActive,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    if (!selectedUserId) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deactivateTarget) {
        setSelectedUserId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedUserId, deactivateTarget]);

  const updateQueryParams = (updates: {
    search?: string;
    role?: UserRole | '';
    is_active?: StatusFilter;
    page?: number;
  }) => {
    const next = new URLSearchParams(searchParams);

    if (updates.search !== undefined) {
      if (updates.search) next.set('search', updates.search);
      else next.delete('search');
    }
    if (updates.role !== undefined) {
      if (updates.role) next.set('role', updates.role);
      else next.delete('role');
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

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateQueryParams({
      search: searchInput.trim(),
      page: 1,
    });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    if (searchParams.toString() === '') {
      setReloadTick((prev) => prev + 1);
    } else {
      setSearchParams({});
    }
  };

  const handleInspectUser = async (userId: string) => {
    setSelectedUserId(userId);
    setDetailLoading(true);
    setDetailData(null);
    setDetailError(null);
    const requestId = ++detailRequestIdRef.current;

    try {
      const detail = await getAdminUser(userId);
      if (requestId !== detailRequestIdRef.current) {
        return;
      }
      setDetailData(detail);
    } catch (err) {
      if (requestId !== detailRequestIdRef.current) {
        return;
      }
      setDetailError(err instanceof AuthApiError ? err.message : 'Unable to load user details.');
    } finally {
      if (requestId === detailRequestIdRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const handleCloseDetail = () => {
    detailRequestIdRef.current += 1;
    setSelectedUserId(null);
    setDetailLoading(false);
    setDetailData(null);
    setDetailError(null);
  };

  const applyUserStatusUpdate = async (target: AdminUserSummary, nextIsActive: boolean) => {
    if (mutatingUserId) {
      return;
    }

    const mutationRequestKey = requestKey;
    setMutatingUserId(target.id);
    setActionError(null);
    setFeedbackMessage(null);

    try {
      const updated = await updateAdminUserStatus(target.id, nextIsActive);

      setSettledState((prev) => {
        if (!prev || prev.requestKey !== mutationRequestKey || !prev.data) {
          return prev;
        }
        const previousRow = prev.data.results.find((item) => item.id === updated.id);
        const wasActive = previousRow ? previousRow.is_active : target.is_active;
        const deltaActive =
          wasActive === updated.is_active ? 0 : updated.is_active ? 1 : -1;

        return {
          ...prev,
          data: {
            ...prev.data,
            summary: {
              total: prev.data.summary.total,
              active: Math.max(0, prev.data.summary.active + deltaActive),
              inactive: Math.max(0, prev.data.summary.inactive - deltaActive),
            },
            results: prev.data.results.map((item) =>
              item.id === updated.id
                ? {
                    id: updated.id,
                    email: updated.email,
                    first_name: updated.first_name,
                    last_name: updated.last_name,
                    full_name: updated.full_name,
                    role: updated.role,
                    is_active: updated.is_active,
                    date_joined: updated.date_joined,
                    updated_at: updated.updated_at,
                  }
                : item,
            ),
          },
        };
      });

      setDetailData((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDeactivateTarget(null);
      setFeedbackMessage(
        updated.is_active
          ? `Activated account for ${updated.full_name} (${updated.email}).`
          : `Deactivated account for ${updated.full_name} (${updated.email}). Existing sessions have been invalidated.`,
      );
    } catch (err) {
      setDeactivateTarget(null);
      setActionError(
        err instanceof AuthApiError ? err.message : 'Unable to update user account status.',
      );
    } finally {
      setMutatingUserId(null);
    }
  };

  const hasActiveFilters = Boolean(parsed.search || parsed.role || parsed.isActive);

  return (
    <div className="space-y-6">
      {/* Header & Overall Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin User Governance
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            User Management
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Search platform accounts, inspect role-specific activity summaries, and activate or
            deactivate user access with session invalidation enforcement.
          </p>
        </div>

        {data && (
          <div className="grid grid-cols-3 gap-2.5" aria-label="Platform account totals">
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3.5 py-2 text-right">
              <span className="block font-mono text-[10px] text-ink-muted uppercase">
                Total Users
              </span>
              <span className="font-mono text-base font-bold text-ink-primary tabular-nums">
                {data.summary.total}
              </span>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3.5 py-2 text-right">
              <span className="block font-mono text-[10px] text-ink-muted uppercase">Active</span>
              <span className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                {data.summary.active}
              </span>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3.5 py-2 text-right">
              <span className="block font-mono text-[10px] text-ink-muted uppercase">
                Inactive
              </span>
              <span className="font-mono text-base font-bold text-amber-300 tabular-nums">
                {data.summary.inactive}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Search & Filters */}
      <Card className="p-4 sm:p-5">
        <form
          onSubmit={handleFilterSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-5">
            <label htmlFor="admin-users-search" className={labelClassName}>
              Search Users
            </label>
            <input
              id="admin-users-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by name or email..."
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="admin-users-role" className={labelClassName}>
              Role
            </label>
            <select
              id="admin-users-role"
              value={parsed.role}
              onChange={(event) =>
                updateQueryParams({
                  role: event.target.value as UserRole | '',
                  page: 1,
                })
              }
              className={`mt-1.5 ${selectClassName}`}
            >
              <option value="">All roles</option>
              <option value="CANDIDATE">Candidate</option>
              <option value="EMPLOYER">Employer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="admin-users-status" className={labelClassName}>
              Status
            </label>
            <select
              id="admin-users-status"
              value={parsed.isActive}
              onChange={(event) =>
                updateQueryParams({
                  is_active: event.target.value as StatusFilter,
                  page: 1,
                })
              }
              className={`mt-1.5 ${selectClassName}`}
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>

          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" variant="primary" className="flex-1">
              Search
            </Button>
            {(hasActiveFilters || searchInput) && (
              <Button type="button" variant="secondary" onClick={handleResetFilters}>
                Clear
              </Button>
            )}
          </div>
        </form>
      </Card>

      {/* Action Feedback & Error Alerts */}
      {actionError && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-4" role="alert">
          <p className="text-sm font-medium text-rose-200">{actionError}</p>
        </Card>
      )}

      {feedbackMessage && (
        <Card className="border-status-verified/40 bg-status-verified/10 p-4" role="status">
          <p className="text-sm font-medium text-emerald-200">{feedbackMessage}</p>
        </Card>
      )}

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

      {/* User Directory */}
      {loading ? (
        <Card className="space-y-3 p-5" role="status" aria-label="Loading users">
          {[0, 1, 2, 3, 4].map((slot) => (
            <Skeleton key={slot} className="h-12 w-full" />
          ))}
        </Card>
      ) : data && data.results.length > 0 ? (
        <>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line-subtle bg-canvas/60 font-mono text-[11px] tracking-wider text-ink-muted uppercase">
                    <th scope="col" className="px-4 py-3 font-medium">
                      User
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Joined
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {data.results.map((rowUser) => {
                    const isSelf = currentUser?.id === rowUser.id;
                    const isMutating = mutatingUserId === rowUser.id;
                    const disableDeactivate = isSelf || isMutating;

                    return (
                      <tr
                        key={rowUser.id}
                        className="transition-colors hover:bg-elevated/40"
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink-primary">
                              {rowUser.full_name}
                            </span>
                            {isSelf && (
                              <span className="font-mono text-[10px] text-accent-bright uppercase">
                                (You)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-secondary">{rowUser.email}</p>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <Badge variant={getRoleBadgeVariant(rowUser.role)}>
                            {formatRoleLabel(rowUser.role)}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <Badge variant={rowUser.is_active ? 'verified' : 'self-reported'}>
                            {rowUser.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 align-middle font-mono text-xs text-ink-secondary tabular-nums">
                          {formatDate(rowUser.date_joined)}
                        </td>

                        <td className="px-4 py-3.5 text-right align-middle">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleInspectUser(rowUser.id)}
                            >
                              View details
                            </Button>

                            {rowUser.is_active ? (
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={disableDeactivate}
                                title={
                                  isSelf
                                    ? 'You cannot deactivate your own active admin account.'
                                    : undefined
                                }
                                onClick={() => setDeactivateTarget(rowUser)}
                              >
                                {isMutating ? 'Updating...' : 'Deactivate'}
                              </Button>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => void applyUserStatusUpdate(rowUser, true)}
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
          </Card>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <p className="font-mono text-xs text-ink-muted tabular-nums">
              Page {data.page} of {data.total_pages} ({data.count} matching user
              {data.count === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => updateQueryParams({ page: Math.max(1, parsed.page - 1) })}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => updateQueryParams({ page: parsed.page + 1 })}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : (
        !loadError && (
          <Card className="p-8 text-center">
            <h2 className="text-base font-semibold text-ink-primary">No users found</h2>
            <p className="mt-1.5 text-sm text-ink-secondary">
              {hasActiveFilters
                ? 'No user accounts match your current search, role, or status filters.'
                : 'No user accounts are registered on the platform yet.'}
            </p>
            {hasActiveFilters && (
              <div className="mt-4">
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Clear filters
                </Button>
              </div>
            )}
          </Card>
        )
      )}

      {/* User Detail Inspection Drawer / Modal */}
      {selectedUserId && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseDetail();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-detail-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-panel)] border border-line-strong bg-surface p-6 text-ink-primary shadow-[var(--shadow-panel)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line-subtle pb-4">
              <div>
                <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
                  User Account Details
                </p>
                <h2 id="user-detail-title" className="mt-1 text-xl font-bold text-ink-primary">
                  {detailData ? detailData.full_name : 'Loading account...'}
                </h2>
                {detailData && (
                  <p className="mt-0.5 text-sm text-ink-secondary">{detailData.email}</p>
                )}
              </div>

              <Button variant="ghost" size="sm" onClick={handleCloseDetail}>
                Close
              </Button>
            </div>

            {detailLoading ? (
              <div className="mt-5 space-y-3" role="status" aria-label="Loading user details">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : detailError ? (
              <div
                role="alert"
                className="mt-5 space-y-3 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger/10 p-4"
              >
                <p className="text-sm font-medium text-rose-200">{detailError}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleInspectUser(selectedUserId)}
                >
                  Retry
                </Button>
              </div>
            ) : (
              detailData && (
                <div className="mt-5 space-y-5">
                  {/* Account Metadata */}
                  <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4 text-xs">
                    <div>
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Role
                      </span>
                      <div className="mt-1">
                        <Badge variant={getRoleBadgeVariant(detailData.role)}>
                          {formatRoleLabel(detailData.role)}
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Account Status
                      </span>
                      <div className="mt-1">
                        <Badge variant={detailData.is_active ? 'verified' : 'self-reported'}>
                          {detailData.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Joined
                      </span>
                      <span className="mt-1 block font-mono text-ink-primary tabular-nums">
                        {formatDateTime(detailData.date_joined)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Last Updated
                      </span>
                      <span className="mt-1 block font-mono text-ink-primary tabular-nums">
                        {formatDateTime(detailData.updated_at)}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Account ID
                      </span>
                      <span className="mt-1 block font-mono text-ink-secondary">
                        {detailData.id}
                      </span>
                    </div>
                  </div>

                  {/* Role-Specific Operational Summary */}
                  {detailData.activity_summary.candidate_summary && (
                    <section aria-label="Candidate operational summary" className="space-y-3">
                      <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                        Candidate Operational Summary
                      </h3>
                      <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4 space-y-3">
                        <div>
                          <span className="block font-mono text-[10px] text-ink-muted uppercase">
                            Headline
                          </span>
                          <p className="mt-0.5 text-sm text-ink-primary">
                            {detailData.activity_summary.candidate_summary.headline ||
                              'No headline set'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Profile Visibility
                            </span>
                            <span className="mt-0.5 block font-medium text-ink-primary">
                              {detailData.activity_summary.candidate_summary.visibility
                                ? formatEnumLabel(
                                    detailData.activity_summary.candidate_summary.visibility,
                                  )
                                : 'No profile created'}
                            </span>
                          </div>
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Availability
                            </span>
                            <span className="mt-0.5 block font-medium text-ink-primary">
                              {formatEnumLabel(
                                detailData.activity_summary.candidate_summary.availability_status,
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 border-t border-line-subtle pt-3 sm:grid-cols-4">
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Verified Skills
                            </span>
                            <span className="mt-0.5 block font-mono text-lg font-bold text-emerald-300 tabular-nums">
                              {detailData.activity_summary.candidate_summary.verified_skills_count}
                            </span>
                          </div>
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Self-Reported
                            </span>
                            <span className="mt-0.5 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                              {
                                detailData.activity_summary.candidate_summary
                                  .self_reported_skills_count
                              }
                            </span>
                          </div>
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Attempts
                            </span>
                            <span className="mt-0.5 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                              {detailData.activity_summary.candidate_summary.attempts_count}
                            </span>
                          </div>
                          <div>
                            <span className="block font-mono text-[10px] text-ink-muted uppercase">
                              Submissions
                            </span>
                            <span className="mt-0.5 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                              {detailData.activity_summary.candidate_summary.submissions_count}
                            </span>
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {detailData.activity_summary.employer_summary && (
                    <section aria-label="Employer operational summary" className="space-y-3">
                      <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                        Employer Operational Summary
                      </h3>
                      <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4">
                        <span className="block font-mono text-[10px] text-ink-muted uppercase">
                          Shortlisted Candidates
                        </span>
                        <span className="mt-1 block font-mono text-2xl font-bold text-accent-bright tabular-nums">
                          {detailData.activity_summary.employer_summary.shortlist_count}
                        </span>
                      </div>
                    </section>
                  )}

                  {detailData.activity_summary.admin_summary && (
                    <section aria-label="Admin operational summary" className="space-y-3">
                      <h3 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                        Admin Operational Summary
                      </h3>
                      <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4">
                        <div>
                          <span className="block font-mono text-[10px] text-ink-muted uppercase">
                            Assessments Created
                          </span>
                          <span className="mt-1 block font-mono text-2xl font-bold text-ink-primary tabular-nums">
                            {detailData.activity_summary.admin_summary.assessments_created_count}
                          </span>
                        </div>
                        <div>
                          <span className="block font-mono text-[10px] text-ink-muted uppercase">
                            Evaluations Completed
                          </span>
                          <span className="mt-1 block font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                            {detailData.activity_summary.admin_summary.evaluations_completed_count}
                          </span>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Deactivation Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate user account?"
        description={
          deactivateTarget
            ? `Deactivating ${deactivateTarget.full_name} (${deactivateTarget.email}) immediately invalidates all of their existing sessions and blocks sign-in until reactivated.`
            : ''
        }
        confirmLabel={mutatingUserId ? 'Deactivating...' : 'Deactivate Account'}
        cancelLabel="Cancel"
        confirmVariant="danger"
        confirmDisabled={Boolean(mutatingUserId)}
        onCancel={() => {
          if (!mutatingUserId) {
            setDeactivateTarget(null);
          }
        }}
        onConfirm={() => {
          if (deactivateTarget) {
            void applyUserStatusUpdate(deactivateTarget, false);
          }
        }}
      />
    </div>
  );
}
