import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState, ErrorAlert } from '../../../components/ui/StateFeedback';
import { AuthApiError } from '../../auth/authApi';
import { AssessmentHistorySection } from '../components/AssessmentHistorySection';
import { PassportHeader } from '../components/PassportHeader';
import { PassportSummary } from '../components/PassportSummary';
import { SelfReportedSkillsSection } from '../components/SelfReportedSkillsSection';
import { VerifiedSkillsSection } from '../components/VerifiedSkillsSection';
import { getCandidatePassport } from '../passportApi';
import type { CandidatePassport } from '../types';

export function SkillPassportPage() {
  const [passport, setPassport] = useState<CandidatePassport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    const loadPassport = async () => {
      try {
        const result = await getCandidatePassport();
        if (!active) {
          return;
        }
        setPassport(result);
        setError(null);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load your Skill Passport right now.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadPassport();

    return () => {
      active = false;
    };
  }, [reloadTick]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading skill passport">
        <p className="text-sm font-medium text-ink-secondary">Loading skill passport...</p>
        <Card className="space-y-4 p-6">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
        <Card className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-5">
          {[0, 1, 2, 3, 4].map((slot) => (
            <div key={slot} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-12" />
            </div>
          ))}
        </Card>
        <Card className="space-y-3 p-6">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-20 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !passport) {
    return (
      <ErrorAlert
        message={error ?? 'Skill Passport could not be loaded.'}
        detail="Check your connection or sign in with a candidate account and try again."
        onRetry={() => {
          setLoading(true);
          setError(null);
          setReloadTick((prev) => prev + 1);
        }}
      />
    );
  }

  const isEmptyPassport =
    passport.verified_skills.length === 0 &&
    passport.self_reported_skills.length === 0 &&
    passport.assessment_history.length === 0;

  return (
    <div className="space-y-8">
      <PassportHeader profile={passport.profile} />
      <PassportSummary summary={passport.summary} />

      {!isEmptyPassport && (
        <Card
          className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
          aria-label="Verification trust tiers"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-2">
              <Badge variant="verified">Verified</Badge>
              <span>Passed rubric or automated assessment</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Badge variant="evidence">Evidence / Pending</Badge>
              <span>Submitted assessment artifact under review</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Badge variant="self-reported">Self-reported</Badge>
              <span>Unverified candidate declaration</span>
            </span>
          </div>

          <nav aria-label="Passport sections" className="flex flex-wrap items-center gap-2">
            <a
              href="#verified-skills"
              className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              Verified ({passport.verified_skills.length})
            </a>
            <a
              href="#self-reported-skills"
              className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              Self-Reported ({passport.self_reported_skills.length})
            </a>
            <a
              href="#assessment-history"
              className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              History ({passport.assessment_history.length})
            </a>
          </nav>
        </Card>
      )}

      {isEmptyPassport ? (
        <EmptyState
          title="Your Skill Passport is empty"
          description="Add self-reported skills in your Candidate Profile or complete a published assessment to begin building evidence-backed credentials."
          action={
            <>
              <Link to="/assessments" className={buttonClassNames({ variant: 'primary' })}>
                Browse Assessments
              </Link>
              <Link to="/candidate/profile" className={buttonClassNames({ variant: 'secondary' })}>
                Edit Candidate Profile
              </Link>
            </>
          }
        />
      ) : (
        <>
          <VerifiedSkillsSection items={passport.verified_skills} />
          <SelfReportedSkillsSection items={passport.self_reported_skills} />
          <AssessmentHistorySection items={passport.assessment_history} />
        </>
      )}
    </div>
  );
}
