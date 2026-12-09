import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { Pagination } from '../../../components/ui/Pagination';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState, ErrorAlert } from '../../../components/ui/StateFeedback';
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
  const derivedTotalPages = data
    ? (data.total_pages ?? (data.next ? page + 1 : page))
    : 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
            Skill Verification
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Practical Skill Assessments
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Complete standardized practical evaluations linked to catalog skills to build verifiable
            evidence on your Skill Passport.
          </p>
        </div>

        <Link
          to="/candidate/passport"
          className={buttonClassNames({ variant: 'secondary', size: 'sm', className: 'shrink-0 self-start sm:self-auto' })}
        >
          View Skill Passport
        </Link>
      </header>

      <Card className="p-4 sm:p-5">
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

          <div className="flex items-end md:col-span-2">
            <Button type="submit" variant="primary" className="w-full">
              Search
            </Button>
          </div>
        </form>

        {hasActiveFilters && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
            <p className="text-xs text-ink-secondary">
              Showing filtered results
              {appliedSearch ? (
                <>
                  {' '}
                  matching <span className="font-medium text-ink-primary">&ldquo;{appliedSearch}&rdquo;</span>
                </>
              ) : null}
            </p>
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {error && (
        <ErrorAlert
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((prev) => prev + 1);
          }}
        />
      )}

      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading assessments">
          <span className="sr-only">Loading assessments...</span>
          {[0, 1, 2].map((item) => (
            <Card key={item} className="space-y-3 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-24" />
              </div>
              <Skeleton className="h-4 w-4/5" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
              </div>
            </Card>
          ))}
        </div>
      ) : data && data.results.length > 0 ? (
        <>
          <div className="space-y-3">
            {data.results.map((assessment) => {
              const hasActiveAttempt = Boolean(assessment.active_attempt_id);
              const attemptsRemaining = Math.max(
                0,
                assessment.max_attempts - assessment.attempts_used,
              );
              const isLimitReached = !hasActiveAttempt && attemptsRemaining === 0;

              return (
                <Card
                  key={assessment.id}
                  interactive
                  className={`p-5 sm:p-6 ${
                    hasActiveAttempt
                      ? 'border-l-[3px] border-l-status-evidence'
                      : isLimitReached
                        ? 'bg-subtle/60'
                        : ''
                  }`}
                >
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold tracking-tight text-ink-primary">
                          <Link
                            to={`/assessments/${assessment.id}`}
                            className="hover:text-accent-primary hover:underline"
                          >
                            {assessment.title}
                          </Link>
                        </h2>
                        <DifficultyBadge difficulty={assessment.difficulty} />
                        {assessment.camera_policy === 'REQUIRED' && (
                          <Badge variant="self-reported">Camera Required</Badge>
                        )}
                        {hasActiveAttempt ? (
                          <Badge variant="evidence">Attempt in progress</Badge>
                        ) : isLimitReached ? (
                          <Badge variant="neutral">Attempt limit reached</Badge>
                        ) : (
                          <Badge variant="accent">Available</Badge>
                        )}
                      </div>

                      <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary">
                        {assessment.description}
                      </p>

                      {assessment.skills.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="mr-1 text-xs font-medium text-ink-muted">Skills:</span>
                          {assessment.skills.map((skill) => (
                            <Badge key={skill.id} variant="neutral">
                              {skill.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-4 border-t border-line-subtle pt-4 lg:w-auto lg:shrink-0 lg:items-end lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4 lg:grid-cols-2 lg:text-right">
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Duration
                          </dt>
                          <dd className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {assessment.duration_minutes} min
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">Tasks</dt>
                          <dd className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {assessment.task_count}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">
                            Attempts
                          </dt>
                          <dd className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {assessment.attempts_used} / {assessment.max_attempts}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[11px] text-ink-muted uppercase">Pass</dt>
                          <dd className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {assessment.passing_score}%
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/assessments/${assessment.id}`}
                          className={buttonClassNames({
                            variant: isLimitReached ? 'secondary' : 'primary',
                            size: 'sm',
                          })}
                        >
                          {hasActiveAttempt ? 'Review & Resume' : 'View Assessment'}
                        </Link>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={page}
            totalPages={derivedTotalPages}
            totalCount={data.count}
            itemLabel="published assessment"
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </>
      ) : (
        !error && (
          <EmptyState
            title="No assessments found"
            description={
              hasActiveFilters
                ? 'No published assessments match your current search or filter criteria.'
                : 'No published assessments are available yet. Check back soon.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        )
      )}
    </div>
  );
}
