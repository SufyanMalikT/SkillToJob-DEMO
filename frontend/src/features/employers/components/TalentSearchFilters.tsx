import { useState, useEffect } from 'react';
import type {
  AssessmentDifficulty,
  AvailabilityStatus,
  EmployerDiscoverySort,
} from '../types';
import type { SkillCatalogItem } from '../../candidate/types';
import { AuthApiError } from '../../auth/authApi';
import { listSkillCatalog } from '../../candidate/candidateApi';
import { Button } from '../../../components/ui/Button';
import {
  fieldErrorClassName,
  inputClassName,
  labelClassName,
  selectClassName,
} from '../../../components/ui/formStyles';

interface TalentSearchFiltersProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedSkillIds: string[];
  onSkillsChange: (skillIds: string[]) => void;
  skillMatch: 'all' | 'any';
  onSkillMatchChange: (match: 'all' | 'any') => void;
  availability: AvailabilityStatus | '';
  onAvailabilityChange: (av: AvailabilityStatus | '') => void;
  minExperience: number | '';
  onMinExperienceChange: (exp: number | '') => void;
  difficulty: AssessmentDifficulty | '';
  onDifficultyChange: (diff: AssessmentDifficulty | '') => void;
  verifiedOnly?: boolean;
  onVerifiedOnlyChange?: (verifiedOnly: boolean) => void;
  sort?: EmployerDiscoverySort;
  onSortChange?: (sort: EmployerDiscoverySort) => void;
  onApplyFilters: () => void;
  onResetFilters: () => void;
  totalResults: number;
}

export function TalentSearchFilters({
  searchQuery,
  onSearchChange,
  selectedSkillIds,
  onSkillsChange,
  skillMatch,
  onSkillMatchChange,
  availability,
  onAvailabilityChange,
  minExperience,
  onMinExperienceChange,
  difficulty,
  onDifficultyChange,
  verifiedOnly = false,
  onVerifiedOnlyChange,
  sort = 'verified_skills',
  onSortChange,
  onApplyFilters,
  onResetFilters,
}: TalentSearchFiltersProps) {
  const hasAdvancedFilters = Boolean(
    selectedSkillIds.length > 0 || availability || minExperience !== '' || difficulty,
  );
  const [catalogReloadTick, setCatalogReloadTick] = useState(0);
  const [catalogState, setCatalogState] = useState<{
    tick: number;
    skills: SkillCatalogItem[];
    error: string | null;
  } | null>(null);
  const [isExpanded, setIsExpanded] = useState(hasAdvancedFilters);
  const [prevHasAdvancedFilters, setPrevHasAdvancedFilters] = useState(hasAdvancedFilters);
  const [minExpDraft, setMinExpDraft] = useState<string>(
    minExperience === '' ? '' : String(minExperience),
  );
  const [prevMinExperienceProp, setPrevMinExperienceProp] = useState(minExperience);
  const [minExpError, setMinExpError] = useState<string | null>(null);

  if (hasAdvancedFilters !== prevHasAdvancedFilters) {
    setPrevHasAdvancedFilters(hasAdvancedFilters);
    if (hasAdvancedFilters) {
      setIsExpanded(true);
    }
  }

  if (minExperience !== prevMinExperienceProp) {
    setPrevMinExperienceProp(minExperience);
    setMinExpDraft(minExperience === '' ? '' : String(minExperience));
    setMinExpError(null);
  }

  const catalogLoading = catalogState?.tick !== catalogReloadTick;
  const catalogError = catalogState?.tick === catalogReloadTick ? catalogState.error : null;
  const catalogSkills = catalogState?.tick === catalogReloadTick ? catalogState.skills : [];

  useEffect(() => {
    let active = true;
    listSkillCatalog()
      .then((items) => {
        if (active) {
          setCatalogState({
            tick: catalogReloadTick,
            skills: items,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active) {
          const message =
            err instanceof AuthApiError
              ? err.message
              : 'Unable to load skills catalog right now.';
          setCatalogState({
            tick: catalogReloadTick,
            skills: [],
            error: message,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [catalogReloadTick]);

  const handleSkillToggle = (skillId: string) => {
    if (selectedSkillIds.includes(skillId)) {
      onSkillsChange(selectedSkillIds.filter((id) => id !== skillId));
    } else {
      onSkillsChange([...selectedSkillIds, skillId]);
    }
  };

  const activeFilterCount =
    (searchQuery ? 1 : 0) +
    selectedSkillIds.length +
    (availability ? 1 : 0) +
    (minExperience !== '' ? 1 : 0) +
    (difficulty ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  return (
    <div className="space-y-4 rounded-xl border border-line-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-ink-primary">Talent Discovery & Filters</h2>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-accent-primary/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-accent-bright">
              {activeFilterCount} active
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {(activeFilterCount > 0 || sort !== 'verified_skills') && (
            <button
              type="button"
              onClick={() => {
                setMinExpDraft('');
                setMinExpError(null);
                onResetFilters();
              }}
              className="text-xs font-semibold text-ink-secondary hover:text-ink-primary underline transition"
            >
              Reset all filters
            </button>
          )}
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls="talent-advanced-filters-drawer"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="rounded-lg border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:border-line-strong"
          >
            {isExpanded ? 'Hide Advanced Filters' : 'Advanced Filters'}
          </button>
        </div>
      </div>

      {/* Primary search row */}
      <form
        className="grid grid-cols-1 gap-3 sm:grid-cols-12"
        onSubmit={(e) => {
          e.preventDefault();
          onApplyFilters();
        }}
      >
        <div className="sm:col-span-9">
          <label htmlFor="talent-keyword-search" className={labelClassName}>
            Keyword Search
          </label>
          <input
            id="talent-keyword-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, headline, location, or bio..."
            className={`mt-1 ${inputClassName}`}
          />
        </div>
        <div className="flex items-end sm:col-span-3">
          <Button type="submit" variant="primary" className="w-full">
            Apply Filters
          </Button>
        </div>
      </form>

      {/* Discovery sort & verified-only controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-3">
        <div className="flex items-center gap-2.5">
          <input
            id="talent-filter-verified-only"
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => onVerifiedOnlyChange?.(e.target.checked)}
            className="h-4 w-4 rounded border-line-subtle bg-surface text-accent-primary focus:ring-2 focus:ring-accent-primary/25"
          />
          <label htmlFor="talent-filter-verified-only" className="text-sm font-medium text-ink-primary">
            Verified skills only
          </label>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="talent-sort-select" className="text-xs font-medium text-ink-secondary">
            Sort by
          </label>
          <select
            id="talent-sort-select"
            value={sort}
            onChange={(e) => onSortChange?.(e.target.value as EmployerDiscoverySort)}
            className={`${selectClassName} w-auto min-w-52 py-1.5`}
          >
            <option value="verified_skills">Most verified skills</option>
            <option value="evidence_count">Most evidence items</option>
            <option value="recent_verified">Most recently verified</option>
            <option value="best_score">Highest verified score</option>
            <option value="experience">Most experience</option>
          </select>
        </div>
      </div>

      {/* Advanced filters drawer */}
      {isExpanded && (
        <div
          id="talent-advanced-filters-drawer"
          className="space-y-4 border-t border-line-subtle pt-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Availability */}
            <div>
              <label htmlFor="talent-filter-availability" className={labelClassName}>
                Availability Status
              </label>
              <select
                id="talent-filter-availability"
                value={availability}
                onChange={(e) => onAvailabilityChange(e.target.value as AvailabilityStatus | '')}
                className={`mt-1 ${selectClassName}`}
              >
                <option value="">All availabilities</option>
                <option value="OPEN_TO_OPPORTUNITIES">Open to Opportunities</option>
                <option value="ACTIVELY_LOOKING">Actively Looking</option>
                <option value="NOT_AVAILABLE">Not Available</option>
              </select>
            </div>

            {/* Minimum Experience */}
            <div>
              <label htmlFor="talent-filter-minexp" className={labelClassName}>
                Minimum Experience (Years)
              </label>
              <input
                id="talent-filter-minexp"
                type="number"
                min="0"
                max="60"
                value={minExpDraft}
                aria-invalid={Boolean(minExpError)}
                aria-describedby={minExpError ? 'talent-filter-minexp-error' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setMinExpDraft(val);
                  if (val.trim() === '') {
                    setMinExpError(null);
                    onMinExperienceChange('');
                    return;
                  }
                  const num = Number(val);
                  if (!Number.isFinite(num) || num < 0 || num > 60) {
                    setMinExpError('Enter a value between 0 and 60 years.');
                    return;
                  }
                  setMinExpError(null);
                  onMinExperienceChange(num);
                }}
                placeholder="e.g. 3"
                className={`mt-1 ${inputClassName}`}
              />
              {minExpError && (
                <p id="talent-filter-minexp-error" role="alert" className={fieldErrorClassName}>
                  {minExpError}
                </p>
              )}
            </div>

            {/* Assessment Difficulty */}
            <div>
              <label htmlFor="talent-filter-difficulty" className={labelClassName}>
                Assessment Difficulty Evidence
              </label>
              <select
                id="talent-filter-difficulty"
                value={difficulty}
                onChange={(e) => onDifficultyChange(e.target.value as AssessmentDifficulty | '')}
                className={`mt-1 ${selectClassName}`}
              >
                <option value="">All difficulty levels</option>
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
                <option value="EXPERT">Expert</option>
              </select>
            </div>
          </div>

          {/* Verified Skills multi-select & Match Mode */}
          <div className="space-y-2 border-t border-line-subtle pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span id="verified-skills-filter-label" className={labelClassName}>
                Verified Skills Filter (Assessment-Backed Only)
              </span>
              {selectedSkillIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-muted">Match mode:</span>
                  <div
                    role="group"
                    aria-label="Skill match mode"
                    className="inline-flex rounded-lg border border-line-subtle bg-elevated p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={skillMatch === 'all'}
                      onClick={() => onSkillMatchChange('all')}
                      className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                        skillMatch === 'all'
                          ? 'bg-accent-primary text-slate-950'
                          : 'text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      ALL (AND)
                    </button>
                    <button
                      type="button"
                      aria-pressed={skillMatch === 'any'}
                      onClick={() => onSkillMatchChange('any')}
                      className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                        skillMatch === 'any'
                          ? 'bg-accent-primary text-slate-950'
                          : 'text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      ANY (OR)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {catalogLoading ? (
              <p role="status" className="text-xs text-ink-muted">
                Loading skills catalog...
              </p>
            ) : catalogError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-rose-200"
              >
                <span>{catalogError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCatalogReloadTick((prev) => prev + 1);
                  }}
                >
                  Retry loading skills
                </Button>
              </div>
            ) : catalogSkills.length === 0 ? (
              <p className="text-xs text-ink-muted">No skills available in the catalog yet.</p>
            ) : (
              <div
                role="group"
                aria-labelledby="verified-skills-filter-label"
                className="flex flex-wrap gap-2 pt-1"
              >
                {catalogSkills.map((skill) => {
                  const isSelected = selectedSkillIds.includes(skill.id);
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSkillToggle(skill.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-accent-bright bg-accent-primary/20 text-accent-bright font-semibold'
                          : 'border-line-subtle bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                      }`}
                    >
                      <span>{skill.name}</span>
                      <span className="font-mono text-[10px] text-ink-muted">({skill.category})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
