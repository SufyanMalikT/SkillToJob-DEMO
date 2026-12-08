import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName } from '../../../components/ui/formStyles';
import type { SubmissionStatus } from '../../assessments/types';
import { AuthApiError } from '../../auth/authApi';
import { listAdminSubmissions } from '../submissionsApi';
import type { AdminSubmissionSummary } from '../types';

type QueueFilterStatus = '' | 'PENDING_EVALUATION' | 'AUTO_GRADED' | 'EVALUATED';

function formatTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function renderStatusBadge(submission: AdminSubmissionSummary) {
  if (submission.status === 'PENDING_EVALUATION') {
    return <Badge variant="accent">Pending Evaluation</Badge>;
  }
  if (submission.status === 'EVALUATED') {
    return submission.passed ? (
      <Badge variant="verified">Evaluated — Passed</Badge>
    ) : (
      <Badge variant="self-reported">Evaluated — Not Passed</Badge>
    );
  }
  return submission.passed ? (
    <Badge variant="verified">Auto-Graded — Passed</Badge>
  ) : (
    <Badge variant="neutral">Auto-Graded</Badge>
  );
}

const FILTER_OPTIONS: Array<{ value: QueueFilterStatus; label: string }> = [
  { value: 'PENDING_EVALUATION', label: 'Pending Evaluation' },
  { value: 'AUTO_GRADED', label: 'Auto-Graded' },
  { value: 'EVALUATED', label: 'Evaluated' },
  { value: '', label: 'All Submissions' },
];

export function AdminSubmissionsPage() {
  const [statusFilter, setStatusFilter] = useState<QueueFilterStatus>('PENDING_EVALUATION');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [submissions, setSubmissions] = useState<AdminSubmissionSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchSubmissions = async () => {
      try {
        const res = await listAdminSubmissions({
          status: statusFilter,
          search: appliedSearch,
          page,
        });
        if (!active) return;
        setSubmissions(res.results);
        setTotalCount(res.count);
        setTotalPages(typeof res.total_pages === 'number' ? res.total_pages : null);
        setHasNext(Boolean(res.next));
        setHasPrev(Boolean(res.previous));
        setError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load submissions review queue.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchSubmissions();

    return () => {
      active = false;
    };
  }, [statusFilter, appliedSearch, page]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Evaluation Queue
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Submission Review Queue
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Review submitted assessments, score manual tasks against rubric criteria, and verify
            candidate skills upon passing.
          </p>
        </div>

        <Badge variant="neutral">
          {totalCount} submission{totalCount === 1 ? '' : 's'}
        </Badge>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter submissions by status">
            {FILTER_OPTIONS.map((option) => {
              const active = statusFilter === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setLoading(true);
                    setStatusFilter(option.value);
                    setPage(1);
                  }}
                  className={`rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent-bright bg-accent-primary/15 text-accent-bright'
                      : 'border-line-subtle bg-canvas/50 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex w-full items-center gap-2 sm:w-auto">
            <input
              type="search"
              aria-label="Search submissions by candidate or assessment"
              placeholder="Search candidate or assessment..."
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className={`sm:w-64 ${inputClassName}`}
            />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </div>
      </Card>

      {error && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-4" role="alert">
          <p className="text-sm font-medium text-rose-200">{error}</p>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : submissions.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-base font-semibold text-ink-primary">No submissions found</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {statusFilter === ('PENDING_EVALUATION' satisfies SubmissionStatus)
              ? 'All submissions requiring manual evaluation have been reviewed.'
              : 'No candidate submissions match the current filters.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {submissions.map((submission) => (
            <Card key={submission.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderStatusBadge(submission)}
                    <span className="font-mono text-xs text-ink-muted">
                      Attempt #{submission.attempt_number}
                    </span>
                    <span className="font-mono text-xs text-ink-muted">
                      Submitted {formatTimestamp(submission.submitted_at)}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-ink-primary">
                    {submission.assessment_title}
                  </h2>

                  <p className="text-sm text-ink-secondary">
                    Candidate:{' '}
                    <span className="font-medium text-ink-primary">
                      {submission.candidate.full_name}
                    </span>{' '}
                    <span className="text-ink-muted">({submission.candidate.email})</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="grid grid-cols-2 gap-3 text-right sm:grid-cols-3">
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 px-3 py-2">
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Objective
                      </span>
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        {submission.objective_max_points > 0
                          ? `${submission.objective_score}/${submission.objective_max_points} pts`
                          : 'N/A'}
                      </span>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 px-3 py-2">
                      <span className="block font-mono text-[10px] text-ink-muted uppercase">
                        Manual Tasks
                      </span>
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        {submission.pending_manual_tasks} task
                        {submission.pending_manual_tasks === 1 ? '' : 's'}
                      </span>
                    </div>

                    {submission.final_score !== null && (
                      <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/60 px-3 py-2">
                        <span className="block font-mono text-[10px] text-ink-muted uppercase">
                          Final Score
                        </span>
                        <span className="font-mono text-xs font-semibold text-ink-primary">
                          {submission.final_score}/{submission.total_max_points} (
                          {submission.final_percentage ?? 0}%)
                        </span>
                      </div>
                    )}
                  </div>

                  <Link
                    to={`/admin/submissions/${submission.id}`}
                    className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
                  >
                    {submission.status === 'PENDING_EVALUATION'
                      ? 'Review & Score'
                      : 'View Evaluation'}
                  </Link>
                </div>
              </div>
            </Card>
          ))}

          {(hasPrev || hasNext) && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasPrev}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                Previous
              </Button>
              <span className="font-mono text-xs text-ink-muted">
                {totalPages !== null ? `Page ${page} of ${totalPages}` : `Page ${page}`}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasNext}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
