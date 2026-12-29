import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { useAuth } from '../../auth/useAuth';
import {
  addCandidateToShortlist,
  getEmployerCandidates,
  removeCandidateFromShortlist,
} from '../employersApi';
import type {
  AssessmentDifficulty,
  AvailabilityStatus,
  EmployerCandidate,
  EmployerCandidateSearchResponse,
  EmployerDiscoverySort,
} from '../types';
import { CandidateCard } from '../components/CandidateCard';
import { TalentSearchFilters } from '../components/TalentSearchFilters';

const VALID_AVAILABILITIES = new Set<AvailabilityStatus>([
  'OPEN_TO_OPPORTUNITIES',
  'ACTIVELY_LOOKING',
  'NOT_AVAILABLE',
]);

const VALID_DIFFICULTIES = new Set<AssessmentDifficulty>([
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
  'EXPERT',
]);

const VALID_SORTS = new Set<EmployerDiscoverySort>([
  'verified_skills',
  'evidence_count',
  'recent_verified',
  'experience',
  'best_score',
]);

function parseSearchFilters(searchParams: URLSearchParams) {
  const q = searchParams.get('q')?.trim() ?? '';
  const skillsRaw = searchParams.get('skills')?.trim() ?? '';
  const selectedSkillIds = skillsRaw
    ? skillsRaw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : [];
  const skillMatch: 'all' | 'any' = searchParams.get('skill_match') === 'any' ? 'any' : 'all';

  const rawAvailability = searchParams.get('availability') ?? '';
  const availability: AvailabilityStatus | '' = VALID_AVAILABILITIES.has(
    rawAvailability as AvailabilityStatus,
  )
    ? (rawAvailability as AvailabilityStatus)
    : '';

  const rawMinExp = searchParams.get('min_experience');
  const parsedMinExp = rawMinExp !== null && rawMinExp !== '' ? Number(rawMinExp) : Number.NaN;
  const minExperience: number | '' =
    Number.isFinite(parsedMinExp) && parsedMinExp >= 0 && parsedMinExp <= 60
      ? parsedMinExp
      : '';

  const rawDifficulty = searchParams.get('difficulty') ?? '';
  const difficulty: AssessmentDifficulty | '' = VALID_DIFFICULTIES.has(
    rawDifficulty as AssessmentDifficulty,
  )
    ? (rawDifficulty as AssessmentDifficulty)
    : '';

  const verifiedOnly = searchParams.get('verified_only') === 'true';

  const rawSort = (searchParams.get('sort') ?? '').trim().toLowerCase() as EmployerDiscoverySort;
  const sort: EmployerDiscoverySort = VALID_SORTS.has(rawSort) ? rawSort : 'verified_skills';

  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    q,
    skills: selectedSkillIds.join(','),
    selectedSkillIds,
    skillMatch,
    availability,
    minExperience,
    difficulty,
    verifiedOnly,
    sort,
    page,
  };
}

export function TalentDiscoveryPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseSearchFilters(searchParams), [searchParams]);

  const [searchInput, setSearchInput] = useState(parsed.q);
  const [prevAppliedQ, setPrevAppliedQ] = useState(parsed.q);
  const [reloadTick, setReloadTick] = useState(0);

  const queryKey = useMemo(
    () =>
      JSON.stringify({
        q: parsed.q,
        skills: parsed.skills,
        skillMatch: parsed.skillMatch,
        availability: parsed.availability,
        minExperience: parsed.minExperience,
        difficulty: parsed.difficulty,
        verifiedOnly: parsed.verifiedOnly,
        sort: parsed.sort,
        page: parsed.page,
      }),
    [
      parsed.q,
      parsed.skills,
      parsed.skillMatch,
      parsed.availability,
      parsed.minExperience,
      parsed.difficulty,
      parsed.verifiedOnly,
      parsed.sort,
      parsed.page,
    ],
  );
  const requestKey = `${queryKey}:${reloadTick}`;

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    data: EmployerCandidateSearchResponse | null;
    error: string | null;
  } | null>(null);

  const [shortlistPendingIds, setShortlistPendingIds] = useState<Record<string, boolean>>({});
  const [shortlistErrorsState, setShortlistErrorsState] = useState<{
    requestKey: string;
    errors: Record<string, string>;
  }>({ requestKey, errors: {} });

  const pendingShortlistRef = useRef<Set<string>>(new Set());
  const requestIdRef = useRef(0);

  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);

  if (parsed.q !== prevAppliedQ) {
    setPrevAppliedQ(parsed.q);
    setSearchInput(parsed.q);
  }
  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
  }

  const loading = settledState?.requestKey !== requestKey;
  const data = settledState?.requestKey === requestKey ? settledState.data : null;
  const error = settledState?.requestKey === requestKey ? settledState.error : null;
  const shortlistErrors =
    shortlistErrorsState.requestKey === requestKey ? shortlistErrorsState.errors : {};

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;

    const fetchCandidates = async () => {
      try {
        const response = await getEmployerCandidates({
          q: parsed.q,
          skills: parsed.skills,
          skill_match: parsed.skillMatch,
          availability: parsed.availability,
          min_experience: parsed.minExperience,
          difficulty: parsed.difficulty,
          verified_only: parsed.verifiedOnly,
          sort: parsed.sort,
          page: parsed.page,
          page_size: 10,
        });
        if (!active || requestId !== requestIdRef.current) {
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
        if (!active || requestId !== requestIdRef.current) {
          return;
        }
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load talent discovery results right now.';
        setSettledState({
          requestKey,
          data: null,
          error: message,
        });
      }
    };

    void fetchCandidates();

    return () => {
      active = false;
    };
  }, [
    parsed.q,
    parsed.skills,
    parsed.skillMatch,
    parsed.availability,
    parsed.minExperience,
    parsed.difficulty,
    parsed.verifiedOnly,
    parsed.sort,
    parsed.page,
    requestKey,
    searchParams,
    setSearchParams,
  ]);

  const updateSearchParams = (updates: {
    q?: string;
    skills?: string;
    skill_match?: 'all' | 'any';
    availability?: AvailabilityStatus | '';
    min_experience?: number | '';
    difficulty?: AssessmentDifficulty | '';
    verified_only?: boolean;
    sort?: EmployerDiscoverySort;
    page?: number;
  }) => {
    const next = new URLSearchParams(searchParams);
    const isFilterOrSortUpdate =
      updates.q !== undefined ||
      updates.skills !== undefined ||
      updates.skill_match !== undefined ||
      updates.availability !== undefined ||
      updates.min_experience !== undefined ||
      updates.difficulty !== undefined ||
      updates.verified_only !== undefined ||
      updates.sort !== undefined;

    if (updates.q !== undefined) {
      if (updates.q) next.set('q', updates.q);
      else next.delete('q');
    } else if (isFilterOrSortUpdate && searchInput.trim() !== parsed.q) {
      const trimmedDraftQ = searchInput.trim();
      if (trimmedDraftQ) next.set('q', trimmedDraftQ);
      else next.delete('q');
    }

    if (updates.skills !== undefined) {
      if (updates.skills) next.set('skills', updates.skills);
      else next.delete('skills');
    }
    if (updates.skill_match !== undefined) {
      if (updates.skill_match === 'any') next.set('skill_match', 'any');
      else next.delete('skill_match');
    }
    if (updates.availability !== undefined) {
      if (updates.availability) next.set('availability', updates.availability);
      else next.delete('availability');
    }
    if (updates.min_experience !== undefined) {
      if (
        updates.min_experience !== '' &&
        Number.isFinite(updates.min_experience) &&
        updates.min_experience >= 0 &&
        updates.min_experience <= 60
      ) {
        next.set('min_experience', String(updates.min_experience));
      } else {
        next.delete('min_experience');
      }
    }
    if (updates.difficulty !== undefined) {
      if (updates.difficulty) next.set('difficulty', updates.difficulty);
      else next.delete('difficulty');
    }
    if (updates.verified_only !== undefined) {
      if (updates.verified_only) next.set('verified_only', 'true');
      else next.delete('verified_only');
    }
    if (updates.sort !== undefined) {
      if (updates.sort !== 'verified_skills') next.set('sort', updates.sort);
      else next.delete('sort');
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

  const handleApplyFilters = () => {
    updateSearchParams({ q: searchInput.trim(), page: 1 });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    if (searchParams.toString() === '') {
      setReloadTick((prev) => prev + 1);
    } else {
      setSearchParams({});
    }
  };

  const canManageShortlist = user?.role === 'EMPLOYER';

  const handleToggleShortlist = async (candidate: EmployerCandidate) => {
    const candidateId = candidate.id;
    if (pendingShortlistRef.current.has(candidateId)) {
      return;
    }

    const mutationRequestKey = requestKey;
    pendingShortlistRef.current.add(candidateId);
    setShortlistPendingIds((prev) => ({ ...prev, [candidateId]: true }));
    setShortlistErrorsState((prev) => {
      const baseErrors = prev.requestKey === mutationRequestKey ? prev.errors : {};
      if (!baseErrors[candidateId]) {
        return prev.requestKey === mutationRequestKey
          ? prev
          : { requestKey: mutationRequestKey, errors: {} };
      }
      const nextErrors = { ...baseErrors };
      delete nextErrors[candidateId];
      return { requestKey: mutationRequestKey, errors: nextErrors };
    });

    const targetShortlisted = !candidate.is_shortlisted;

    try {
      if (targetShortlisted) {
        await addCandidateToShortlist(candidateId);
      } else {
        await removeCandidateFromShortlist(candidateId);
      }

      setSettledState((prev) => {
        if (!prev || prev.requestKey !== mutationRequestKey || !prev.data) {
          return prev;
        }
        return {
          ...prev,
          data: {
            ...prev.data,
            results: prev.data.results.map((item) =>
              item.id === candidateId ? { ...item, is_shortlisted: targetShortlisted } : item,
            ),
          },
        };
      });
    } catch (err) {
      const message =
        err instanceof AuthApiError
          ? err.message
          : `Unable to ${targetShortlisted ? 'add candidate to' : 'remove candidate from'} shortlist.`;
      setShortlistErrorsState((prev) => {
        const baseErrors = prev.requestKey === mutationRequestKey ? prev.errors : {};
        return {
          requestKey: mutationRequestKey,
          errors: { ...baseErrors, [candidateId]: message },
        };
      });
    } finally {
      pendingShortlistRef.current.delete(candidateId);
      setShortlistPendingIds((prev) => {
        const next = { ...prev };
        delete next[candidateId];
        return next;
      });
    }
  };

  const hasActiveFilters = Boolean(
    parsed.q ||
      parsed.skills ||
      parsed.availability ||
      parsed.minExperience !== '' ||
      parsed.difficulty ||
      parsed.verifiedOnly,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Discover Verified Talent
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Search candidates backed by verifiable skill evidence from practical assessments. All
            displayed verified skills are earned through passing submissions, never self-reported.
          </p>
        </div>

        {data && (
          <div className="rounded-xl border border-line-subtle bg-surface px-4 py-2.5 text-right font-mono text-xs">
            <span className="block text-ink-muted">Total Candidates</span>
            <span className="text-base font-bold text-accent-bright">{data.count}</span>
          </div>
        )}
      </div>

      {/* Advanced Filters Component */}
      <TalentSearchFilters
        searchQuery={searchInput}
        onSearchChange={setSearchInput}
        selectedSkillIds={parsed.selectedSkillIds}
        onSkillsChange={(ids) => {
          updateSearchParams({ skills: ids.join(','), page: 1 });
        }}
        skillMatch={parsed.skillMatch}
        onSkillMatchChange={(match) => {
          updateSearchParams({ skill_match: match, page: 1 });
        }}
        availability={parsed.availability}
        onAvailabilityChange={(av) => {
          updateSearchParams({ availability: av, page: 1 });
        }}
        minExperience={parsed.minExperience}
        onMinExperienceChange={(exp) => {
          updateSearchParams({ min_experience: exp, page: 1 });
        }}
        difficulty={parsed.difficulty}
        onDifficultyChange={(diff) => {
          updateSearchParams({ difficulty: diff, page: 1 });
        }}
        verifiedOnly={parsed.verifiedOnly}
        onVerifiedOnlyChange={(val) => {
          updateSearchParams({ verified_only: val, page: 1 });
        }}
        sort={parsed.sort}
        onSortChange={(nextSort) => {
          updateSearchParams({ sort: nextSort, page: 1 });
        }}
        onApplyFilters={handleApplyFilters}
        onResetFilters={handleResetFilters}
        totalResults={data?.count ?? 0}
      />

      {/* Error state */}
      {error && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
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
        <div
          className="grid grid-cols-1 gap-5 md:grid-cols-2"
          role="status"
          aria-label="Loading talent discovery results"
        >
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
      ) : data && data.results.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.results.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                onToggleShortlist={canManageShortlist ? handleToggleShortlist : undefined}
                shortlistPending={Boolean(shortlistPendingIds[candidate.id])}
                shortlistError={shortlistErrors[candidate.id] ?? null}
              />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <p className="text-xs text-ink-muted">
              Page {data.page} of {data.total_pages} ({data.count} total candidate
              {data.count === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => {
                  updateSearchParams({ page: Math.max(1, parsed.page - 1) });
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => {
                  updateSearchParams({ page: parsed.page + 1 });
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
            <h2 className="text-base font-semibold text-ink-primary">No candidates found</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              {hasActiveFilters
                ? 'No discovered candidates match your current filter and skill criteria.'
                : 'No discoverable candidates with public/employer visibility are available yet.'}
            </p>
            {hasActiveFilters && (
              <div className="mt-4">
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Reset filters
                </Button>
              </div>
            )}
          </Card>
        )
      )}
    </div>
  );
}
