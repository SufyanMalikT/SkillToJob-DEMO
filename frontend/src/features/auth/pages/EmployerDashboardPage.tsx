import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { AuthApiError } from '../authApi';
import { useAuth } from '../useAuth';
import { getEmployerDashboard } from '../../employers/employersApi';
import type { EmployerDashboardSummary } from '../../employers/types';

export function EmployerDashboardPage() {
  const { user } = useAuth();
  const isEmployer = user?.role === 'EMPLOYER';

  const [dashboard, setDashboard] = useState<EmployerDashboardSummary | null>(null);
  const [loading, setLoading] = useState(isEmployer);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isEmployer) {
      return;
    }

    let active = true;

    const loadDashboard = async () => {
      try {
        const summary = await getEmployerDashboard();
        if (!active) return;
        setDashboard(summary);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof AuthApiError
            ? err.message
            : 'Unable to load employer dashboard metrics right now.',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadDashboard();

    return () => {
      active = false;
    };
  }, [isEmployer, reloadTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Welcome, {user?.first_name} {user?.last_name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="accent">Talent Discovery Active</Badge>
          <Link
            to="/profile"
            className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:border-line-strong"
          >
            View account
          </Link>
        </div>
      </div>

      {isEmployer && loading && (
        <div
          className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Loading employer dashboard"
        >
          {[0, 1, 2].map((slot) => (
            <Card key={slot} className="space-y-4 p-6">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-9 w-44" />
            </Card>
          ))}
        </div>
      )}

      {isEmployer && !loading && error && (
        <div className="space-y-4">
          <ErrorAlert
            message={error}
            detail="Live employer metrics could not be loaded. Retry or open a workspace section directly."
            onRetry={() => {
              setLoading(true);
              setError(null);
              setReloadTick((prev) => prev + 1);
            }}
          />
          <Card className="flex flex-wrap items-center gap-3 p-5">
            <Link
              to="/employer/company"
              className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
            >
              Company Profile
            </Link>
            <Link
              to="/employer/talent"
              className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Open Talent Discovery
            </Link>
            <Link
              to="/employer/shortlist"
              className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
            >
              Open Shortlist
            </Link>
          </Card>
        </div>
      )}

      {isEmployer && !loading && dashboard && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: Company Profile */}
          <Card className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">Company Profile</h2>
                <Badge variant={dashboard.company_profile_completed ? 'verified' : 'evidence'}>
                  {dashboard.company_profile_completed
                    ? 'Complete'
                    : `${dashboard.company_profile_completion_percentage}% complete`}
                </Badge>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                {dashboard.company_profile_completion_percentage}%
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {!dashboard.has_company_profile ? (
                  'Create your company profile to establish your organization identity across the employer portal.'
                ) : dashboard.company_profile_completed ? (
                  <>
                    Organization profile for{' '}
                    <span className="font-semibold text-ink-primary">{dashboard.company_name}</span>{' '}
                    is complete and up to date.
                  </>
                ) : (
                  <>
                    Profile started for{' '}
                    <span className="font-semibold text-ink-primary">{dashboard.company_name}</span>.
                    Finish remaining details to reach 100% completion.
                  </>
                )}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/employer/company"
                className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                {dashboard.company_profile_completed
                  ? 'Manage Company Profile'
                  : 'Complete Company Profile'}
              </Link>
            </div>
          </Card>

          {/* Card 2: Verified Talent Discovery */}
          <Card className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">
                  Verified Talent Discovery
                </h2>
                <Badge
                  variant={dashboard.available_verified_candidate_count > 0 ? 'verified' : 'neutral'}
                >
                  {dashboard.available_verified_candidate_count > 0 ? 'Available now' : 'Empty pool'}
                </Badge>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                {dashboard.available_verified_candidate_count}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {dashboard.available_verified_candidate_count > 0
                  ? `${dashboard.available_verified_candidate_count} discoverable candidate${dashboard.available_verified_candidate_count === 1 ? ' has' : 's have'} assessment-verified skill evidence ready to review.`
                  : 'No discoverable candidates currently hold verified assessment evidence.'}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/employer/talent"
                className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Open Talent Discovery
              </Link>
            </div>
          </Card>

          {/* Card 3: Shortlisted Candidates */}
          <Card className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">Shortlisted Candidates</h2>
                <Badge variant={dashboard.shortlist_count > 0 ? 'accent' : 'neutral'}>
                  {dashboard.shortlist_count > 0 ? 'Saved talent' : 'None saved'}
                </Badge>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-ink-primary tabular-nums">
                {dashboard.shortlist_count}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {dashboard.shortlist_count > 0
                  ? `You currently have ${dashboard.shortlist_count} visible candidate${dashboard.shortlist_count === 1 ? '' : 's'} saved in your shortlist.`
                  : 'Your shortlist is empty. Save candidates from Talent Discovery or directly from their Skill Passport.'}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/employer/shortlist"
                className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Open Shortlist
              </Link>
            </div>
          </Card>

          {/* Card 4: Hiring Pipeline */}
          <Card className="flex flex-col justify-between p-6 md:col-span-2 lg:col-span-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">Hiring Pipeline & Decisions</h2>
                <Badge variant={dashboard.active_pipeline_count > 0 ? 'verified' : 'neutral'}>
                  {dashboard.active_pipeline_count} active &bull; {dashboard.hired_count} hired &bull; {dashboard.rejected_count} rejected
                </Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-xl border border-line-subtle bg-surface p-3 text-center font-mono">
                  <span className="block text-xs text-ink-muted">Total Pipeline</span>
                  <span className="text-xl font-bold text-ink-primary">{dashboard.pipeline_count}</span>
                </div>
                <div className="rounded-xl border border-line-subtle bg-surface p-3 text-center font-mono">
                  <span className="block text-xs text-ink-muted">Active Stages</span>
                  <span className="text-xl font-bold text-accent-bright">{dashboard.active_pipeline_count}</span>
                </div>
                <div className="rounded-xl border border-line-subtle bg-surface p-3 text-center font-mono">
                  <span className="block text-xs text-ink-muted">Hired Decisions</span>
                  <span className="text-xl font-bold text-emerald-300">{dashboard.hired_count}</span>
                </div>
                <div className="rounded-xl border border-line-subtle bg-surface p-3 text-center font-mono">
                  <span className="block text-xs text-ink-muted">Rejected</span>
                  <span className="text-xl font-bold text-rose-300">{dashboard.rejected_count}</span>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                Track candidate progression from screening through interviews, offers, and formal hiring decisions with private recruiter notes.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/employer/pipeline"
                className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Manage Hiring Pipeline
              </Link>
            </div>
          </Card>
        </div>
      )}

      {!isEmployer && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Card className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">
                  Verified Talent Discovery
                </h2>
                <Badge variant="verified">Read-only</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Inspect discoverable candidate profiles and verified skill passports using
                read-only oversight access.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/employer/talent"
                className="inline-flex rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Open Talent Discovery
              </Link>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">Employer Oversight</h2>
                <Badge variant="accent">{user?.role}</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Return to the administrator employer management workspace.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/admin/employers"
                className="inline-flex rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
              >
                Open Employer Oversight
              </Link>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

