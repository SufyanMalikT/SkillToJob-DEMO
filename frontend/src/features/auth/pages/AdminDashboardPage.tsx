import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { getAdminOverview } from '../../admin/adminApi';
import type { AdminActivityEventType, AdminOverviewResponse } from '../../admin/types';
import { AuthApiError } from '../authApi';
import { useAuth } from '../useAuth';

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

const ACTIVITY_META: Record<
  AdminActivityEventType,
  { label: string; variant: 'accent' | 'evidence' | 'self-reported' | 'verified' }
> = {
  USER_REGISTERED: { label: 'User Registered', variant: 'accent' },
  ASSESSMENT_PUBLISHED: { label: 'Assessment Published', variant: 'evidence' },
  SUBMISSION_RECEIVED: { label: 'Submission Received', variant: 'self-reported' },
  EVALUATION_COMPLETED: { label: 'Evaluation Completed', variant: 'verified' },
};

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState<{
    tick: number;
    data: AdminOverviewResponse | null;
    error: string | null;
  } | null>(null);
  const requestIdRef = useRef(0);

  const loading = state?.tick !== reloadTick;
  const overview = state?.tick === reloadTick ? state.data : null;
  const error = state?.tick === reloadTick ? state.error : null;

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;

    const loadOverview = async () => {
      try {
        const response = await getAdminOverview();
        if (!active || requestId !== requestIdRef.current) {
          return;
        }
        setState({ tick: reloadTick, data: response, error: null });
      } catch (err) {
        if (!active || requestId !== requestIdRef.current) {
          return;
        }
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load admin platform overview right now.';
        setState({ tick: reloadTick, data: null, error: message });
      }
    };

    void loadOverview();

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const passRateDisplay =
    overview && overview.submissions.pass_rate_percentage !== null
      ? `${overview.submissions.pass_rate_percentage}%`
      : '—';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Welcome, {user?.first_name || 'Admin'} {user?.last_name}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Signed in as <span className="font-semibold text-ink-primary">{user?.email}</span>{' '}
            <span className="text-ink-muted">({user?.role})</span>
            {overview && (
              <>
                {' '}
                &middot;{' '}
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  Updated {formatTimestamp(overview.generated_at)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="accent">Platform Operations</Badge>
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

      {/* Workspace Quick Actions */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs tracking-wider text-ink-muted uppercase">
            Administration Tools
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/admin/submissions"
              className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Review Submissions
            </Link>
            <Link
              to="/admin/users"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Manage Users
            </Link>
            <Link
              to="/admin/employers"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Employers
            </Link>
            <Link
              to="/admin/assessments"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Manage Assessments
            </Link>
            <Link
              to="/admin/attempts"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Assessment Attempts
            </Link>
            <Link
              to="/admin/skills"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Manage Skill Catalog
            </Link>
            <Link
              to="/profile"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              View account
            </Link>
          </div>
        </div>
      </Card>

      {/* Error State */}
      {error && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{error}</p>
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

      {/* Loading State */}
      {loading ? (
        <div className="space-y-6" role="status" aria-label="Loading admin overview">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((slot) => (
              <Card key={slot} className="space-y-3 p-5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-3.5 w-36" />
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="space-y-3 p-6">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
            </Card>
            <Card className="space-y-3 p-6">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
            </Card>
          </div>
          <Card className="space-y-3 p-6">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </Card>
        </div>
      ) : (
        overview && (
          <div className="space-y-6">
            {/* Submission & Evaluation Workload */}
            <section aria-labelledby="workload-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="workload-heading" className="text-lg font-semibold text-ink-primary">
                  Submission &amp; Evaluation Workload
                </h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {overview.submissions.total} total submission
                  {overview.submissions.total === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Prominent Pending Evaluations KPI */}
                <Card
                  className={`flex flex-col justify-between p-5 lg:col-span-4 ${
                    overview.submissions.pending_evaluation > 0
                      ? 'border-status-self-reported/45 bg-surface'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                        Pending Evaluations
                      </span>
                      <Badge
                        variant={
                          overview.submissions.pending_evaluation > 0
                            ? 'self-reported'
                            : 'verified'
                        }
                      >
                        {overview.submissions.pending_evaluation > 0
                          ? 'Action Needed'
                          : 'Queue Clear'}
                      </Badge>
                    </div>
                    <p className="mt-3 font-mono text-3xl font-bold text-ink-primary tabular-nums">
                      {overview.submissions.pending_evaluation}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                      {overview.submissions.pending_manual_tasks} pending manual task
                      {overview.submissions.pending_manual_tasks === 1 ? '' : 's'} awaiting review
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-line-subtle">
                    <Link
                      to="/admin/submissions"
                      className="inline-flex items-center text-sm font-semibold text-accent-bright transition hover:underline"
                    >
                      Open Evaluation Queue &rarr;
                    </Link>
                  </div>
                </Card>

                {/* Submission Breakdown Metrics */}
                <Card className="p-5 lg:col-span-8">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Pending Manual Tasks
                      </span>
                      <span className="mt-1.5 block font-mono text-2xl font-bold text-ink-primary tabular-nums">
                        {overview.submissions.pending_manual_tasks}
                      </span>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Auto-Graded
                      </span>
                      <span className="mt-1.5 block font-mono text-2xl font-bold text-ink-primary tabular-nums">
                        {overview.submissions.auto_graded}
                      </span>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Evaluated
                      </span>
                      <span className="mt-1.5 block font-mono text-2xl font-bold text-ink-primary tabular-nums">
                        {overview.submissions.evaluated}
                      </span>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Finalized Pass Rate
                      </span>
                      <span className="mt-1.5 block font-mono text-2xl font-bold text-ink-primary tabular-nums">
                        {passRateDisplay}
                      </span>
                      <span className="mt-1 block text-[11px] text-ink-muted tabular-nums">
                        {overview.submissions.pass_rate_percentage === null
                          ? 'No finalized submissions yet'
                          : `${overview.submissions.finalized_passed} passed / ${overview.submissions.finalized_failed} not passed`}
                      </span>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3.5 sm:col-span-2">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Verified Skill Evidence
                      </span>
                      <span className="mt-1.5 block font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                        {overview.submissions.verified_evidence_count}
                      </span>
                      <span className="mt-1 block text-[11px] text-ink-muted">
                        Assessment-backed credentials issued to Skill Passports
                      </span>
                    </div>
                  </div>
                </Card>
              </div>
            </section>

            {/* Platform & Assessment Overview */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Platform Overview (Users) */}
              <section aria-labelledby="platform-overview-heading">
                <Card className="h-full p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="platform-overview-heading"
                      className="text-lg font-semibold text-ink-primary"
                    >
                      Platform Overview
                    </h2>
                    <Link
                      to="/admin/users"
                      className="text-xs font-semibold text-accent-bright hover:underline"
                    >
                      Manage Users &rarr;
                    </Link>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Total Users
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-ink-primary tabular-nums">
                        {overview.users.total}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Active
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-emerald-300 tabular-nums">
                        {overview.users.active}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Inactive
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-ink-secondary tabular-nums">
                        {overview.users.inactive}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Verified Talent
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-accent-bright tabular-nums">
                        {overview.users.candidates_with_verified_skills}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40">
                    {(
                      [
                        { role: 'CANDIDATE', label: 'Candidates' },
                        { role: 'EMPLOYER', label: 'Employers' },
                        { role: 'ADMIN', label: 'Admins' },
                      ] as const
                    ).map(({ role, label }) => {
                      const counts = overview.users.by_role[role];
                      return (
                        <div
                          key={role}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-medium text-ink-primary">{label}</span>
                            {role === 'EMPLOYER' && (
                              <Link
                                to="/admin/employers"
                                className="font-mono text-[11px] font-semibold text-accent-bright hover:underline"
                              >
                                Oversight &rarr;
                              </Link>
                            )}
                          </div>
                          <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                            <span className="font-semibold text-ink-primary">
                              {counts.total} total
                            </span>
                            <span className="text-emerald-300">{counts.active} active</span>
                            <span className="text-ink-muted">{counts.inactive} inactive</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="mt-3 font-mono text-[11px] text-ink-muted tabular-nums">
                    Profile visibility: {overview.users.profile_visibility.PUBLIC} public &middot;{' '}
                    {overview.users.profile_visibility.EMPLOYERS_ONLY} employers-only &middot;{' '}
                    {overview.users.profile_visibility.PRIVATE} private
                  </p>
                </Card>
              </section>

              {/* Assessment Overview */}
              <section aria-labelledby="assessment-overview-heading">
                <Card className="h-full p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="assessment-overview-heading"
                      className="text-lg font-semibold text-ink-primary"
                    >
                      Assessment Overview
                    </h2>
                    <Link
                      to="/admin/assessments"
                      className="text-xs font-semibold text-accent-bright hover:underline"
                    >
                      Manage Assessments &rarr;
                    </Link>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Assessments
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-ink-primary tabular-nums">
                        {overview.assessments.total}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Published
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-emerald-300 tabular-nums">
                        {overview.assessments.by_status.PUBLISHED}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Canonical Skills
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-accent-bright tabular-nums">
                        {overview.assessments.canonical_skills_count}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                      <span className="block font-mono text-[11px] text-ink-muted uppercase">
                        Total Attempts
                      </span>
                      <span className="mt-1 block font-mono text-xl font-bold text-ink-primary tabular-nums">
                        {overview.assessments.total_attempts}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40">
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="font-medium text-ink-primary">Assessment Status</span>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                        <span className="text-emerald-300">
                          {overview.assessments.by_status.PUBLISHED} published
                        </span>
                        <span className="text-amber-300">
                          {overview.assessments.by_status.DRAFT} draft
                        </span>
                        <span className="text-ink-muted">
                          {overview.assessments.by_status.ARCHIVED} archived
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium text-ink-primary">Attempt Progress</span>
                        <Link
                          to="/admin/attempts"
                          className="font-mono text-[11px] font-semibold text-accent-bright hover:underline"
                        >
                          Monitor &rarr;
                        </Link>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                        <span className="text-sky-300">
                          {overview.assessments.attempts_by_status.IN_PROGRESS} in progress
                        </span>
                        <span className="text-ink-primary">
                          {overview.assessments.attempts_by_status.SUBMITTED} submitted
                        </span>
                        <span className="text-ink-muted">
                          {overview.assessments.attempts_by_status.EXPIRED} expired
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="font-medium text-ink-primary">Configured Tasks</span>
                      <span className="font-mono text-xs font-semibold text-ink-primary tabular-nums">
                        {overview.assessments.total_tasks_count} task
                        {overview.assessments.total_tasks_count === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </Card>
              </section>
            </div>

            {/* Recent Activity */}
            <section aria-labelledby="recent-activity-heading">
              <Card className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2
                      id="recent-activity-heading"
                      className="text-lg font-semibold text-ink-primary"
                    >
                      Recent Activity
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Latest registrations, published assessments, submissions, and completed
                      evaluations.
                    </p>
                  </div>
                  <Badge variant="neutral">
                    {overview.recent_activity.length} event
                    {overview.recent_activity.length === 1 ? '' : 's'}
                  </Badge>
                </div>

                {overview.recent_activity.length === 0 ? (
                  <div className="mt-4 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-6 text-center">
                    <p className="text-sm font-medium text-ink-primary">
                      No recent platform activity recorded yet.
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      New registrations, published assessments, candidate submissions, and completed
                      reviews will appear here chronologically.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-4 divide-y divide-line-subtle rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40">
                    {overview.recent_activity.map((event) => {
                      const meta = ACTIVITY_META[event.type];
                      const safeTarget =
                        event.target_path && event.target_path.startsWith('/')
                          ? event.target_path
                          : null;

                      return (
                        <li
                          key={event.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-elevated/40"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                              <span className="font-mono text-xs text-ink-muted tabular-nums">
                                {formatTimestamp(event.timestamp)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-ink-primary">{event.title}</p>
                            <p className="text-sm text-ink-secondary">{event.description}</p>
                          </div>

                          {safeTarget && (
                            <Link
                              to={safeTarget}
                              className="inline-flex shrink-0 items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
                            >
                              Inspect &rarr;
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </section>
          </div>
        )
      )}
    </div>
  );
}
