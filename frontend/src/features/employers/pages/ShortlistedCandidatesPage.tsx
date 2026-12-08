import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { getShortlistedCandidates, removeCandidateFromShortlist } from '../employersApi';
import type { EmployerCandidate, EmployerShortlistResponse } from '../types';
import { CandidateCard } from '../components/CandidateCard';

const PAGE_SIZE = 10;

function parsePageParam(searchParams: URLSearchParams): number {
  const rawPage = Number(searchParams.get('page'));
  return Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
}

export function ShortlistedCandidatesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePageParam(searchParams);

  const [data, setData] = useState<EmployerShortlistResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [removingCandidateId, setRemovingCandidateId] = useState<string | null>(null);
  const [removeErrors, setRemoveErrors] = useState<Record<string, string>>({});

  const dataRef = useRef<EmployerShortlistResponse | null>(null);
  const removalInFlightRef = useRef(false);
  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const updatePage = (nextPage: number, replace = false) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) {
      next.set('page', String(nextPage));
    } else {
      next.delete('page');
    }

    setLoading(true);
    setError(null);
    if (next.toString() === searchParams.toString()) {
      setReloadTick((prev) => prev + 1);
    } else {
      setSearchParams(next, { replace });
    }
  };

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;

    const fetchShortlist = async () => {
      try {
        const response = await getShortlistedCandidates({
          page,
          page_size: PAGE_SIZE,
        });
        if (!active || requestId !== requestIdRef.current) return;

        if (response.results.length === 0 && response.count > 0 && page > response.total_pages) {
          const fallbackParams = new URLSearchParams(searchParams);
          if (response.total_pages > 1) {
            fallbackParams.set('page', String(response.total_pages));
          } else {
            fallbackParams.delete('page');
          }
          setSearchParams(fallbackParams, { replace: true });
          return;
        }

        setData(response);
        setError(null);
        setRemoveErrors({});
        setLoading(false);
      } catch (err) {
        if (!active || requestId !== requestIdRef.current) return;
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load shortlisted candidates right now.');
        }
        setLoading(false);
      }
    };

    void fetchShortlist();

    return () => {
      active = false;
    };
  }, [page, reloadTick, searchParams, setSearchParams]);

  const handleRemoveFromShortlist = async (candidate: EmployerCandidate) => {
    const candidateId = candidate.id;
    if (removalInFlightRef.current) {
      return;
    }

    removalInFlightRef.current = true;
    setRemovingCandidateId(candidateId);
    setRemoveErrors((prev) => {
      if (!prev[candidateId]) return prev;
      const next = { ...prev };
      delete next[candidateId];
      return next;
    });

    try {
      await removeCandidateFromShortlist(candidateId);
    } catch (err) {
      if (isMountedRef.current) {
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to remove candidate from shortlist.';
        setRemoveErrors((prev) => ({ ...prev, [candidateId]: message }));
        removalInFlightRef.current = false;
        setRemovingCandidateId(null);
      }
      return;
    }

    try {
      const latestData = dataRef.current;
      const remainingOnPage = latestData
        ? latestData.results.filter((item) => item.id !== candidateId)
        : [];

      if (
        latestData &&
        remainingOnPage.length === 0 &&
        page > 1 &&
        latestData.total_pages <= page
      ) {
        updatePage(page - 1, true);
        return;
      }

      const requestId = ++requestIdRef.current;
      const refreshed = await getShortlistedCandidates({
        page,
        page_size: PAGE_SIZE,
      });

      if (!isMountedRef.current || requestId !== requestIdRef.current) {
        return;
      }

      if (refreshed.results.length === 0 && page > 1) {
        const targetPage =
          refreshed.count > 0 ? Math.min(page - 1, refreshed.total_pages) : 1;
        updatePage(Math.max(1, targetPage), true);
        return;
      }

      setData(refreshed);
      setError(null);
      setRemoveErrors({});
    } catch (err) {
      if (!isMountedRef.current) return;
      setData((prev) => {
        if (!prev) return prev;
        const filtered = prev.results.filter((item) => item.id !== candidateId);
        const updatedCount = Math.max(0, prev.count - 1);
        const updatedTotalPages = Math.ceil(updatedCount / prev.page_size) || 1;
        return {
          ...prev,
          count: updatedCount,
          total_pages: updatedTotalPages,
          results: filtered,
        };
      });
      setError(
        err instanceof AuthApiError
          ? err.message
          : 'Candidate removed, but shortlist refresh failed. Please retry.',
      );
    } finally {
      if (isMountedRef.current) {
        removalInFlightRef.current = false;
        setRemovingCandidateId(null);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Shortlisted Candidates
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Review candidates you saved from Talent Discovery, inspect their verified Skill
            Passports, or remove profiles from your personal shortlist.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data && (
            <div className="rounded-xl border border-line-subtle bg-surface px-4 py-2.5 text-right font-mono text-xs">
              <span className="block text-ink-muted">Shortlisted</span>
              <span className="text-base font-bold text-accent-bright">{data.count}</span>
            </div>
          )}
          <Link
            to="/employer/talent"
            className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2.5 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
          >
            Browse Talent Discovery
          </Link>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadTick((prev) => prev + 1);
              }}
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Loading state */}
      {loading ? (
        <div className="space-y-4" role="status" aria-label="Loading shortlisted candidates">
          <p className="text-sm font-medium text-ink-secondary">
            Loading shortlisted candidates...
          </p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((slot) => (
              <Card key={slot} className="space-y-4 p-6">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-20 w-full" />
                <div className="flex justify-between">
                  <Skeleton className="h-8 w-24" />
                  <Skeleton className="h-8 w-32" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : data && data.results.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.results.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                onToggleShortlist={handleRemoveFromShortlist}
                shortlistPending={removingCandidateId === candidate.id}
                shortlistDisabled={removingCandidateId !== null}
                shortlistError={removeErrors[candidate.id] ?? null}
              />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <p className="text-xs text-ink-muted">
              Page {data.page} of {data.total_pages} ({data.count} shortlisted candidate
              {data.count === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => {
                  updatePage(Math.max(1, page - 1));
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => {
                  updatePage(page + 1);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : (
        !error && (
          <Card className="p-8 text-center">
            <h2 className="text-base font-semibold text-ink-primary">
              No shortlisted candidates yet
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Save candidates from Talent Discovery to inspect their verified Skill Passports and
              manage top matches here.
            </p>
            <div className="mt-5">
              <Link
                to="/employer/talent"
                className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Open Talent Discovery
              </Link>
            </div>
          </Card>
        )
      )}
    </div>
  );
}
