import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { listSkillCatalog } from '../../candidate/candidateApi';
import type { SkillCatalogItem } from '../../candidate/types';
import { listCandidateAssessments } from '../assessmentsApi';
import { DifficultyBadge } from '../components/AssessmentBadges';
import type { AssessmentDifficulty, CandidateAssessmentSummary, PaginatedResponse } from '../types';

export function AssessmentDiscoveryPage() {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedSkill, setSelectedSkill] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<AssessmentDifficulty | ''>('');
  const [page, setPage] = useState(1);

  const [skills, setSkills] = useState<SkillCatalogItem[]>([]);
  const [data, setData] = useState<PaginatedResponse<CandidateAssessmentSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    listSkillCatalog()
      .then((items) => {
        if (active) {
          setSkills(items);
        }
      })
      .catch(() => {
        // Skill dropdown degrades gracefully if catalog lookup fails
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const fetchAssessments = async () => {
      try {
        const response = await listCandidateAssessments({
          search: appliedSearch,
          skill: selectedSkill,
          difficulty: selectedDifficulty,
          page,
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
          setError('Unable to load available assessments right now.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchAssessments();
    return () => {
      active = false;
    };
  }, [appliedSearch, selectedSkill, selectedDifficulty, page, reloadTick]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setLoading(true);
    setError(null);
    setSearchInput('');
    setAppliedSearch('');
    setSelectedSkill('');
    setSelectedDifficulty('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(appliedSearch || selectedSkill || selectedDifficulty);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
            Assessment Engine
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Practical Skill Assessments
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Explore published practical assessments linked to catalog skills, review evaluation
            criteria, and start timed workspace attempts.
          </p>
        </div>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="assessment-search" className={labelClassName}>
              Search assessments
            </label>
            <input
              id="assessment-search"
              type="search"
              value={searchInput}
              onChange={(event) => {
                const value = event.target.value;
                setSearchInput(value);
                if (value === '') {
                  setLoading(true);
                  setError(null);
                  setPage(1);
                  setAppliedSearch('');
                }
              }}
              placeholder="Search by title, description, or skill..."
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="assessment-skill-filter" className={labelClassName}>
              Skill
            </label>
            <select
              id="assessment-skill-filter"
              value={selectedSkill}
              onChange={(event) => {
                setLoading(true);
                setError(null);
                setPage(1);
                setSelectedSkill(event.target.value);
              }}
              className={`mt-1.5 ${selectClassName}`}
            >
              <option value="">All skills</option>
              {skills.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="assessment-difficulty-filter" className={labelClassName}>
              Difficulty
            </label>
            <select
              id="assessment-difficulty-filter"
              value={selectedDifficulty}
              onChange={(event) => {
                setLoading(true);
                setError(null);
                setPage(1);
                setSelectedDifficulty(event.target.value as AssessmentDifficulty | '');
              }}
              className={`mt-1.5 ${selectClassName}`}
            >
              <option value="">All levels</option>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
              <option value="EXPERT">Expert</option>
            </select>
          </div>

          <div className="flex items-end gap-2 md:col-span-2">
            <Button type="submit" variant="primary" className="w-full">
              Search
            </Button>
          </div>
        </form>

        {hasActiveFilters && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
            <p className="text-xs text-ink-muted">
              Showing filtered results
              {appliedSearch ? ` matching "${appliedSearch}"` : ''}
            </p>
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </Card>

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

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <Card key={item} className="space-y-4 p-6">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-6 w-24" />
              </div>
            </Card>
          ))}
        </div>
      ) : data && data.results.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.results.map((assessment) => (
              <Card key={assessment.id} interactive className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-lg font-semibold text-ink-primary">{assessment.title}</h2>
                    <DifficultyBadge difficulty={assessment.difficulty} />
                  </div>

                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    {assessment.description}
                  </p>

                  {assessment.skills.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {assessment.skills.map((skill) => (
                        <Badge key={skill.id} variant="accent">
                          {skill.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 border-t border-line-subtle pt-4">
                  <div className="grid grid-cols-3 gap-2 text-xs text-ink-muted">
                    <div>
                      <span className="block font-mono text-[11px] uppercase">Duration</span>
                      <span className="mt-0.5 block font-semibold text-ink-primary">
                        {assessment.duration_minutes} min
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[11px] uppercase">Tasks</span>
                      <span className="mt-0.5 block font-semibold text-ink-primary">
                        {assessment.task_count}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[11px] uppercase">Attempts</span>
                      <span className="mt-0.5 block font-semibold text-ink-primary">
                        {assessment.attempts_used} / {assessment.max_attempts}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    {assessment.active_attempt_id ? (
                      <Badge variant="evidence">Attempt in progress</Badge>
                    ) : (
                      <span className="font-mono text-xs text-ink-muted">
                        Passing score: {assessment.passing_score}%
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/assessments/${assessment.id}`}
                        className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-accent-bright"
                      >
                        {assessment.active_attempt_id ? 'Review & Resume' : 'View Assessment'}
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <p className="text-xs text-ink-muted">
              Page {page} · {data.count} published assessment{data.count === 1 ? '' : 's'}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!data.previous}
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
                disabled={!data.next}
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
            <h2 className="text-base font-semibold text-ink-primary">No assessments found</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              {hasActiveFilters
                ? 'No published assessments match your current search or filter criteria.'
                : 'No published assessments are available yet. Check back soon.'}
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
