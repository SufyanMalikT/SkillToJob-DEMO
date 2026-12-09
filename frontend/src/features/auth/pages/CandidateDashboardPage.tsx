import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { DifficultyBadge } from '../../assessments/components/AssessmentBadges';
import { listCandidateAssessments } from '../../assessments/assessmentsApi';
import type { CandidateAssessmentSummary } from '../../assessments/types';
import { availabilityLabels, proficiencyLabels, visibilityLabels } from '../../passport/formatters';
import { getCandidatePassport } from '../../passport/passportApi';
import type { CandidatePassport } from '../../passport/types';
import { useAuth } from '../useAuth';

interface DashboardSnapshot {
  passport: CandidatePassport | null;
  assessments: CandidateAssessmentSummary[];
  assessmentCount: number | null;
}

function isValidPassport(value: unknown): value is CandidatePassport {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'summary' in value &&
      'profile' in value &&
      Array.isArray((value as CandidatePassport).verified_skills) &&
      Array.isArray((value as CandidatePassport).self_reported_skills),
  );
}

function StatusCheckIcon({ complete }: { complete: boolean }) {
  if (complete) {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-status-verified-border bg-status-verified-bg text-status-verified-fg"
      >
        <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-elevated text-ink-muted"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}

export function CandidateDashboardPage() {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>({
    passport: null,
    assessments: [],
    assessmentCount: null,
  });

  useEffect(() => {
    let active = true;

    const loadWorkspaceSnapshot = async () => {
      const [passportRes, assessmentsRes] = await Promise.allSettled([
        getCandidatePassport(),
        listCandidateAssessments({ page: 1 }),
      ]);

      if (!active) {
        return;
      }

      const validPassport =
        passportRes.status === 'fulfilled' && isValidPassport(passportRes.value)
          ? passportRes.value
          : null;

      const validAssessments =
        assessmentsRes.status === 'fulfilled' &&
        assessmentsRes.value &&
        Array.isArray(assessmentsRes.value.results)
          ? assessmentsRes.value.results.slice(0, 3)
          : [];

      const validAssessmentCount =
        assessmentsRes.status === 'fulfilled' && typeof assessmentsRes.value?.count === 'number'
          ? assessmentsRes.value.count
          : null;

      setSnapshot({
        passport: validPassport,
        assessments: validAssessments,
        assessmentCount: validAssessmentCount,
      });
    };

    void loadWorkspaceSnapshot();

    return () => {
      active = false;
    };
  }, []);

  const passport = snapshot.passport;
  const profileSource = passport?.profile ?? null;
  const summary = passport?.summary ?? null;

  const hasHeadlineAndBio = Boolean(profileSource?.headline?.trim() && profileSource?.bio?.trim());
  const hasLocationOrExp = Boolean(
    profileSource?.location?.trim() ||
      (profileSource?.years_of_experience !== null &&
        profileSource?.years_of_experience !== undefined),
  );
  const hasExternalLinks = Boolean(
    profileSource?.github_url?.trim() ||
      profileSource?.linkedin_url?.trim() ||
      profileSource?.portfolio_url?.trim(),
  );
  const hasSkillsOrAttempts =
    (summary?.total_skills ?? 0) > 0 || (passport?.assessment_history?.length ?? 0) > 0;

  const profileSteps = [
    { label: 'Headline & biography added', done: hasHeadlineAndBio },
    { label: 'Location or experience set', done: hasLocationOrExp },
    { label: 'Skills or assessment activity', done: hasSkillsOrAttempts },
    { label: 'Portfolio, GitHub, or LinkedIn', done: hasExternalLinks },
  ];
  const completedStepsCount = profileSteps.filter((step) => step.done).length;

  const verifiedCount = summary?.verified_skills_count ?? 0;
  const selfReportedCount = summary?.self_reported_only_count ?? 0;
  const pendingCount = summary?.pending_evaluations_count ?? 0;
  const passedCount = summary?.passed_assessments_count ?? 0;

  const visibilityLabel = profileSource
    ? (visibilityLabels[profileSource.visibility] ?? 'Pending load')
    : 'Pending load';
  const visibilityBadgeVariant =
    profileSource?.visibility === 'PUBLIC'
      ? 'verified'
      : profileSource?.visibility === 'EMPLOYERS_ONLY'
        ? 'evidence'
        : 'neutral';

  const activeAssessment = snapshot.assessments.find((item) => item.active_attempt_id !== null);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
              Candidate Workspace
            </p>
            <Badge variant="accent">{user?.role}</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Welcome, {user?.first_name} {user?.last_name}
          </h1>
          <p className="text-sm text-ink-secondary">
            Build evidence-backed credibility across your profile, practical assessments, and Skill
            Passport.{' '}
            {user?.email && <span className="font-mono text-xs text-ink-muted">({user.email})</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/candidate/passport" className={buttonClassNames({ variant: 'primary' })}>
            View Skill Passport
          </Link>
          <Link to="/assessments" className={buttonClassNames({ variant: 'secondary' })}>
            Browse Assessments
          </Link>
        </div>
      </header>

      <Card className="overflow-hidden" role="region" aria-label="Candidate readiness summary">
        <dl className="grid grid-cols-2 divide-y divide-line-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <dt className="text-xs font-medium text-ink-muted">Verified Skills</dt>
            <dd className="mt-2 font-mono text-2xl font-bold tabular-nums text-status-verified-fg">
              {summary ? verifiedCount : '—'}
            </dd>
            <p className="mt-1 text-xs text-ink-secondary">
              {summary
                ? `${passedCount} passed assessment${passedCount === 1 ? '' : 's'}`
                : 'Assessment-backed proof'}
            </p>
          </div>

          <div className="p-5">
            <dt className="text-xs font-medium text-ink-muted">Self-Reported</dt>
            <dd className="mt-2 font-mono text-2xl font-bold tabular-nums text-status-self-reported-fg">
              {summary ? selfReportedCount : '—'}
            </dd>
            <p className="mt-1 text-xs text-ink-secondary">
              {pendingCount > 0 ? (
                <span className="text-status-evidence-fg">
                  {pendingCount} evaluation{pendingCount === 1 ? '' : 's'} pending
                </span>
              ) : (
                'Awaiting assessment verification'
              )}
            </p>
          </div>

          <div className="p-5">
            <dt className="text-xs font-medium text-ink-muted">Profile Visibility</dt>
            <dd className="mt-2 flex items-center gap-2">
              <Badge variant={visibilityBadgeVariant}>{visibilityLabel}</Badge>
            </dd>
            <p className="mt-1.5 text-xs text-ink-secondary">
              {profileSource
                ? (availabilityLabels[profileSource.availability_status] ??
                  'Configure visibility in profile')
                : 'Configure visibility in profile'}
            </p>
          </div>

          <div className="p-5">
            <dt className="text-xs font-medium text-ink-muted">Open Assessments</dt>
            <dd className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink-primary">
              {snapshot.assessmentCount !== null ? snapshot.assessmentCount : '—'}
            </dd>
            <p className="mt-1 text-xs text-ink-secondary">
              {activeAssessment ? '1 attempt currently in progress' : 'Published skill challenges'}
            </p>
          </div>
        </dl>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card as="section" className="p-6" aria-labelledby="candidate-next-actions-heading">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
              <div>
                <h2
                  id="candidate-next-actions-heading"
                  className="text-lg font-semibold text-ink-primary"
                >
                  Verification Journey &amp; Next Actions
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Follow these steps to turn declared experience into employer-trusted proof.
                </p>
              </div>
              {profileSource && (
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {completedStepsCount}/4 profile checks
                </span>
              )}
            </div>

            <ol className="divide-y divide-line-subtle">
              <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="pt-0.5">
                    <StatusCheckIcon complete={hasHeadlineAndBio && hasLocationOrExp} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink-primary">
                        1. Complete your Candidate Profile
                      </p>
                      <Badge variant={hasHeadlineAndBio ? 'verified' : 'self-reported'}>
                        {hasHeadlineAndBio ? 'In place' : 'Needs details'}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {profileSource?.headline
                        ? `Current headline: "${profileSource.headline}". Keep education, work history, and visibility current.`
                        : 'Add a headline, biography, experience records, and self-reported skills.'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-8 sm:pl-0">
                  <Link
                    to="/candidate/profile"
                    className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
                  >
                    Manage Candidate Profile
                  </Link>
                </div>
              </li>

              <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="pt-0.5">
                    <StatusCheckIcon complete={passedCount > 0} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink-primary">
                        2. Complete Practical Assessments
                      </p>
                      <Badge
                        variant={
                          activeAssessment
                            ? 'evidence'
                            : passedCount > 0
                              ? 'verified'
                              : 'neutral'
                        }
                      >
                        {activeAssessment
                          ? 'Attempt in progress'
                          : passedCount > 0
                            ? `${passedCount} passed`
                            : 'Ready to start'}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {activeAssessment
                        ? `You have an active attempt for "${activeAssessment.title}".`
                        : selfReportedCount > 0
                          ? `You have ${selfReportedCount} self-reported skill${selfReportedCount === 1 ? '' : 's'} that can be verified through published assessments.`
                          : 'Pass timed multiple-choice and practical assessments to earn verified skill credentials.'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-8 sm:pl-0">
                  {activeAssessment ? (
                    <Link
                      to={`/assessments/${activeAssessment.id}`}
                      className={buttonClassNames({ variant: 'primary', size: 'sm' })}
                    >
                      Resume Assessment
                    </Link>
                  ) : (
                    <Link
                      to="/assessments"
                      className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
                    >
                      Explore Catalog
                    </Link>
                  )}
                </div>
              </li>

              <li className="flex flex-col gap-3 py-4 pb-1 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="pt-0.5">
                    <StatusCheckIcon complete={verifiedCount > 0} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink-primary">
                        3. Inspect Your Skill Passport
                      </p>
                      <Badge variant={verifiedCount > 0 ? 'verified' : 'neutral'}>
                        {verifiedCount > 0 ? `${verifiedCount} verified` : 'Pending proof'}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Review verified scores, supporting assessment evidence, self-reported
                      declarations, and attempt history in one employer-ready credential view.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center pl-8 sm:pl-0">
                  <Link
                    to="/candidate/passport"
                    className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
                  >
                    Open Passport
                  </Link>
                </div>
              </li>
            </ol>
          </Card>

          <Card as="section" className="p-6" aria-labelledby="candidate-assessments-preview-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
              <div>
                <h2
                  id="candidate-assessments-preview-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  Available Practical Assessments
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Published challenges you can take to verify skills.
                </p>
              </div>
              <Link
                to="/assessments"
                className="text-xs font-semibold text-accent-primary hover:underline"
              >
                All assessments
              </Link>
            </div>

            {snapshot.assessments.length > 0 ? (
              <ul className="divide-y divide-line-subtle">
                {snapshot.assessments.map((assessment) => (
                  <li
                    key={assessment.id}
                    className="flex flex-col gap-2.5 py-3.5 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink-primary">
                          {assessment.title}
                        </span>
                        <DifficultyBadge difficulty={assessment.difficulty} />
                      </div>
                      <p className="font-mono text-xs text-ink-muted tabular-nums">
                        {assessment.duration_minutes} min · {assessment.task_count} tasks · Pass{' '}
                        {assessment.passing_score}%
                      </p>
                    </div>
                    <Link
                      to={`/assessments/${assessment.id}`}
                      className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
                    >
                      {assessment.active_attempt_id ? 'Resume' : 'Inspect'}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pt-4 text-sm text-ink-secondary">
                Open the assessment catalog to filter published challenges by skill domain and
                difficulty.
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <Card as="section" className="p-6" aria-labelledby="candidate-skills-standing-heading">
            <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-4">
              <h2
                id="candidate-skills-standing-heading"
                className="text-base font-semibold text-ink-primary"
              >
                Verified &amp; Declared Skills
              </h2>
              <Badge variant={verifiedCount > 0 ? 'verified' : 'self-reported'}>
                {verifiedCount > 0 ? `${verifiedCount} Verified` : 'Unverified'}
              </Badge>
            </div>

            {passport && (passport.verified_skills.length > 0 || passport.self_reported_skills.length > 0) ? (
              <div className="mt-4 space-y-4">
                {passport.verified_skills.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-status-verified-fg uppercase">
                      Verified Credentials
                    </p>
                    <ul className="space-y-2">
                      {passport.verified_skills.slice(0, 4).map((item) => (
                        <li
                          key={item.skill.id}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-status-verified-border bg-status-verified-bg px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink-primary">
                              {item.skill.name}
                            </p>
                            <p className="text-xs text-ink-secondary">{item.skill.category}</p>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-status-verified-fg">
                            {item.best_percentage}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {passport.self_reported_skills.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-status-self-reported-fg uppercase">
                      Self-Reported (Unverified)
                    </p>
                    <ul className="space-y-2">
                      {passport.self_reported_skills.slice(0, 3).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink-primary">
                              {item.skill.name}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {proficiencyLabels[item.proficiency_level]}
                            </p>
                          </div>
                          <Badge variant="self-reported">Self-reported</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <p className="text-sm text-ink-secondary">
                  Verified skills earned through passed assessments appear at the top of your Skill
                  Passport, always separated from self-reported declarations.
                </p>
              </div>
            )}
          </Card>

          <Card as="section" className="p-6" aria-labelledby="candidate-profile-checklist-heading">
            <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-4">
              <h2
                id="candidate-profile-checklist-heading"
                className="text-base font-semibold text-ink-primary"
              >
                Profile Completeness
              </h2>
              <Link
                to="/profile"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary hover:underline"
              >
                Account settings
              </Link>
            </div>

            <ul className="mt-4 space-y-2.5">
              {profileSteps.map((step) => (
                <li key={step.label} className="flex items-center gap-2.5 text-sm">
                  <StatusCheckIcon complete={step.done} />
                  <span className={step.done ? 'text-ink-primary' : 'text-ink-secondary'}>
                    {step.label}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
