import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { getEmployerCandidates } from '../employersApi';
import type { AssessmentDifficulty, AvailabilityStatus, EmployerCandidateSearchResponse } from '../types';
import { CandidateCard } from '../components/CandidateCard';
import { TalentSearchFilters } from '../components/TalentSearchFilters';

export function TalentDiscoveryPage() {
  const [searchInput, setSearchInput] = useState('');
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [skillMatch, setSkillMatch] = useState<'all' | 'any'>('all');
  const [availability, setAvailability] = useState<AvailabilityStatus | ''>('');
  const [minExperience, setMinExperience] = useState<number | ''>('');
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty | ''>('');
  const [page, setPage] = useState(1);

  // Applied filter state triggered upon clicking "Apply Filters" or reset
  const [appliedQuery, setAppliedQuery] = useState({
    q: '',
    skills: '',
    skill_match: 'all' as 'all' | 'any',
    availability: '' as AvailabilityStatus | '',
    min_experience: '' as number | '',
    difficulty: '' as AssessmentDifficulty | '',
  });

  const [data, setData] = useState<EmployerCandidateSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    const fetchCandidates = async () => {
      try {
        const response = await getEmployerCandidates({
          q: appliedQuery.q,
          skills: appliedQuery.skills,
          skill_match: appliedQuery.skill_match,
          availability: appliedQuery.availability,
          min_experience: appliedQuery.min_experience,
          difficulty: appliedQuery.difficulty,
          page,
          page_size: 10,
        });
        if (!active) {
          return;
        }
        setData(response);
        setError(null);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load talent discovery results right now.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchCandidates();

    return () => {
      active = false;
    };
  }, [appliedQuery, page, reloadTick]);

  const handleApplyFilters = () => {
    setLoading(true);
    setError(null);
    setPage(1);
    setAppliedQuery({
      q: searchInput.trim(),
      skills: selectedSkillIds.join(','),
      skill_match: skillMatch,
      availability,
      min_experience: minExperience,
      difficulty,
    });
  };

  const handleResetFilters = () => {
    setLoading(true);
    setError(null);
    setSearchInput('');
    setSelectedSkillIds([]);
    setSkillMatch('all');
    setAvailability('');
    setMinExperience('');
    setDifficulty('');
    setPage(1);
    setAppliedQuery({
      q: '',
      skills: '',
      skill_match: 'all',
      availability: '',
      min_experience: '',
      difficulty: '',
    });
  };

  const hasActiveFilters = Boolean(
    appliedQuery.q ||
      appliedQuery.skills ||
      appliedQuery.availability ||
      appliedQuery.min_experience !== '' ||
      appliedQuery.difficulty,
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
        selectedSkillIds={selectedSkillIds}
        onSkillsChange={(ids) => {
          setSelectedSkillIds(ids);
          setPage(1);
          setAppliedQuery((prev) => ({ ...prev, skills: ids.join(',') }));
        }}
        skillMatch={skillMatch}
        onSkillMatchChange={(match) => {
          setSkillMatch(match);
          setPage(1);
          setAppliedQuery((prev) => ({ ...prev, skill_match: match }));
        }}
        availability={availability}
        onAvailabilityChange={(av) => {
          setAvailability(av);
          setPage(1);
          setAppliedQuery((prev) => ({ ...prev, availability: av }));
        }}
        minExperience={minExperience}
        onMinExperienceChange={(exp) => {
          setMinExperience(exp);
          setPage(1);
          setAppliedQuery((prev) => ({ ...prev, min_experience: exp }));
        }}
        difficulty={difficulty}
        onDifficultyChange={(diff) => {
          setDifficulty(diff);
          setPage(1);
          setAppliedQuery((prev) => ({ ...prev, difficulty: diff }));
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
      ) : data && data.results.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.results.map((candidate) => (
              <CandidateCard key={candidate.id} candidate={candidate} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <p className="text-xs text-ink-muted">
              Page {data.page} of {data.total_pages} ({data.count} total candidate{data.count === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((prev) => Math.max(1, prev - 1));
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => {
                  setLoading(true);
                  setPage((prev) => prev + 1);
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
